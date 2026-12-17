/**
 * FILE: utils/chatHelpers.js
 * SUMMARY: Two small helpers shared by the chat route and the chat socket.
 *   getRoomId(a, b)     same room name for both people, whoever builds it
 *   areConnected(a, b)  true only when the two users have an ACCEPTED connection
 */
const ConnectionRequest = require("../models/connectionRequest.model");

// Sorting makes ("u2","u1") and ("u1","u2") give the same name: "u1-u2"
const getRoomId = (a, b) => [a.toString(), b.toString()].sort().join("-");

// Callers must check that both ids are valid MongoDB ids first
const areConnected = async (a, b) => {
  const found = await ConnectionRequest.exists({
    status: "accepted",
    $or: [
      { fromUserId: a, toUserId: b },
      { fromUserId: b, toUserId: a },
    ],
  });
  return Boolean(found);
};

module.exports = { getRoomId, areConnected };
