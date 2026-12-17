/**
 * FILE: models/message.model.js
 * SUMMARY: One chat message. roomId is the two user ids sorted and joined
 * ("id1-id2"), so both people share the same room name. The index on
 * (roomId, createdAt) makes "latest 50 messages of this chat" fast.
 */
const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    roomId: {
      type: String,
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserDevTinder",
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxLength: 1000,
    },
  },
  { timestamps: true }
);

messageSchema.index({ roomId: 1, createdAt: 1 });

module.exports = mongoose.model("Message", messageSchema);
