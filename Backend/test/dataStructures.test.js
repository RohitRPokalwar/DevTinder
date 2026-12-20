// Tests for the two hand-written data structures: PriorityQueue (binary heap) and LRUCache.
// Run with: npm test   (uses Node's built-in test runner, nothing to install)
const test = require("node:test");
const assert = require("node:assert/strict");
const PriorityQueue = require("../src/utils/PriorityQueue");
const LRUCache = require("../src/utils/LRUCache");

const drain = (pq) => {
  const out = [];
  while (!pq.isEmpty()) out.push(pq.dequeue());
  return out;
};

test("PriorityQueue: default is a max-heap and returns items biggest first", () => {
  const pq = new PriorityQueue();
  [5, 1, 9, 3, 7].forEach((n) => pq.enqueue(n));
  assert.equal(pq.size(), 5);
  assert.equal(pq.peek(), 9);
  assert.deepEqual(drain(pq), [9, 7, 5, 3, 1]);
});

test("PriorityQueue: empty queue gives null for peek and dequeue", () => {
  const pq = new PriorityQueue();
  assert.equal(pq.isEmpty(), true);
  assert.equal(pq.peek(), null);
  assert.equal(pq.dequeue(), null);
});

test("PriorityQueue: fromArray builds a valid heap and does not change the input array", () => {
  const input = [4, 10, 3, 5, 1, 8, 8];
  const pq = PriorityQueue.fromArray(input);
  assert.deepEqual(input, [4, 10, 3, 5, 1, 8, 8]);
  assert.deepEqual(drain(pq), [10, 8, 8, 5, 4, 3, 1]);
});

test("PriorityQueue: handles duplicates and a single item", () => {
  const one = PriorityQueue.fromArray([42]);
  assert.equal(one.dequeue(), 42);
  assert.equal(one.dequeue(), null);
  const dup = PriorityQueue.fromArray([2, 2, 2]);
  assert.deepEqual(drain(dup), [2, 2, 2]);
});

test("PriorityQueue: a custom comparator ranks by score, then newer id (like the feed)", () => {
  // Same rule as the feed: higher score first, on a tie the bigger id string wins
  const better = (a, b) => (a.score !== b.score ? a.score > b.score : a.id > b.id);
  const people = [
    { id: "a1", score: 10 },
    { id: "a3", score: 15 },
    { id: "a2", score: 10 },
    { id: "a0", score: 0 },
  ];
  const order = drain(PriorityQueue.fromArray(people, better)).map((p) => p.id);
  assert.deepEqual(order, ["a3", "a2", "a1", "a0"]);
});

test("PriorityQueue: matches a normal sort on many random numbers", () => {
  const numbers = Array.from({ length: 500 }, (_, i) => (i * 7919) % 1013);
  const sorted = [...numbers].sort((a, b) => b - a);
  assert.deepEqual(drain(PriorityQueue.fromArray(numbers)), sorted);
});

test("LRUCache: get returns null for a missing key", () => {
  const cache = new LRUCache(2);
  assert.equal(cache.get("nope"), null);
});

test("LRUCache: removes the least recently used item when full", () => {
  const cache = new LRUCache(2);
  cache.put("a", 1);
  cache.put("b", 2);
  cache.put("c", 3); // "a" is the oldest, so it goes
  assert.equal(cache.get("a"), null);
  assert.equal(cache.get("b"), 2);
  assert.equal(cache.get("c"), 3);
});

test("LRUCache: reading an item makes it the newest", () => {
  const cache = new LRUCache(2);
  cache.put("a", 1);
  cache.put("b", 2);
  assert.equal(cache.get("a"), 1); // now "b" is the oldest
  cache.put("c", 3);
  assert.equal(cache.get("b"), null);
  assert.equal(cache.get("a"), 1);
});

test("LRUCache: putting an existing key updates the value and does not grow the cache", () => {
  const cache = new LRUCache(2);
  cache.put("a", 1);
  cache.put("a", 99);
  cache.put("b", 2);
  assert.equal(cache.cache.size, 2);
  assert.equal(cache.get("a"), 99);
});

test("LRUCache: delete removes one entry and ignores unknown keys", () => {
  const cache = new LRUCache(3);
  cache.put("a", 1);
  cache.put("b", 2);
  cache.delete("a");
  cache.delete("missing");
  assert.equal(cache.get("a"), null);
  assert.equal(cache.get("b"), 2);
});

test("LRUCache: never holds more than its capacity", () => {
  const cache = new LRUCache(3);
  for (let i = 0; i < 50; i++) cache.put("k" + i, i);
  assert.equal(cache.cache.size, 3);
  assert.equal(cache.get("k49"), 49);
  assert.equal(cache.get("k0"), null);
});
