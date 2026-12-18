/**
 * FILE: utils/blockHelpers.js
 * SUMMARY: Small helpers so every route treats blocks the same way.
 *   getBlockedIds(userId)         Set of ids I blocked OR who blocked me (text ids)
 *   isBlockedEitherWay(a, b)      true if either of the two blocked the other
 * Callers must check that the ids are valid MongoDB ids first.
 */
const Block = require("../models/block.model");

const getBlockedIds = async (userId) => {
  const rows = await Block.find({
    $or: [{ blockerId: userId }, { blockedId: userId }],
  })
    .select("blockerId blockedId")
    .lean();

  const ids = new Set();
  rows.forEach((r) => {
    ids.add(String(r.blockerId));
    ids.add(String(r.blockedId));
  });
  ids.delete(String(userId)); // keep only the OTHER people
  return ids;
};

const isBlockedEitherWay = async (a, b) =>
  Boolean(
    await Block.exists({
      $or: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    })
  );

module.exports = { getBlockedIds, isBlockedEitherWay };
