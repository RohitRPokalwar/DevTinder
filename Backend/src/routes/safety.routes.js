/**
 * FILE: routes/safety.routes.js
 * SUMMARY: Block and report other users (all start with /api, login needed):
 *   POST   /block/:userId    block someone (an accepted connection is hidden, and comes back on unblock)
 *   DELETE /block/:userId    unblock someone I blocked
 *   GET    /blocks           the people I blocked
 *   POST   /report/:userId   report someone: { reason, details }
 * A block hides both people from each other (feed, requests, profile, chat).
 * Admins read the reports in routes/admin.routes.js.
 */
const express = require("express");
const mongoose = require("mongoose");

const safetyRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");
const Block = require("../models/block.model");
const Report = require("../models/report.model");
const UserMatchStack = require("../models/user.model");
const { syncPresence } = require("../utils/chatSocket");

// Checks the :userId in the address: valid id, not me, and the user exists
const loadTarget = async (req) => {
  const { userId } = req.params;
  if (!mongoose.isValidObjectId(userId)) throw new Error("Invalid user id");
  if (req.user._id.equals(userId)) throw new Error("You cannot do this to yourself");
  const target = await UserMatchStack.findById(userId).select("_id");
  if (!target) throw new Error("User not found");
  return target;
};

// ---------- BLOCK ----------
safetyRouter.post("/block/:userId", userAuth, async (req, res) => {
  try {
    const target = await loadTarget(req);
    const me = req.user._id;

    // upsert = blocking twice is harmless
    await Block.updateOne(
      { blockerId: me, blockedId: target._id },
      { $setOnInsert: { blockerId: me, blockedId: target._id } },
      { upsert: true }
    );

    // The connection is NOT changed: while the block exists every list, request, profile and
    // chat already hides the pair. Unblocking removes the block and the connection is back.

    res.json({ message: "User blocked" });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});

// ---------- UNBLOCK ----------
safetyRouter.delete("/block/:userId", userAuth, async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) throw new Error("Invalid user id");
    await Block.deleteOne({ blockerId: req.user._id, blockedId: userId });
    // They see each other again: tell both sides who is online right now
    syncPresence(req.user._id, userId);
    res.json({ message: "User unblocked" });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});

// ---------- MY BLOCK LIST ----------
safetyRouter.get("/blocks", userAuth, async (req, res) => {
  try {
    const rows = await Block.find({ blockerId: req.user._id })
      .sort({ createdAt: -1 })
      .populate("blockedId", "firstName lastName photoUrl");
    res.json(rows.filter((r) => r.blockedId).map((r) => r.blockedId));
  } catch (err) {
    console.error("blocks error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

// ---------- REPORT ----------
safetyRouter.post("/report/:userId", userAuth, async (req, res) => {
  try {
    const target = await loadTarget(req);
    const { reason, details } = req.body || {};

    if (typeof reason !== "string") throw new Error("Please choose a reason");
    if (details !== undefined && (typeof details !== "string" || details.length > 300)) {
      throw new Error("Details must be text of 300 characters or less");
    }

    // One open report per person against the same user (stops flooding)
    const already = await Report.exists({
      reporterId: req.user._id,
      reportedId: target._id,
      status: "open",
    });
    if (already) throw new Error("You already reported this user. We are reviewing it.");

    await Report.create({
      reporterId: req.user._id,
      reportedId: target._id,
      reason,
      details,
    });
    res.json({ message: "Report sent. Thank you." });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});

module.exports = safetyRouter;
