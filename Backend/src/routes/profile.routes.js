/**
 * FILE: routes/profile.routes.js
 * SUMMARY: Profile routes (all start with /api, all need login):
 *   GET   /profile/view/:userId  someone's PUBLIC profile (uses an LRU cache)
 *   GET   /profile/view          my own profile
 *   PATCH /profile/update        edit my profile (allowed fields only)
 *   POST  /profile/photo         upload my photo (raw JPG/PNG/WebP body, max 2 MB)
 * The cache keeps up to 100 recent public profiles in memory. When a profile
 * is edited, its cache entry is deleted so nobody sees old data.
 */
const express = require("express");
const mongoose = require("mongoose");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const profileRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");
const { validateEditProfileData } = require("../utils/validation");
const UserMatchStack = require("../models/user.model");
const profileCache = require("../utils/profileCache");   // shared cache (the webhook clears entries too)
const { isBlockedEitherWay } = require("../utils/blockHelpers");
const ConnectionRequest = require("../models/connectionRequest.model");
const Message = require("../models/message.model");
const Block = require("../models/block.model");
const Report = require("../models/report.model");
const cookieOptions = require("../utils/cookieOptions");

// Uploaded photos live in Backend/uploads (served at /api/uploads, see app.js).
// NOTE: a hosting service with a temporary disk (Vercel, many free plans) deletes these files.
// For a live site store photos in Cloudinary or S3 instead (Phase 3 notes).
const UPLOAD_DIR = path.join(__dirname, "../../uploads");
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Look at the first bytes of the file, not at what the browser claims it is
const detectImageType = (buf) => {
    if (buf.length > 12 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
    if (buf.length > 12 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
    if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
    return null;
};

// In-memory cache for public profiles (max 100)

// ---------- SOMEONE'S PUBLIC PROFILE ----------
profileRouter.get("/profile/view/:userId", userAuth, async (req, res) => {
    try {
        const userId = req.params.userId;

        // A real MongoDB id is required
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).send("ERROR: Invalid user id");
        }

        // A blocked person (either way) looks like a user that does not exist
        if (await isBlockedEitherWay(req.user._id, userId)) {
            return res.status(404).send("User not found");
        }

        // 1. Cache first (fast, no database call)
        const cachedProfile = profileCache.get(userId);
        if (cachedProfile) {
            return res.send(cachedProfile);
        }

        // 2. Database: only public fields (no email, no password)
        const user = await UserMatchStack.findById(userId).select(
            "firstName lastName photoUrl about skills isPremium age gender"
        );
        if (!user) {
            return res.status(404).send("User not found");
        }

        // 3. Remember it for next time
        profileCache.put(userId, user);

        res.send(user);
    } catch (err) {
        console.error("profile/view/:userId error:", err.message);
        res.status(500).send("ERROR: Something went wrong");
    }
});

// ---------- MY OWN PROFILE ----------
// userAuth already loaded the logged-in user into req.user
profileRouter.get("/profile/view", userAuth, (req, res) => {
    res.send(req.user);
});

// ---------- EDIT MY PROFILE ----------
profileRouter.patch("/profile/update", userAuth, async (req, res) => {
    try {
        // Only allowed fields, with sensible sizes (see utils/validation.js)
        if (!validateEditProfileData(req)) {
            throw new Error("Invalid profile data");
        }

        const userLoggedIn = req.user;

        Object.keys(req.body).forEach((key) => {
            userLoggedIn[key] = req.body[key];
        });

        const updatedUser = await userLoggedIn.save();

        // Old copy in the cache is now wrong, so remove it
        profileCache.delete(updatedUser._id.toString());

        // Send the user back (EditProfile.jsx stores res.data as the user)
        res.json(updatedUser);
    } catch (err) {
        // Turn the database's technical wording into one plain sentence for the user
        if (err.name === "ValidationError") {
            const nice = Object.values(err.errors).map((e) => {
                const name = e.path.replace(/([A-Z])/g, " $1").toLowerCase();
                if (e.kind === "required") return "Please fill in your " + name;
                if (e.kind === "min") return "Your " + name + " must be " + e.properties.min + " or more";
                if (e.kind === "max") return "Your " + name + " must be " + e.properties.max + " or less";
                if (e.kind === "minlength") return "Your " + name + " is too short";
                if (e.name === "CastError") return "Your " + name + " is not valid";
                return e.message;
            });
            return res.status(400).send("ERROR: " + nice.join(". "));
        }
        res.status(400).send("ERROR: " + err.message);
    }
});

