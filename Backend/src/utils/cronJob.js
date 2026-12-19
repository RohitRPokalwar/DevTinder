/**
 * FILE: utils/cronJob.js
 * SUMMARY: Sends the daily digest email at 9:00 every day (server time).
 * It uses 3 database queries in total, not 2 per user:
 *   1. waiting requests per user, 2. matches in the last 24 hours, 3. the users to email.
 * One failed email does not stop the others. Does nothing if the admin switched emails off.
 */
const cron = require("node-cron");
const User = require("../models/user.model");
const ConnectionRequest = require("../models/connectionRequest.model");
const { sendDailyDigestEmail, isEmailEnabled, isDailyDigestEnabled } = require("./emailService");

// Runs every day at 9:00 AM
cron.schedule("0 9 * * *", async () => {
  console.log("Cron: Running daily digest job...");

  try {
    // Stop early if the admin switched emails off
    if (!(await isEmailEnabled()) || !(await isDailyDigestEnabled())) {
      console.log("Cron: emails are switched off, nothing to do");
      return;
    }

    // "New matches" = accepted in the last 24 hours
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);

    // Query 1: waiting requests per user  (userId -> count)
    const pendingRows = await ConnectionRequest.aggregate([
      { $match: { status: "interested" } },
      { $group: { _id: "$toUserId", count: { $sum: 1 } } },
    ]);
    const pendingByUser = new Map(pendingRows.map((r) => [r._id.toString(), r.count]));

    // Query 2: matches accepted in the last 24 hours
    const newMatches = await ConnectionRequest.find({
      status: "accepted",
      updatedAt: { $gte: since },
    })
      .populate("fromUserId", "firstName lastName about")
      .populate("toUserId", "firstName lastName about");

    // userId -> the people they matched with
    const matchesByUser = new Map();
    const addMatch = (userId, other) => {
      const key = userId.toString();
      if (!matchesByUser.has(key)) matchesByUser.set(key, []);
      matchesByUser.get(key).push(other);
    };
    newMatches.forEach((r) => {
      if (!r.fromUserId || !r.toUserId) return; // a deleted user, skip
      addMatch(r.fromUserId._id, r.toUserId);
      addMatch(r.toUserId._id, r.fromUserId);
    });

    // Query 3: only the users who have something to read (name and email only)
    const userIds = new Set([...pendingByUser.keys(), ...matchesByUser.keys()]);
    const users = await User.find({ _id: { $in: [...userIds] } }).select("firstName emailId");

    let sent = 0;
    for (const user of users) {
      try {
        await sendDailyDigestEmail(
          user.emailId,
          user.firstName,
          pendingByUser.get(user._id.toString()) || 0,
          matchesByUser.get(user._id.toString()) || []
        );
        sent++;
      } catch (err) {
        // One failure must not stop the rest
        console.error("Cron: one digest email failed:", err.message);
      }
    }

    console.log(`Cron: Daily digest sent to ${sent} of ${users.length} users`);
  } catch (err) {
    console.error("Cron: Daily digest failed:", err.message);
  }
});

// Every day at 00:05: premium that has run out is switched off.
// (The perks also check premiumUntil themselves, so a missed run cannot give free premium.)
cron.schedule("5 0 * * *", async () => {
  try {
    const result = await User.updateMany(
      { isPremium: true, premiumUntil: { $lt: new Date() } },   // premium whose end date has passed
      { $set: { isPremium: false } }
    );
    console.log("Cron: premium expired for", result.modifiedCount, "users");
  } catch (err) {
    console.error("Cron: premium expiry failed:", err.message);
  }
});
