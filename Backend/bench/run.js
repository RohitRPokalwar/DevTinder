// Benchmarks for the parts of MatchStack that can be measured honestly.
//   npm run bench           -> prints a table and writes bench/results.json
// Part 1 and 2 need nothing (pure code). Part 3 uses the isolated database "matchstack_test"
// (same safety rules as the tests) and is skipped when no MongoDB is configured.
const fs = require("fs");
const path = require("path");
const { performance } = require("perf_hooks");
const PriorityQueue = require("../src/utils/PriorityQueue");
const LRUCache = require("../src/utils/LRUCache");

const results = { date: new Date().toISOString(), node: process.version, platform: process.platform };
const ms = (n) => Math.round(n * 100) / 100;

// ---------- 1. Ranking the feed: heap (what the app does) vs sorting everyone ----------
// The feed needs only the top "skip + limit" people. The app builds a heap in O(n) and takes
// 10 items out. The alternative is sorting the whole list, O(n log n).
const rankingBench = () => {
  const out = [];
  for (const n of [1000, 10000, 100000, 1000000]) {
    const people = Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(8, "0"), score: (i * 7919) % 61 }));
    const better = (a, b) => a.score > b.score || (a.score === b.score && a.id > b.id);
    const runs = n >= 1000000 ? 3 : 10;

    const timeHeap = () => {
      const t = performance.now();
      const pq = PriorityQueue.fromArray(people, better);
      const top = [];
      while (!pq.isEmpty() && top.length < 10) top.push(pq.dequeue());
      return { time: performance.now() - t, top };
    };
    const timeSort = () => {
      const t = performance.now();
      const top = [...people].sort((a, b) => (better(a, b) ? -1 : 1)).slice(0, 10);
      return { time: performance.now() - t, top };
    };
    timeHeap(); timeSort(); // warm up
    let heap = 0, sort = 0, same = true;
    for (let i = 0; i < runs; i++) {
      const h = timeHeap();
      const s = timeSort();
      heap += h.time;
      sort += s.time;
      same = same && h.top.every((x, k) => x.id === s.top[k].id);
    }
    out.push({ people: n, heapMs: ms(heap / runs), sortMs: ms(sort / runs), speedup: ms(sort / heap), sameTop10: same });
  }
  return out;
};

// ---------- 2. LRU cache throughput ----------
const lruBench = () => {
  const cache = new LRUCache(100);
  const ops = 2000000;
  for (let i = 0; i < 100; i++) cache.put("k" + i, i);
  const t = performance.now();
  let hits = 0;
  for (let i = 0; i < ops; i++) {
    // Like real profile views: 80% of views go to 20 popular profiles, 20% to any of 1,000 profiles
    const popular = ((i * 2654435761) >>> 0) % 100 < 80;
    const key = "k" + (popular ? i % 20 : ((i * 7919) >>> 0) % 1000);
    if (cache.get(key) !== null) hits++;
    else cache.put(key, i);
  }
  const sec = (performance.now() - t) / 1000;
  return { operations: ops, opsPerSecond: Math.round(ops / sec), hitRatePercent: ms((hits / ops) * 100), capacity: 100 };
};

// ---------- 3. The real /api/user/feed endpoint on a real database ----------
const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];

const feedBench = async () => {
  const env = require("../test/helpers/testEnv");
  if (!env.hasDatabase) return { skipped: "no MongoDB configured" };
  await env.connect();
  const { server, base } = await env.startServer();
  try {
    const me = await env.makeUser({ skills: ["React", "Node.js", "MongoDB"] });
    const cookie = (await env.login(base, me.emailId)).cookie;
    await env.seedProfiles();

    const measure = async (label, users) => {
      const times = [];
      for (let i = 0; i < 40; i++) {
        const t = performance.now();
        const res = await env.api(base, "GET", "/api/user/feed?limit=10", { cookie });
        if (res.status !== 200) throw new Error("feed returned " + res.status);
        times.push(performance.now() - t);
      }
      times.sort((a, b) => a - b);
      return { label, users, requests: times.length, p50Ms: ms(percentile(times, 50)), p95Ms: ms(percentile(times, 95)), maxMs: ms(times[times.length - 1]) };
    };

    const rows = [];
    rows.push(await measure("30 real profiles", 31));

    // 2,000 more people, made by repeating the real profiles with new emails (synthetic, labelled as such)
    const real = env.loadSeedProfiles();
    const hash = await require("bcrypt").hash("Test@12345", 4);
    const extra = Array.from({ length: 2000 }, (_, i) => {
      const [firstName, lastName, age, gender, skills, about] = real[i % real.length];
      return { firstName, lastName, emailId: `bench${i}.${firstName}@example.com`.toLowerCase(), password: hash, age, gender, skills, about, isEmailVerified: true, isPremium: i % 6 === 0 };
    });
    await env.User.insertMany(extra);
    rows.push(await measure("30 real + 2,000 synthetic profiles", 2031));
    return { rows, note: "Client and database are on different networks (laptop to MongoDB Atlas), so these numbers include internet round-trips." };
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await env.cleanUpAndDisconnect();
  }
};

(async () => {
  results.ranking = rankingBench();
  results.lru = lruBench();
  results.feedEndpoint = await feedBench();
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify(results, null, 2));

  console.log("\nFeed ranking: heap top-10 vs full sort (milliseconds, lower is better)");
  console.table(results.ranking);
  console.log("LRU cache:", results.lru);
  console.log("\n/api/user/feed latency:");
  if (results.feedEndpoint.rows) console.table(results.feedEndpoint.rows);
  else console.log(results.feedEndpoint);
  process.exit(0);
})().catch((err) => {
  console.error("Benchmark failed:", err.message);
  process.exit(1);
});
