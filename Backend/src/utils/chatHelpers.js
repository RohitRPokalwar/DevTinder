/**
 * FILE: utils/chatHelpers.js
 * SUMMARY: Two small helpers shared by the chat route and the chat socket.
 *   getRoomId(a, b)     same room name for both people, whoever builds it
 *   areConnected(a, b)  true only when the two users have an ACCEPTED connection (and no block)
 *   getConnectedIds(id) text ids of everyone I can chat with
 */
const ConnectionRequest = require("../models/connectionRequest.model");
const { isBlockedEitherWay, getBlockedIds } = require("./blockHelpers");

// Sorting makes ("u2","u1") and ("u1","u2") give the same name: "u1-u2"
const getRoomId = (a, b) => [a.toString(), b.toString()].sort().join("-");

// Callers must check that both ids are valid MongoDB ids first
// A block (either direction) ends the chat even if the connection is still "accepted"
const areConnected = async (a, b) => {
  if (await isBlockedEitherWay(a, b)) return false;
  const found = await ConnectionRequest.exists({
    status: "accepted",
    $or: [
      { fromUserId: a, toUserId: b },
      { fromUserId: b, toUserId: a },
    ],
  });
  return Boolean(found);
};

// Everyone I am connected with (accepted) and not blocked either way, as text ids
const getConnectedIds = async (userId) => {
  const rows = await ConnectionRequest.find({
    status: "accepted",
    $or: [{ fromUserId: userId }, { toUserId: userId }],
  })
    .select("fromUserId toUserId")
    .lean();

  const blocked = await getBlockedIds(userId);
  return rows
    .map((r) => (String(r.fromUserId) === String(userId) ? String(r.toUserId) : String(r.fromUserId)))
    .filter((id) => !blocked.has(id));
};

module.exports = { getRoomId, areConnected, getConnectedIds };
