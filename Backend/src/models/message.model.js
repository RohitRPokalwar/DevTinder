/**
 * FILE: models/message.model.js
 * SUMMARY: One chat message. roomId is the two user ids sorted and joined
 * ("id1-id2"), so both people share the same room name. The index on
 * (roomId, createdAt) makes "latest 50 messages of this chat" fast.
 * readAt is empty until the OTHER person has opened the chat; empty = "unread".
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
      ref: "UserMatchStack",
      required: true,
    },
    text: {
      type: String,
      required: true,
      trim: true,
      maxLength: 1000,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

messageSchema.index({ roomId: 1, createdAt: 1 });
// "How many unread messages in each of my chats?"
messageSchema.index({ roomId: 1, senderId: 1, readAt: 1 });

module.exports = mongoose.model("Message", messageSchema);
