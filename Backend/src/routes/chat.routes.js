/**
 * FILE: routes/chat.routes.js
 * SUMMARY: Chat history (login needed, starts with /api):
 *   GET /chat/unread          unread message counts: { total, byUser: { userId: count } }
 *   GET /chat/online          ids of my connections that are online right now
 *   GET /chat/:targetUserId   the latest 50 messages between me and that user,
 *                             oldest first. Only allowed between connected users.
 * New messages arrive live through the socket (utils/chatSocket.js).
 */
const express = require("express");
const mongoose = require("mongoose");

const chatRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");
const Message = require("../models/message.model");
const { getRoomId, areConnected, getConnectedIds } = require("../utils/chatHelpers");
const { filterOnline } = require("../utils/chatSocket");

// These two come BEFORE "/chat/:targetUserId", or "unread" would be read as a user id
chatRouter.get("/chat/unread", userAuth, async (req, res) => {
  try {
    const me = req.user._id;
    const others = await getConnectedIds(me);
    const roomToOther = new Map(others.map((o) => [getRoomId(me, o), o]));

    const rows = roomToOther.size
      ? await Message.aggregate([
          { $match: { roomId: { $in: [...roomToOther.keys()] }, senderId: { $ne: me }, readAt: null } },
          { $group: { _id: "$roomId", count: { $sum: 1 } } },
        ])
      : [];

    const byUser = {};
    let total = 0;
    rows.forEach((row) => {
      byUser[roomToOther.get(row._id)] = row.count;
      total += row.count;
    });
    res.json({ total, byUser });
  } catch (err) {
    console.error("chat unread error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

chatRouter.get("/chat/online", userAuth, async (req, res) => {
  try {
    res.json(filterOnline(await getConnectedIds(req.user._id)));
  } catch (err) {
    console.error("chat online error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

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
      .select("senderId text createdAt readAt");

    res.json(latest.reverse());
  } catch (err) {
    console.error("chat history error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

module.exports = chatRouter;
