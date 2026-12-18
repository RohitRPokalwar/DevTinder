const express = require("express");
const mongoose = require("mongoose");

const connectionRouter = express.Router();
const {userAuth} = require("../middlewares/auth.middleware");
const ConnectionRequest = require("../models/connectionRequest.model");
const UserDevTinder = require("../models/user.model");
const { sendConnectionRequestEmail, sendConnectionAcceptedEmail } = require("../utils/emailService");

connectionRouter.post("/request/send/:status/:toUserId", userAuth, async (req, res) => {
    try {
        const fromUser = req.user; // already loaded by userAuth
        const fromUserId = fromUser._id;
        const { status, toUserId } = req.params;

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
        const toUser = await UserDevTinder.findById(toUserId);
        if (!toUser) {
            throw new Error("User not found.");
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
            throw new Error("Connection request already sent.");
        }

        // 5. Did I ignore this person before? Then just change that record.
        let connectionRequest = await ConnectionRequest.findOne({ fromUserId, toUserId });
        if (connectionRequest) {
            connectionRequest.status = status;
        } else {
            connectionRequest = new ConnectionRequest({ fromUserId, toUserId, status });
        }
        await connectionRequest.save();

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

        if(!connectionAllowed){
            return res.status(400).json({message : "Connection Request not Found"});
        }

        connectionAllowed.status=status;

        await connectionAllowed.save();

        if (status === "accepted") {
          // The accepter is the logged-in user (req.user), so only the sender needs one lookup
          const fromUser = await UserDevTinder.findById(connectionAllowed.fromUserId);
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
module.exports = connectionRouter;