// ---------- UPLOAD MY PHOTO ----------
// The browser sends the image file itself as the request body (Content-Type image/jpeg, image/png
// or image/webp). express.raw reads it as a Buffer and refuses anything above 2 MB.
profileRouter.post(
    "/profile/photo",
    userAuth,
    express.raw({ type: PHOTO_TYPES, limit: MAX_PHOTO_BYTES }),
    async (req, res) => {
        try {
            if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
                return res.status(400).send("ERROR: Please send a JPG, PNG or WebP image (max 2 MB)");
            }
            const ext = detectImageType(req.body);
            if (!ext) {
                return res.status(400).send("ERROR: That file is not a valid JPG, PNG or WebP image");
            }

            // Random name starting with my id: nobody can guess it or overwrite someone else's file
            const user = req.user;
            const fileName = `${user._id}-${crypto.randomBytes(8).toString("hex")}.${ext}`;
            await fs.promises.mkdir(UPLOAD_DIR, { recursive: true });
            await fs.promises.writeFile(path.join(UPLOAD_DIR, fileName), req.body);

            // Remove my previous uploaded photo (only files that carry MY id in the name)
            const oldName = String(user.photoUrl || "").startsWith("/api/uploads/")
                ? path.basename(user.photoUrl)
                : null;

            user.photoUrl = `/api/uploads/${fileName}`;
            await user.save();
            profileCache.delete(user._id.toString());

            if (oldName && oldName.startsWith(String(user._id))) {
                fs.promises.unlink(path.join(UPLOAD_DIR, oldName)).catch(() => { });
            }

            res.json(user);
        } catch (err) {
            console.error("photo upload error:", err.message);
            res.status(400).send("ERROR: " + err.message);
        }
    }
);

// Delete my account for good: removes the user and everything that points to them.
// The user itself is deleted LAST, so if a step fails the account still exists and can be retried.
profileRouter.post("/profile/delete", userAuth, async (req, res) => {
    try {
        const me = req.user;
        const id = me._id;
        const { password, email } = req.body || {};

        // 1. Prove it is the owner (typeof checks stop {"$ne": ...} tricks).
        //    GitHub users do not know their password, so they type their email instead.
        if (me.githubId) {
            if (typeof email !== "string" || email.trim().toLowerCase() !== me.emailId) {
                throw new Error("Type your email address to confirm");
            }
        } else if (typeof password !== "string" || !(await me.validatePassword(password))) {
            throw new Error("Wrong password");
        }

        // 2. Never leave the app without an admin
        if (me.isAdmin && (await UserMatchStack.countDocuments({ isAdmin: true })) === 1) {
            throw new Error("You are the only admin. Make another admin first");
        }

        // 3. Delete everything that points to this user
        await ConnectionRequest.deleteMany({ $or: [{ fromUserId: id }, { toUserId: id }] });
        await Message.deleteMany({ $or: [{ senderId: id }, { roomId: { $regex: String(id) } }] });
        await Block.deleteMany({ $or: [{ blockerId: id }, { blockedId: id }] });
        await Report.deleteMany({ $or: [{ reporterId: id }, { reportedId: id }] });

        // 4. The uploaded photo file (same safety rule as the photo route: the name must start with the user id)
        const fileName = String(me.photoUrl || "").startsWith("/api/uploads/") ? path.basename(me.photoUrl) : "";
        if (fileName && fileName.startsWith(String(id))) {
            await fs.promises.unlink(path.join(UPLOAD_DIR, fileName)).catch(() => {});
        }

        // 5. The cached public profile, then the user itself (last)
        profileCache.delete(String(id));
        await UserMatchStack.deleteOne({ _id: id });

        res.clearCookie("token", cookieOptions);
        res.json({ message: "Account deleted" });
    } catch (err) {
        res.status(400).send("ERROR : " + err.message);
    }
});

module.exports = profileRouter;
