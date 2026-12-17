/**
 * FILE: routes/chat.routes.js
 * SUMMARY: Chat history (login needed, starts with /api):
 *   GET /chat/:targetUserId   the latest 50 messages between me and that user,
 *                             oldest first. Only allowed between connected users.
 * New messages arrive live through the socket (utils/chatSocket.js).
 */
const express = require("express");
const mongoose = require("mongoose");

const chatRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");
const Message = require("../models/message.model");
const { getRoomId, areConnected } = require("../utils/chatHelpers");

chatRouter.get("/chat/:targetUserId", userAuth, async (req, res) => {
  try {
    const { targetUserId } = req.params;

    if (!mongoose.isValidObjectId(targetUserId)) {
      return res.status(400).send("ERROR: Invalid user id");
    }
    if (!(await areConnected(req.user._id, targetUserId))) {
      return res.status(403).send("ERROR: You can only chat with your connections");
    }

    // Newest 50 first (fast with the index), then flip so the oldest is on top
    const latest = await Message.find({ roomId: getRoomId(req.user._id, targetUserId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .select("senderId text createdAt");

    res.json(latest.reverse());
  } catch (err) {
    console.error("chat history error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

module.exports = chatRouter;
