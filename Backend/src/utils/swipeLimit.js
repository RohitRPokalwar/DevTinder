// FILE: utils/swipeLimit.js
// The premium perks logic in one place.
//   isPremiumNow(user)      is this person premium RIGHT NOW?
//   takeFreeSwipe(userId)   use one of today's free "interested" swipes (false = limit reached)
//   giveBackSwipe(userId)   give one back (undo, or a save that failed)
//   swipesLeftToday(user)   how many free swipes remain today
// Free users get FREE_SWIPES_PER_DAY "interested" swipes a day. Passing does not use one up,
// but once all are used, passing is refused too until tomorrow (or Premium).

const User = require("../models/user.model");

const FREE_SWIPES_PER_DAY = 10;
// "2026-12-19" in server time. When the date changes, the counter starts again.
const todayKey = () => new Date().toISOString().slice(0, 10);
// Premium means: the flag is on AND the end date is still in the future.
// Checking the date too means a cron job that did not run cannot give free premium.
const isPremiumNow = (user) =>
    Boolean(user.isPremium && user.premiumUntil && user.premiumUntil > new Date());

// Use one free swipe. Returns true if allowed, false if today's limit is used up.
const takeFreeSwipe = async (userId) => {
    const today = todayKey();

    // Step 1: if the saved day is not today, start a new day at 0.
    // The filter "swipeDay != today" makes this safe to run twice at the same time.
    await User.updateOne(
        { _id: userId, swipeDay: { $ne: today } },
        { $set: { swipeDay: today, swipeCount: 0 } }
    );

    // Step 2: add 1 ONLY while the count is below the limit. This is ONE atomic
    // database operation, so two fast clicks cannot both slip past the limit
    // (a "read the count, then write it" version could).
    const result = await User.updateOne(
        { _id: userId, swipeDay: today, swipeCount: { $lt: FREE_SWIPES_PER_DAY } },
        { $inc: { swipeCount: 1 } }
    );
    return result.modifiedCount === 1;      // 1 = it matched and counted, 0 = limit reached
};

// Give one swipe back, but never below 0 and only for today's counter.
const giveBackSwipe = async (userId) => {
  await User.updateOne(
    { _id: userId, swipeDay: todayKey(), swipeCount: { $gt: 0 } },
    { $inc: { swipeCount: -1 } }
  );
};


// For the "free swipes left today" line on the Premium page.
const swipesLeftToday = (user) =>
  user.swipeDay === todayKey()
    ? Math.max(0, FREE_SWIPES_PER_DAY - (user.swipeCount || 0))
    : FREE_SWIPES_PER_DAY;

module.exports = { FREE_SWIPES_PER_DAY, isPremiumNow, takeFreeSwipe, giveBackSwipe, swipesLeftToday };