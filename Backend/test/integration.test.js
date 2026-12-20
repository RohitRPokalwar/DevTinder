// Integration tests: the REAL routes, the REAL middleware and a REAL MongoDB, filled with the
// REAL 30 profiles from seedUsers.js. Uses the isolated database "matchstack_test"
// (see test/helpers/testEnv.js). Skipped automatically when no MongoDB is configured.
const { test, before, after, describe } = require("node:test");
const assert = require("node:assert/strict");
const env = require("./helpers/testEnv");
const { takeFreeSwipe, giveBackSwipe, FREE_SWIPES_PER_DAY } = require("../src/utils/swipeLimit");

const { api, login, makeUser, User, ConnectionRequest, Block } = env;
const skip = !env.hasDatabase && "no MongoDB configured (set MONGO_TEST_URI or DB_CONNECTION_SECRET)";

describe("MatchStack API with a real database", { skip }, () => {
  let base;
  let server;
  let seeds; // the 30 real profiles, as saved in the database

  before(async () => {
    await env.connect();
    seeds = await env.seedProfiles();
    ({ server, base } = await env.startServer());
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await env.cleanUpAndDisconnect();
  });

  // The ranking rule from routes/user.routes.js, written again here from scratch:
  // 10 points per shared skill (each skill once, ignoring case) + 5 if the person is Premium.
  const expectedOrder = (mySkills, candidates) => {
    const mine = new Set(mySkills.map((s) => s.toLowerCase()));
    return candidates
      .map((u) => {
        const own = new Set(u.skills.map((s) => s.toLowerCase()));
        const shared = [...own].filter((s) => mine.has(s)).length;
        return { id: String(u._id), score: shared * 10 + (u.isPremium ? 5 : 0) };
      })
      .sort((a, b) => b.score - a.score || (a.id < b.id ? 1 : -1))
      .map((x) => x.id);
  };

  // ---------- Seed data ----------
  test("the 30 real profiles are loaded", async () => {
    assert.equal(seeds.length, 30);
    assert.equal(await User.countDocuments(), 30);
  });

  // ---------- Login and the auth guard ----------
  describe("login and auth", () => {
    test("correct password gives a login cookie", async () => {
      const res = await login(base, "priya.sharma@example.com");
      assert.equal(res.status, 200);
      assert.ok(res.token, "token cookie");
    });

    test("wrong password and unknown email give the same message (no user enumeration)", async () => {
      const wrong = await login(base, "priya.sharma@example.com", "Wrong@12345");
      const unknown = await login(base, "nobody@example.com");
      assert.equal(wrong.status, 400);
      assert.equal(unknown.status, 400);
      assert.equal(wrong.text, unknown.text);
      assert.match(wrong.text, /Invalid credentials/);
    });

    test("an injection object instead of text is refused", async () => {
      const res = await api(base, "POST", "/api/login", { body: { emailId: { $ne: null }, password: { $ne: null } } });
      assert.equal(res.status, 400);
    });

    test("protected routes need a real login", async () => {
      assert.equal((await api(base, "GET", "/api/user/feed")).status, 401);
      const forged = await api(base, "GET", "/api/user/feed", { cookie: "token=not.a.real.token" });
      assert.equal(forged.status, 401);
    });
  });

  // ---------- Feed ----------
  describe("feed ranking", () => {
    let me;
    let cookie;
    before(async () => {
      me = await makeUser({ skills: ["React", "Node.js", "MongoDB"] });
      cookie = (await login(base, me.emailId)).cookie;
    });

    const everyoneElse = () => User.find({ _id: { $ne: me._id } });

    test("the feed matches an independent ranking of every other profile", async () => {
      const res = await api(base, "GET", "/api/user/feed?limit=50", { cookie });
      assert.equal(res.status, 200);
      const others = await everyoneElse();
      assert.ok(others.length >= 30, "the 30 real profiles are in there");
      const got = res.json.map((u) => String(u._id));
      assert.deepEqual(got, expectedOrder(me.skills, others).slice(0, 50));
    });

    test("people with more shared skills always come before people with fewer", async () => {
      const res = await api(base, "GET", "/api/user/feed?limit=50", { cookie });
      const mine = new Set(me.skills.map((s) => s.toLowerCase()));
      const counts = res.json.map((u) => new Set(u.skills.map((s) => s.toLowerCase())).size && [...new Set(u.skills.map((s) => s.toLowerCase()))].filter((s) => mine.has(s)).length);
      assert.deepEqual(counts, [...counts].sort((x, y) => y - x)); // 10 points per skill beats the 5-point Premium boost
      assert.ok(counts[0] >= 2, "the top person shares at least 2 skills with a React/Node.js/MongoDB developer");
    });

    test("never shows myself and never leaks private fields", async () => {
      const res = await api(base, "GET", "/api/user/feed?limit=50", { cookie });
      assert.ok(!res.json.some((u) => String(u._id) === String(me._id)));
      for (const u of res.json) {
        assert.equal(u.password, undefined);
        assert.equal(u.emailId, undefined);
        assert.equal(u.githubId, undefined);
      }
    });

    test("pages do not overlap and follow the same order", async () => {
      const page1 = (await api(base, "GET", "/api/user/feed?limit=10&page=1", { cookie })).json.map((u) => String(u._id));
      const page2 = (await api(base, "GET", "/api/user/feed?limit=10&page=2", { cookie })).json.map((u) => String(u._id));
      assert.equal(page1.length, 10);
      assert.equal(page2.length, 10);
      assert.equal(new Set([...page1, ...page2]).size, 20);
      assert.deepEqual([...page1, ...page2], expectedOrder(me.skills, await everyoneElse()).slice(0, 20));
    });

    test("age filter keeps only people inside the range; a reversed range is refused", async () => {
      const res = await api(base, "GET", "/api/user/feed?limit=50&minAge=24&maxAge=27", { cookie });
      assert.equal(res.status, 200);
      assert.ok(res.json.length > 0);
      assert.ok(res.json.every((u) => u.age >= 24 && u.age <= 27));
      assert.equal((await api(base, "GET", "/api/user/feed?minAge=30&maxAge=20", { cookie })).status, 400);
    });

    test("skills filter is Premium only (403 for free, works for Premium, any letter case)", async () => {
      const free = await api(base, "GET", "/api/user/feed?skills=react", { cookie });
      assert.equal(free.status, 403);
      assert.match(free.text, /Premium/);

      const premium = await makeUser({ isPremium: true, premiumUntil: new Date(Date.now() + 86400000) });
      const pc = (await login(base, premium.emailId)).cookie;
      const res = await api(base, "GET", "/api/user/feed?limit=50&skills=react", { cookie: pc });
      assert.equal(res.status, 200);
      const expected = await User.countDocuments({ _id: { $ne: premium._id }, skills: { $regex: /^react$/i } });
      assert.ok(expected >= 5, "several of the real profiles list React");
      assert.equal(res.json.length, expected);
      assert.ok(res.json.every((u) => u.skills.some((s) => s.toLowerCase() === "react")));
    });

    test("regex characters in the skills filter are treated as plain text", async () => {
      const premium = await makeUser({ isPremium: true, premiumUntil: new Date(Date.now() + 86400000) });
      const pc = (await login(base, premium.emailId)).cookie;
      const res = await api(base, "GET", "/api/user/feed?skills=.*", { cookie: pc });
      assert.equal(res.status, 200);
      assert.equal(res.json.length, 0); // ".*" is not a skill, it must not match everyone
    });
  });

  // ---------- Swipes ----------
  describe("swiping", () => {
    test("interested and ignore both remove the person from my feed", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      const [a, b] = seeds;
      assert.equal((await api(base, "POST", `/api/request/send/interested/${a._id}`, { cookie })).status, 200);
      assert.equal((await api(base, "POST", `/api/request/send/ignore/${b._id}`, { cookie })).status, 200);
      const feed = (await api(base, "GET", "/api/user/feed?limit=50", { cookie })).json.map((u) => String(u._id));
      const seedIds = new Set(seeds.map((u) => String(u._id)));
      assert.equal(feed.filter((id) => seedIds.has(id)).length, 28); // 30 real profiles minus the two I swiped
      assert.ok(!feed.includes(String(a._id)) && !feed.includes(String(b._id)));
    });

    test("a second swipe on the same person is refused and creates no second record", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      const target = seeds[5];
      await api(base, "POST", `/api/request/send/interested/${target._id}`, { cookie });
      const again = await api(base, "POST", `/api/request/send/interested/${target._id}`, { cookie });
      assert.equal(again.status, 400);
      assert.match(again.text, /already sent/i);
      assert.equal(await ConnectionRequest.countDocuments({ fromUserId: me._id, toUserId: target._id }), 1);
    });

    test("bad input is refused: yourself, a fake id, an unknown status", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      assert.equal((await api(base, "POST", `/api/request/send/interested/${me._id}`, { cookie })).status, 400);
      assert.equal((await api(base, "POST", "/api/request/send/interested/not-an-id", { cookie })).status, 400);
      assert.equal((await api(base, "POST", `/api/request/send/married/${seeds[0]._id}`, { cookie })).status, 400);
    });

    test("a user with an unverified email cannot swipe", async () => {
      const me = await makeUser({ isEmailVerified: false });
      const cookie = (await login(base, me.emailId)).cookie;
      const res = await api(base, "POST", `/api/request/send/interested/${seeds[0]._id}`, { cookie });
      assert.equal(res.status, 400);
      assert.match(res.text, /verify your email/i);
    });

    test("Undo removes my last swipe and gives the free swipe back", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      const target = seeds[8];
      await api(base, "POST", `/api/request/send/interested/${target._id}`, { cookie });
      assert.equal((await User.findById(me._id)).swipeCount, 1);
      const undo = await api(base, "POST", "/api/request/undo", { cookie });
      assert.equal(undo.status, 200);
      assert.equal((await User.findById(me._id)).swipeCount, 0);
      assert.equal(await ConnectionRequest.countDocuments({ fromUserId: me._id, toUserId: target._id }), 0);
    });
  });

  // ---------- Daily limit ----------
  describe("daily swipe limit", () => {
    test("a free user gets exactly 10 swipes, then even Pass is refused", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      for (let i = 0; i < FREE_SWIPES_PER_DAY; i++) {
        const res = await api(base, "POST", `/api/request/send/interested/${seeds[i]._id}`, { cookie });
        assert.equal(res.status, 200, "swipe " + (i + 1));
      }
      const eleventh = await api(base, "POST", `/api/request/send/interested/${seeds[10]._id}`, { cookie });
      assert.equal(eleventh.status, 400);
      assert.match(eleventh.text, /Daily limit of 10/);
      const pass = await api(base, "POST", `/api/request/send/ignore/${seeds[11]._id}`, { cookie });
      assert.equal(pass.status, 400);
      assert.match(pass.text, /Daily limit/);
    });

    test("a Premium user is not limited", async () => {
      const me = await makeUser({ isPremium: true, premiumUntil: new Date(Date.now() + 86400000) });
      const cookie = (await login(base, me.emailId)).cookie;
      for (let i = 0; i < 12; i++) {
        const res = await api(base, "POST", `/api/request/send/interested/${seeds[i]._id}`, { cookie });
        assert.equal(res.status, 200, "swipe " + (i + 1));
      }
    });

    test("RACE: 25 simultaneous swipes on one free account allow exactly 10", async () => {
      const me = await makeUser();
      const results = await Promise.all(Array.from({ length: 25 }, () => takeFreeSwipe(me._id)));
      assert.equal(results.filter(Boolean).length, FREE_SWIPES_PER_DAY);
      assert.equal((await User.findById(me._id)).swipeCount, FREE_SWIPES_PER_DAY);
    });

    test("RACE over HTTP: 15 simultaneous swipes on 15 people succeed exactly 10 times", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      const res = await Promise.all(
        seeds.slice(10, 25).map((u) => api(base, "POST", `/api/request/send/interested/${u._id}`, { cookie }))
      );
      assert.equal(res.filter((r) => r.status === 200).length, FREE_SWIPES_PER_DAY);
      assert.equal(res.filter((r) => /Daily limit/.test(r.text)).length, 5);
      assert.equal(await ConnectionRequest.countDocuments({ fromUserId: me._id }), FREE_SWIPES_PER_DAY);
    });

    test("giving a swipe back never goes below zero", async () => {
      const me = await makeUser();
      await giveBackSwipe(me._id);
      await giveBackSwipe(me._id);
      assert.ok(((await User.findById(me._id)).swipeCount || 0) >= 0);
    });

    test("a counter from yesterday starts again at 0", async () => {
      const me = await makeUser({ swipeDay: "2000-01-01", swipeCount: 10 });
      assert.equal(await takeFreeSwipe(me._id), true);
      assert.equal((await User.findById(me._id)).swipeCount, 1);
    });
  });

  // ---------- Duplicates and races between two people ----------
  describe("one connection per pair", () => {
    test("RACE: A->B and B->A sent at the same moment create exactly one record", async () => {
      const a = await makeUser();
      const b = await makeUser();
      const attempts = [];
      for (let i = 0; i < 10; i++) {
        attempts.push(ConnectionRequest.create({ fromUserId: a._id, toUserId: b._id, status: "interested" }).then(() => "ok", (e) => e.code));
        attempts.push(ConnectionRequest.create({ fromUserId: b._id, toUserId: a._id, status: "interested" }).then(() => "ok", (e) => e.code));
      }
      const results = await Promise.all(attempts);
      assert.equal(results.filter((r) => r === "ok").length, 1);
      assert.ok(results.filter((r) => r !== "ok").every((code) => code === 11000), "the rest fail with a duplicate-key error");
      assert.equal(await ConnectionRequest.countDocuments({ $or: [{ fromUserId: a._id, toUserId: b._id }, { fromUserId: b._id, toUserId: a._id }] }), 1);
    });

    test("an old Pass does not stop the other person from connecting", async () => {
      const a = await makeUser();
      const b = await makeUser();
      await ConnectionRequest.create({ fromUserId: a._id, toUserId: b._id, status: "ignore" });
      const doc = await ConnectionRequest.create({ fromUserId: b._id, toUserId: a._id, status: "interested" });
      assert.equal(doc.status, "interested");
    });
  });

  // ---------- Accept flow ----------
  describe("connecting two people", () => {
    test("request, accept, then both see each other as connections", async () => {
      const a = await makeUser();
      const b = await makeUser();
      const ca = (await login(base, a.emailId)).cookie;
      const cb = (await login(base, b.emailId)).cookie;

      assert.equal((await api(base, "POST", `/api/request/send/interested/${b._id}`, { cookie: ca })).status, 200);
      const inbox = await api(base, "GET", "/api/user/connections/recived", { cookie: cb });
      assert.equal(inbox.status, 200);
      assert.equal(inbox.json.length, 1);
      const requestId = inbox.json[0]._id;

      // a stranger cannot accept someone else's request
      const stranger = await makeUser();
      const cs = (await login(base, stranger.emailId)).cookie;
      assert.ok((await api(base, "POST", `/api/request/review/accepted/${requestId}`, { cookie: cs })).status >= 400);
      // the sender cannot accept their own request
      assert.ok((await api(base, "POST", `/api/request/review/accepted/${requestId}`, { cookie: ca })).status >= 400);
      assert.equal((await ConnectionRequest.findById(requestId)).status, "interested");

      assert.equal((await api(base, "POST", `/api/request/review/accepted/${requestId}`, { cookie: cb })).status, 200);
      const listA = await api(base, "GET", "/api/user/Allconnections", { cookie: ca });
      const listB = await api(base, "GET", "/api/user/Allconnections", { cookie: cb });
      assert.ok(JSON.stringify(listA.json).includes(String(b._id)));
      assert.ok(JSON.stringify(listB.json).includes(String(a._id)));
    });
  });

  // ---------- Blocking ----------
  describe("blocking", () => {
    test("a blocked person disappears from the feed, cannot be swiped, and returns after unblock", async () => {
      const me = await makeUser();
      const cookie = (await login(base, me.emailId)).cookie;
      const target = seeds[20];

      assert.equal((await api(base, "POST", `/api/block/${target._id}`, { cookie })).status, 200);
      let feed = (await api(base, "GET", "/api/user/feed?limit=50", { cookie })).json.map((u) => String(u._id));
      assert.ok(!feed.includes(String(target._id)));
      const swipe = await api(base, "POST", `/api/request/send/interested/${target._id}`, { cookie });
      assert.equal(swipe.status, 400);
      assert.match(swipe.text, /cannot connect/i);

      assert.equal((await api(base, "DELETE", `/api/block/${target._id}`, { cookie })).status, 200);
      feed = (await api(base, "GET", "/api/user/feed?limit=50", { cookie })).json.map((u) => String(u._id));
      assert.ok(feed.includes(String(target._id)));
      assert.equal(await Block.countDocuments({ blockerId: me._id }), 0);
    });

    test("the blocked person cannot see me either", async () => {
      const a = await makeUser();
      const b = await makeUser();
      const ca = (await login(base, a.emailId)).cookie;
      const cb = (await login(base, b.emailId)).cookie;
      await api(base, "POST", `/api/block/${b._id}`, { cookie: ca });
      const feedB = (await api(base, "GET", "/api/user/feed?limit=50", { cookie: cb })).json.map((u) => String(u._id));
      assert.ok(!feedB.includes(String(a._id)));
    });
  });
});
