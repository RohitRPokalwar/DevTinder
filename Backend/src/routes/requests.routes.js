const express = require("express");
const mongoose = require("mongoose");

const connectionRouter = express.Router();
const {userAuth} = require("../middlewares/auth.middleware");
const ConnectionRequest = require("../models/connectionRequest.model");
const UserMatchStack = require("../models/user.model");
const { sendConnectionRequestEmail, sendConnectionAcceptedEmail } = require("../utils/emailService");
const { isBlockedEitherWay } = require("../utils/blockHelpers");
const { syncPresence } = require("../utils/chatSocket");
const { isPremiumNow, takeFreeSwipe, giveBackSwipe, swipesLeftToday, FREE_SWIPES_PER_DAY } = require("../utils/swipeLimit");

// Only these fields of another person are ever sent to the browser
const PUBLIC_FIELDS = "firstName lastName photoUrl about skills isPremium age gender";

// How long the "Undo" button works after a swipe
const UNDO_WINDOW_MS = 10 * 60 * 1000;

connectionRouter.post("/request/send/:status/:toUserId", userAuth, async (req, res) => {
    try {
        const fromUser = req.user; // already loaded by userAuth
        const fromUserId = fromUser._id;
        const { status, toUserId } = req.params;

        if(!fromUser.isEmailVerified){
            throw new Error("Please verify your email first.");
        }
        // 1. Only these two statuses can be sent
        if (!["interested", "ignore"].includes(status)) {
            throw new Error("Invalid status. Please provide either 'interested' or 'ignore'.");
        }

        // 2. The id must be a real MongoDB id, and not yourself
        if (!mongoose.isValidObjectId(toUserId)) {
            throw new Error("Invalid user id.");
        }
        if (fromUserId.equals(toUserId)) {
            throw new Error("You cannot send a connection request to yourself.");
        }

        // 3. The receiver must exist
        const toUser = await UserMatchStack.findById(toUserId);
        if (!toUser) {
            throw new Error("User not found.");
        }

        // 3b. A block (either way) ends all contact. Same text for both so a blocker is not revealed.
        if (await isBlockedEitherWay(fromUserId, toUserId)) {
            throw new Error("You cannot connect with this user.");
        }

        // 3c. Free users who used all their daily swipes cannot swipe at all today: no "interested" and no "ignore".
        //     (Checked first, so even passing is refused until tomorrow or Premium.)
        if (!isPremiumNow(fromUser) && swipesLeftToday(fromUser) === 0) {
            throw new Error(`Daily limit of ${FREE_SWIPES_PER_DAY} swipes reached. Go Premium for unlimited swipes.`);
        }

        // 4. Is there already a REAL request between the two (either direction)?
        //    Ignore records do not count: they only hide the person for the one who ignored.
        const blocking = await ConnectionRequest.findOne({
            status: { $ne: "ignore" },
            $or: [
                { fromUserId, toUserId },
                { fromUserId: toUserId, toUserId: fromUserId },
            ],
        });
        if (blocking) {
            if (status === "ignore") {
                return res.send("User ignored successfully");
            }
            if (blocking.status === "unmatched") {
                throw new Error("You cannot connect with this user.");
            }
            throw new Error("Connection request already sent.");
        }

        // 5. Did I ignore this person before? Then just change that record.
        let connectionRequest = await ConnectionRequest.findOne({ fromUserId, toUserId });
        if (connectionRequest) {
            connectionRequest.status = status;
        } else {
            connectionRequest = new ConnectionRequest({ fromUserId, toUserId, status });
        }

        // 5b. Free users get a limited number of "interested" swipes per day.
        //     Premium users are never limited. (Once the limit is used up, "ignore" is refused too: see 3c.)
        //     The swipe is counted here (after every check passed, just before saving).
        let counted = false;
        if (status === "interested" && !isPremiumNow(fromUser)) {
            if (!(await takeFreeSwipe(fromUserId))) {
                throw new Error(`Daily limit of ${FREE_SWIPES_PER_DAY} swipes reached. Go Premium for unlimited swipes.`);
            }
            counted = true;
        }

        try {
            await connectionRequest.save();
        } catch (saveErr) {
            if (counted) await giveBackSwipe(fromUserId);   // the save failed: do not charge the swipe
            throw saveErr;                                    // the outer catch builds the reply
        }

        // 6. Email only when the status is "interested" (never for ignore)
        if (status === "interested") {
            sendConnectionRequestEmail(toUser.emailId, toUser.firstName, fromUser).catch((err) =>
                console.error("Failed to send connection request email:", err.message)
            );
        }

        res.send(
            status === "ignore"
                ? "User ignored successfully"
                : `Connection request sent successfully from ${fromUser.firstName} ${fromUser.lastName} to user with ID: ${toUserId}`
        );
      
    } catch (err) {
        //11000 is duplicate record
        if(err.code==11000){
            return res.status(400).send("Request Already Sent");
        }
        res.status(400).send("ERROR: " + err.message);
    }
});

