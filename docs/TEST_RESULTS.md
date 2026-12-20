# MatchStack — Test Results

Run date: 2026-12-20 · Node v22.14.0 · Windows 11 · MongoDB Atlas (isolated test database)

## Summary

| Suite | Tests | Passed | Failed | Time |
|---|---:|---:|---:|---:|
| Backend (unit + real-database integration) | 57 | 57 | 0 | 11.9 s |
| Frontend (Redux store) | 8 | 8 | 0 | 0.1 s |
| **Total** | **65** | **65** | **0** | |

How to run: `cd Backend && npm test` · `cd Frontend && npm test` · `cd Backend && npm run bench`

## What the integration tests use (real data, not mocks)

- The **real Express routes and middleware** (login, feed, swipes, requests, blocks), served on a throw-away local server.
- A **real MongoDB** database named `matchstack_test`. It is dropped before and after every run; the code refuses to run against any other database name.
- The **real 30 developer profiles** from `Backend/seedUsers.js` (names, ages, skills, Premium flag), plus extra test accounts.
- Email is pointed at a closed local port, so no test can send a real email.
- The expected feed order is **calculated again independently inside the test** and compared with what the API returns.

## Concurrency proofs (the interesting results)

| Scenario | Result |
|---|---|
| 25 simultaneous swipes on one free account | exactly **10** allowed (daily limit), 15 refused |
| 15 simultaneous swipe requests over HTTP | exactly **10** saved, 5 answered "Daily limit of 10 swipes reached" |
| A→B and B→A sent at the same moment (20 attempts) | exactly **1** record created, the other 19 fail with a duplicate-key error |
| Guard check (mutation test) | making the limit 99 instead of 10 on purpose made 2 tests fail; breaking the heap's order made 3 fail |

## Benchmarks (`npm run bench`, results in `Backend/bench/results.json`)

**Feed ranking: heap (top 10) vs sorting everyone** — the heap returned the same top 10 in every run.

| People | Heap | Full sort | Heap is faster by |
|---:|---:|---:|---:|
| 1,000 | 0.34 ms | 0.37 ms | 1.11x |
| 10,000 | 0.14 ms | 1.31 ms | 9.22x |
| 100,000 | 1.66 ms | 16.51 ms | 9.93x |
| 1,000,000 | 30.67 ms | 209.05 ms | 6.82x |

**LRU cache** (capacity 100, 80% of reads go to 20 popular keys): 9,899,304 operations per second, 80.4% hit rate over 2,000,000 operations.

**`GET /api/user/feed` latency** (40 requests each; laptop to MongoDB Atlas over the internet, so it includes network time):

| Data | p50 | p95 |
|---|---:|---:|
| 30 real profiles | 46.2 ms | 54.75 ms |
| 30 real + 2,000 synthetic profiles | 179.5 ms | 206.23 ms |

The 2,000 extra profiles are **synthetic** (the real 30 repeated with new emails) and are labelled that way on purpose.
The feed loads every candidate from the database and ranks them in memory, so its time grows with the number of users
(about 46 ms for 31 users and about 180 ms for 2,031). Pagination or a candidate limit would be the next improvement.

## Backend — every test

**Unit tests**

- PASS — PriorityQueue: default is a max-heap and returns items biggest first (1 ms)
- PASS — PriorityQueue: empty queue gives null for peek and dequeue (0 ms)
- PASS — PriorityQueue: fromArray builds a valid heap and does not change the input array (0 ms)
- PASS — PriorityQueue: handles duplicates and a single item (0 ms)
- PASS — PriorityQueue: a custom comparator ranks by score, then newer id (like the feed) (0 ms)
- PASS — PriorityQueue: matches a normal sort on many random numbers (4 ms)
- PASS — LRUCache: get returns null for a missing key (0 ms)
- PASS — LRUCache: removes the least recently used item when full (0 ms)
- PASS — LRUCache: reading an item makes it the newest (1 ms)
- PASS — LRUCache: putting an existing key updates the value and does not grow the cache (1 ms)
- PASS — LRUCache: delete removes one entry and ignores unknown keys (0 ms)
- PASS — LRUCache: never holds more than its capacity (0 ms)

**MatchStack API with a real database**

- PASS — the 30 real profiles are loaded (17 ms)

**MatchStack API with a real database > login and auth**

