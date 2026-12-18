/**
 * FILE: migratePairKey.js   (one-time script, run from the Backend folder)
 * SUMMARY: Prepares OLD connection requests for the new unique "pairKey" rule.
 *   1. Finds pairs that have more than one real (non-ignore) request, e.g. A->B and B->A.
 *   2. Keeps ONE per pair (accepted first, then interested, then rejected, then the oldest)
 *      and deletes the others.
 *   3. Writes pairKey on every remaining real request, then builds the unique index.
 * Safe by default: without --yes it only REPORTS what it would do and changes nothing.
 *   PowerShell:  node migratePairKey.js          (report only)
 *                node migratePairKey.js --yes    (apply)
 */
require("dotenv").config({ path: "./src/config/.env" });
const mongoose = require("mongoose");
const connectDB = require("./src/config/database");
const ConnectionRequest = require("./src/models/connectionRequest.model");

// Lower number = kept first
const RANK = { accepted: 0, interested: 1, rejected: 2 };

const run = async () => {
  try {
    if (process.env.NODE_ENV === "production") {
      console.error("Refusing to run: NODE_ENV is production. Run it from a trusted machine instead.");
      process.exit(1);
    }
    await connectDB();
    console.log(`Database connected: "${mongoose.connection.name}"`);
    const apply = process.argv.includes("--yes");

    // Use the raw collection so the model's hooks and index do not get in the way
    const col = ConnectionRequest.collection;
    const real = await col.find({ status: { $ne: "ignore" } }).toArray();

    // Group by pair (same key for A->B and B->A)
    const groups = new Map();
    for (const doc of real) {
      const key = [String(doc.fromUserId), String(doc.toUserId)].sort().join("-");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(doc);
    }

    let toDelete = [];
    for (const docs of groups.values()) {
      if (docs.length < 2) continue;
      docs.sort(
        (a, b) =>
          (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) ||
          new Date(a.createdAt) - new Date(b.createdAt)
      );
      toDelete.push(...docs.slice(1).map((d) => d._id)); // keep the first one
    }

    console.log(`Real requests: ${real.length} | pairs: ${groups.size} | duplicates to delete: ${toDelete.length}`);

    if (!apply) {
      console.log("Report only. Run again with --yes to apply.");
      process.exit(0);
    }

    if (toDelete.length) await col.deleteMany({ _id: { $in: toDelete } });

    const ops = [];
    for (const [key, docs] of groups) {
      const keeper = docs[0]; // sorted above when it was a duplicate pair; single otherwise
      ops.push({ updateOne: { filter: { _id: keeper._id }, update: { $set: { pairKey: key } } } });
    }
    if (ops.length) await col.bulkWrite(ops);

    await ConnectionRequest.syncIndexes();
    console.log("Done: duplicates removed, pairKey written, indexes synced.");
    process.exit(0);
  } catch (err) {
    console.error("Migration failed:", err);
    process.exit(1);
  }
};

run();