connectionRouter.post("/request/review/:status/:requestId", userAuth, async (req, res) => {
    try{
        //Validate the status to be either accepted or rejected. As anyone can do Accept or reject the request. So we need to validate the status before saving it to the database.
        const requestId=req.params.requestId;
        const status = req.params.status;
        const userLoggedIn=req.user._id;
        const allowedStatus=["accepted", "rejected"];
        if(!allowedStatus.includes(status)){
            throw new Error("Invalid status. Please provide either 'accepted' or 'rejected'.");
        }
        if (!mongoose.isValidObjectId(requestId)) {
            throw new Error("Invalid request id.");
        }
        const connectionAllowed =await ConnectionRequest.findOne({
            _id:requestId,
            toUserId:userLoggedIn,
            status:"interested"
        });

        // A request from someone who is blocked (either way) is treated as not found
        if(!connectionAllowed || await isBlockedEitherWay(userLoggedIn, connectionAllowed.fromUserId)){
            return res.status(400).json({message : "Connection Request not Found"});
        }

        connectionAllowed.status=status;

        await connectionAllowed.save();

        if (status === "accepted") {
          // Both people may already be online: tell each one the other's status right now
          syncPresence(req.user._id, connectionAllowed.fromUserId);

          // The accepter is the logged-in user (req.user), so only the sender needs one lookup
          const fromUser = await UserMatchStack.findById(connectionAllowed.fromUserId);
          if (fromUser) {
            sendConnectionAcceptedEmail(fromUser.emailId, fromUser.firstName, req.user).catch((err) =>
              console.error("Failed to send connection accepted email:", err.message)
            );
          }
        }

        res.json({
            message:"Connection Request "+status
        })

    }catch(err){
        res.status(400).send("ERROR: " + err.message);
    }
});
// ---------- CANCEL a request I sent (only while it is still waiting) ----------
connectionRouter.delete("/request/cancel/:requestId", userAuth, async (req, res) => {
    try {
        const { requestId } = req.params;
        if (!mongoose.isValidObjectId(requestId)) {
            throw new Error("Invalid request id.");
        }
        // Only MY request, only while "interested". Deleting it frees the pair for a new request later.
        const result = await ConnectionRequest.deleteOne({
            _id: requestId,
            fromUserId: req.user._id,
            status: "interested",
        });
        if (result.deletedCount === 0) {
            return res.status(400).send("ERROR: Request not found");
        }
        res.json({ message: "Request cancelled" });
    } catch (err) {
        res.status(400).send("ERROR: " + err.message);
    }
});

// ---------- UNMATCH: end an accepted connection ----------
// The record is kept with status "unmatched" (not deleted), so the two never
// see each other in the feed again and cannot send new requests.
connectionRouter.post("/request/unmatch/:userId", userAuth, async (req, res) => {
    try {
        const { userId } = req.params;
        if (!mongoose.isValidObjectId(userId)) {
            throw new Error("Invalid user id.");
        }
        const me = req.user._id;
        const result = await ConnectionRequest.updateOne(
            {
                status: "accepted",
                $or: [
                    { fromUserId: me, toUserId: userId },
                    { fromUserId: userId, toUserId: me },
                ],
            },
            { $set: { status: "unmatched" } }
        );
        if (result.matchedCount === 0) {
            return res.status(400).send("ERROR: You are not connected with this user");
        }
        res.json({ message: "Connection ended" });
    } catch (err) {
        res.status(400).send("ERROR: " + err.message);
    }
});

// ---------- UNDO my last swipe (ignore or still-waiting interested, within 10 minutes) ----------
connectionRouter.post("/request/undo", userAuth, async (req, res) => {
    try {
        const last = await ConnectionRequest.findOne({
            fromUserId: req.user._id,
            status: { $in: ["ignore", "interested"] },
            updatedAt: { $gte: new Date(Date.now() - UNDO_WINDOW_MS) },
        }).sort({ updatedAt: -1 });

        if (!last) {
            return res.status(400).send("ERROR: Nothing to undo");
        }

        const person = await UserMatchStack.findById(last.toUserId).select(PUBLIC_FIELDS);
        await ConnectionRequest.deleteOne({ _id: last._id });

        // Undoing an "interested" swipe gives today's free swipe back (premium users never used one)
        if (last.status === "interested" && !isPremiumNow(req.user)) {
            await giveBackSwipe(req.user._id);
        }

        // Send the person back so the browser can put the card on top again
        res.json({ message: "Undone", user: person });
    } catch (err) {
        res.status(400).send("ERROR: " + err.message);
    }
});

module.exports = connectionRouter;