- PASS — correct password gives a login cookie (58 ms)
- PASS — wrong password and unknown email give the same message (no user enumeration) (29 ms)
- PASS — an injection object instead of text is refused (3 ms)
- PASS — protected routes need a real login (7 ms)

**MatchStack API with a real database > feed ranking**

- PASS — the feed matches an independent ranking of every other profile (97 ms)
- PASS — people with more shared skills always come before people with fewer (60 ms)
- PASS — never shows myself and never leaks private fields (65 ms)
- PASS — pages do not overlap and follow the same order (150 ms)
- PASS — age filter keeps only people inside the range; a reversed range is refused (64 ms)
- PASS — skills filter is Premium only (403 for free, works for Premium, any letter case) (117 ms)
- PASS — regex characters in the skills filter are treated as plain text (84 ms)

**MatchStack API with a real database > swiping**

- PASS — interested and ignore both remove the person from my feed (328 ms)
- PASS — a second swipe on the same person is refused and creates no second record (218 ms)
- PASS — bad input is refused: yourself, a fake id, an unknown status (68 ms)
- PASS — a user with an unverified email cannot swipe (37 ms)
- PASS — Undo removes my last swipe and gives the free swipe back (231 ms)

**MatchStack API with a real database > daily swipe limit**

- PASS — a free user gets exactly 10 swipes, then even Pass is refused (1033 ms)
- PASS — a Premium user is not limited (890 ms)
- PASS — RACE: 25 simultaneous swipes on one free account allow exactly 10 (161 ms)
- PASS — RACE over HTTP: 15 simultaneous swipes on 15 people succeed exactly 10 times (1593 ms)
- PASS — giving a swipe back never goes below zero (62 ms)
- PASS — a counter from yesterday starts again at 0 (61 ms)

**MatchStack API with a real database > one connection per pair**

- PASS — RACE: A->B and B->A sent at the same moment create exactly one record (426 ms)
- PASS — an old Pass does not stop the other person from connecting (81 ms)

**MatchStack API with a real database > connecting two people**

- PASS — request, accept, then both see each other as connections (646 ms)

**MatchStack API with a real database > blocking**

- PASS — a blocked person disappears from the feed, cannot be swiped, and returns after unblock (350 ms)
- PASS — the blocked person cannot see me either (198 ms)

**Unit tests**

- PASS — signup: a correct form passes (2 ms)
- PASS — signup: rejects a weak password (1 ms)
- PASS — signup: rejects a bad email (0 ms)
- PASS — signup: rejects empty names (0 ms)
- PASS — signup: rejects non-text values (stops operator injection like {$gt:''}) (0 ms)
- PASS — edit profile: only the allowed fields can be changed (0 ms)
- PASS — edit profile: size limits (0 ms)
- PASS — free swipes per day is 10 (0 ms)
- PASS — isPremiumNow: needs the flag AND a future end date (0 ms)
- PASS — swipesLeftToday: counts down today and resets on a new day (1 ms)
- PASS — getRoomId: the same room for both people, in any order (0 ms)
- PASS — cookie: httpOnly, 7 days and a sameSite value (0 ms)
- PASS — ConnectionRequest: pairKey is the same for A->B and B->A (8 ms)
- PASS — ConnectionRequest: an ignore record has no pairKey (so it never blocks a later request) (1 ms)
- PASS — ConnectionRequest: unknown statuses are rejected (1 ms)
- PASS — ConnectionRequest: sending a request to yourself is refused on save (2 ms)
- PASS — ConnectionRequest: the indexes that stop duplicate requests exist (0 ms)

## Frontend — every test

**Unit tests**

- PASS — feed: starts as null (that is what shows the loader) (2 ms)
- PASS — feed: addFeed stores the list (0 ms)
- PASS — feed: removeFeed drops the top card only (1 ms)
- PASS — feed: restoreFeed puts a person back on top (Undo, or a refused swipe) (0 ms)
- PASS — feed: a swipe then a refused swipe returns to the same list (0 ms)
- PASS — requests: add, then remove one by id (0 ms)
- PASS — user: login stores the user and logout clears it (0 ms)
- PASS — connections: add stores the list and remove clears it (0 ms)

## Not covered yet (honest list)

- Real-time chat (Socket.io) is not tested automatically.
- The payment webhook has no automated test yet.
- The browser UI has no end-to-end test (Playwright or Cypress would be the next step).
- Test coverage percentage is not measured.
