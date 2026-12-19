/**
 * FILE: models/block.model.js
 * SUMMARY: One record = "blockerId blocked blockedId".
 * A block works in BOTH directions: neither person can see the other in the feed,
 * send requests, open the profile or chat. Only the blocker can undo it (unblock).
 * The unique index stops the same block from being saved twice.
 */
const mongoose = require("mongoose");

const blockSchema = new mongoose.Schema(
  {
    blockerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserMatchStack",
      required: true,
    },
    blockedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserMatchStack",
      required: true,
    },
  },
  { timestamps: true }
);

blockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
// "Who blocked me?" lookups
blockSchema.index({ blockedId: 1 });

module.exports = mongoose.model("Block", blockSchema);
