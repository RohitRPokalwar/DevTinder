// Tests for the Redux slices (the app's data store). Run with: npm test  (Node's built-in runner)
import test from "node:test";
import assert from "node:assert/strict";
import feedReducer, { addFeed, removeFeed, restoreFeed } from "./feedSlice.js";
import requestReducer, { addRequests, removeRequests } from "./requestSlice.js";
import userReducer, { addUser, removeUser } from "./userSlice.js";
import connectionReducer, { addConnections, removeConnection } from "./connectionSlice.js";

const people = [{ _id: "a" }, { _id: "b" }, { _id: "c" }];

test("feed: starts as null (that is what shows the loader)", () => {
  assert.equal(feedReducer(undefined, { type: "init" }), null);
});

test("feed: addFeed stores the list", () => {
  assert.deepEqual(feedReducer(null, addFeed(people)), people);
});

test("feed: removeFeed drops the top card only", () => {
  assert.deepEqual(feedReducer(people, removeFeed()), [{ _id: "b" }, { _id: "c" }]);
  assert.deepEqual(feedReducer([{ _id: "z" }], removeFeed()), []);
});

test("feed: restoreFeed puts a person back on top (Undo, or a refused swipe)", () => {
  assert.deepEqual(feedReducer([{ _id: "b" }], restoreFeed({ _id: "a" })), [{ _id: "a" }, { _id: "b" }]);
  assert.deepEqual(feedReducer(null, restoreFeed({ _id: "a" })), [{ _id: "a" }]);
});

test("feed: a swipe then a refused swipe returns to the same list", () => {
  const after = feedReducer(feedReducer(people, removeFeed()), restoreFeed(people[0]));
  assert.deepEqual(after, people);
});

test("requests: add, then remove one by id", () => {
  const list = [{ _id: "r1" }, { _id: "r2" }];
  const state = requestReducer(null, addRequests(list));
  assert.deepEqual(requestReducer(state, removeRequests("r1")), [{ _id: "r2" }]);
  assert.deepEqual(requestReducer(null, removeRequests("r1")), []);
});

test("user: login stores the user and logout clears it", () => {
  const state = userReducer(null, addUser({ firstName: "Priya" }));
  assert.equal(state.firstName, "Priya");
  assert.equal(userReducer(state, removeUser()), null);
});

test("connections: add stores the list and remove clears it", () => {
  const state = connectionReducer(null, addConnections([{ _id: "c1" }]));
  assert.equal(state.length, 1);
  assert.equal(connectionReducer(state, removeConnection()), null);
});
