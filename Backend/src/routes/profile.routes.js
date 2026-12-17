/**
 * FILE: routes/profile.routes.js
 * SUMMARY: Profile routes (all start with /api, all need login):
 *   GET   /profile/view/:userId  someone's PUBLIC profile (uses an LRU cache)
 *   GET   /profile/view          my own profile
 *   PATCH /profile/update        edit my profile (allowed fields only)
 * The cache keeps up to 100 recent public profiles in memory. When a profile
 * is edited, its cache entry is deleted so nobody sees old data.
 */
const express = require("express");
const mongoose = require("mongoose");

const profileRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");
const { validateEditProfileData } = require("../utils/validation");
const UserDevTinder = require("../models/user.model");
const LRUCache = require("../utils/LRUCache");

// In-memory cache for public profiles (max 100)
const profileCache = new LRUCache(100);

// ---------- SOMEONE'S PUBLIC PROFILE ----------
profileRouter.get("/profile/view/:userId", userAuth, async (req, res) => {
    try {
        const userId = req.params.userId;

        // A real MongoDB id is required
        if (!mongoose.isValidObjectId(userId)) {
            return res.status(400).send("ERROR: Invalid user id");
        }

        // 1. Cache first (fast, no database call)
        const cachedProfile = profileCache.get(userId);
        if (cachedProfile) {
            return res.send(cachedProfile);
        }

        // 2. Database: only public fields (no email, no password)
        const user = await UserDevTinder.findById(userId).select(
            "firstName lastName photoUrl about skills isPremium"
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
        res.status(400).send("ERROR: " + err.message);
    }
});

module.exports = profileRouter;
