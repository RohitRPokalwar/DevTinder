// Tests for the business rules that need no database: input validation, Premium and
// daily-swipe maths, chat room names, cookie settings and the ConnectionRequest model rules.
const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { validateSignUpData, validateEditProfileData } = require("../src/utils/validation");
const { FREE_SWIPES_PER_DAY, isPremiumNow, swipesLeftToday } = require("../src/utils/swipeLimit");
const { getRoomId } = require("../src/utils/chatHelpers");
const cookieOptions = require("../src/utils/cookieOptions");
const ConnectionRequest = require("../src/models/connectionRequest.model");

const signup = (over = {}) => ({
  body: { firstName: "Priya", lastName: "Sharma", emailId: "priya@example.com", password: "Strong@123", ...over },
});

// ---------- validation ----------
test("signup: a correct form passes", () => {
  assert.doesNotThrow(() => validateSignUpData(signup()));
});

test("signup: rejects a weak password", () => {
  assert.throws(() => validateSignUpData(signup({ password: "test@123" })), /strong Password/);
});

test("signup: rejects a bad email", () => {
  assert.throws(() => validateSignUpData(signup({ emailId: "not-an-email" })), /Email is not valid/);
});

test("signup: rejects empty names", () => {
  assert.throws(() => validateSignUpData(signup({ firstName: "" })), /Name is not valid/);
});

test("signup: rejects non-text values (stops operator injection like {$gt:''})", () => {
  assert.throws(() => validateSignUpData(signup({ emailId: { $gt: "" } })), /must be text/);
  assert.throws(() => validateSignUpData(signup({ password: 12345678 })), /must be text/);
});

test("edit profile: only the allowed fields can be changed", () => {
  assert.equal(validateEditProfileData({ body: { about: "Hi", skills: ["React"] } }), true);
  assert.equal(validateEditProfileData({ body: { isAdmin: true } }), false);
  assert.equal(validateEditProfileData({ body: { isPremium: true } }), false);
  assert.equal(validateEditProfileData({ body: { emailId: "x@y.com" } }), false);
});

test("edit profile: size limits", () => {
  assert.throws(() => validateEditProfileData({ body: { about: "x".repeat(301) } }), /300 characters/);
  assert.throws(() => validateEditProfileData({ body: { skills: new Array(21).fill("a") } }), /up to 20 items/);
  assert.throws(() => validateEditProfileData({ body: { skills: ["x".repeat(41)] } }), /40 characters/);
  assert.throws(() => validateEditProfileData({ body: { skills: "React" } }), /list/);
  assert.throws(() => validateEditProfileData({ body: { photoUrl: "h".repeat(501) } }), /500 characters/);
});

// ---------- Premium and the daily swipe limit ----------
test("free swipes per day is 10", () => {
  assert.equal(FREE_SWIPES_PER_DAY, 10);
});

test("isPremiumNow: needs the flag AND a future end date", () => {
  const future = new Date(Date.now() + 86400000);
  const past = new Date(Date.now() - 86400000);
  assert.equal(isPremiumNow({ isPremium: true, premiumUntil: future }), true);
  assert.equal(isPremiumNow({ isPremium: true, premiumUntil: past }), false);
  assert.equal(isPremiumNow({ isPremium: true }), false);
  assert.equal(isPremiumNow({ isPremium: false, premiumUntil: future }), false);
  assert.equal(isPremiumNow({}), false);
});

test("swipesLeftToday: counts down today and resets on a new day", () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(swipesLeftToday({ swipeDay: today, swipeCount: 3 }), 7);
  assert.equal(swipesLeftToday({ swipeDay: today, swipeCount: 10 }), 0);
  assert.equal(swipesLeftToday({ swipeDay: today, swipeCount: 99 }), 0);
  assert.equal(swipesLeftToday({ swipeDay: "2000-01-01", swipeCount: 10 }), 10);
  assert.equal(swipesLeftToday({}), 10);
});

// ---------- chat and cookies ----------
test("getRoomId: the same room for both people, in any order", () => {
  assert.equal(getRoomId("u2", "u1"), "u1-u2");
  assert.equal(getRoomId("u1", "u2"), getRoomId("u2", "u1"));
});

test("cookie: httpOnly, 7 days and a sameSite value", () => {
  assert.equal(cookieOptions.httpOnly, true);
  assert.equal(cookieOptions.maxAge, 7 * 24 * 60 * 60 * 1000);
  assert.ok(["lax", "none", "strict"].includes(cookieOptions.sameSite));
});

// ---------- ConnectionRequest model (no database needed) ----------
const id = () => new mongoose.Types.ObjectId();

test("ConnectionRequest: pairKey is the same for A->B and B->A", async () => {
  const a = id();
  const b = id();
  const first = new ConnectionRequest({ fromUserId: a, toUserId: b, status: "interested" });
  const second = new ConnectionRequest({ fromUserId: b, toUserId: a, status: "interested" });
  await first.validate();
  await second.validate();
  assert.ok(first.pairKey);
  assert.equal(first.pairKey, second.pairKey);
});

test("ConnectionRequest: an ignore record has no pairKey (so it never blocks a later request)", async () => {
  const doc = new ConnectionRequest({ fromUserId: id(), toUserId: id(), status: "ignore" });
  await doc.validate();
  assert.equal(doc.pairKey, undefined);
});

test("ConnectionRequest: unknown statuses are rejected", async () => {
  const doc = new ConnectionRequest({ fromUserId: id(), toUserId: id(), status: "married" });
  await assert.rejects(() => doc.validate(), /not a valid status/i);
});

test("ConnectionRequest: sending a request to yourself is refused on save", async () => {
  const me = id();
  const doc = new ConnectionRequest({ fromUserId: me, toUserId: me, status: "interested" });
  // Run only the pre-save hooks (a real save() would need a database)
  const error = await new Promise((resolve) => {
    ConnectionRequest.schema.s.hooks.execPre("save", doc, [], (err) => resolve(err || null));
  });
  assert.match(String(error && error.message), /yourself/);
});

test("ConnectionRequest: the indexes that stop duplicate requests exist", () => {
  const indexes = ConnectionRequest.schema.indexes();
  const pair = indexes.find(([fields]) => fields.fromUserId === 1 && fields.toUserId === 1);
  assert.ok(pair && pair[1].unique === true, "unique (fromUserId, toUserId)");
  const key = indexes.find(([fields]) => fields.pairKey === 1);
  assert.ok(key && key[1].unique === true && key[1].sparse === true, "unique sparse pairKey");
});
