// Test helper: an isolated database, the REAL routes and the REAL 30 seed profiles.
//
// SAFETY (read this before changing anything):
//  - Tests only ever use a database called "matchstack_test". The helper refuses to continue
//    if the connection points anywhere else, and it drops that database before and after the run.
//  - The connection string comes from MONGO_TEST_URI (CI uses a MongoDB service container) or,
//    on a developer PC, from DB_CONNECTION_SECRET in src/config/.env. It is read into a variable
//    only: it is NOT put into process.env and it is never printed.
//  - Email is pointed at a closed local port, so no test can ever send a real email.

const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

// ---- 1. Safe environment BEFORE any app file is loaded ----
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-only-secret-never-used-anywhere-else";
process.env.SMTP_HOST = "127.0.0.1";
process.env.SMTP_PORT = "9"; // nothing listens here, so every email fails fast
process.env.SMTP_USER = "test";
process.env.SMTP_PASS = "test";
process.env.EMAIL_FROM = "MatchStack Tests <tests@example.com>";
process.env.FRONTEND_URL = "http://localhost:5173";

const TEST_DB = "matchstack_test";

const findUri = () => {
  if (process.env.MONGO_TEST_URI) return process.env.MONGO_TEST_URI;
  const envFile = path.join(__dirname, "../../src/config/.env");
  if (fs.existsSync(envFile)) {
    return dotenv.parse(fs.readFileSync(envFile)).DB_CONNECTION_SECRET || "";
  }
  return "";
};
const uri = findUri();
const hasDatabase = Boolean(uri);

const mongoose = require("mongoose");
const express = require("express");
const cookieParser = require("cookie-parser");
const bcrypt = require("bcrypt");

const User = require("../../src/models/user.model");
const ConnectionRequest = require("../../src/models/connectionRequest.model");
const Block = require("../../src/models/block.model");

// ---- 2. Database ----
const connect = async () => {
  await mongoose.connect(uri, { dbName: TEST_DB, serverSelectionTimeoutMS: 20000 });
  if (mongoose.connection.name !== TEST_DB) {
    throw new Error("Refusing to run: the connection is not the test database");
  }
  await mongoose.connection.dropDatabase();
  // Build the unique indexes (they are what stops duplicate requests)
  await Promise.all([User.init(), ConnectionRequest.init(), Block.init()]);
};

const cleanUpAndDisconnect = async () => {
  if (mongoose.connection.readyState === 1 && mongoose.connection.name === TEST_DB) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
};

// ---- 3. The REAL 30 profiles from seedUsers.js (read as text, the seed script is not run) ----
const loadSeedProfiles = () => {
  const text = fs.readFileSync(path.join(__dirname, "../../seedUsers.js"), "utf8");
  const start = text.indexOf("const PROFILES = [");
  const end = text.indexOf("\n];", start);
  if (start < 0 || end < 0) throw new Error("Could not find PROFILES in seedUsers.js");
  const arrayText = text.slice(text.indexOf("[", start), end + 3);
  return new Function("return " + arrayText.replace(/;\s*$/, ""))();
};

const PASSWORD = "Test@12345";
let passwordHash;
const getHash = async () => (passwordHash ||= await bcrypt.hash(PASSWORD, 4));

// Same rule as seedUsers.js: every 6th profile is Premium
const seedProfiles = async () => {
  const hash = await getHash();
  const rows = loadSeedProfiles().map(([firstName, lastName, age, gender, skills, about], i) => ({
    firstName,
    lastName,
    emailId: `${firstName}.${lastName}@example.com`.toLowerCase(),
    password: hash,
    age,
    gender,
    skills,
    about,
    isEmailVerified: true,
    isPremium: i % 6 === 0,
  }));
  return User.insertMany(rows);
};

let counter = 0;
const makeUser = async (over = {}) => {
  counter += 1;
  return User.create({
    firstName: "Tester",
    lastName: "Number" + counter,
    emailId: `tester${counter}.${Date.now()}@example.com`,
    password: await getHash(),
    age: 25,
    gender: "other",
    skills: ["React", "Node.js", "MongoDB"],
    isEmailVerified: true,
    ...over,
  });
};

// ---- 4. The real routes on a throw-away server ----
const startServer = async () => {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  const routes = ["auth", "profile", "requests", "user", "safety"];
  for (const name of routes) app.use("/api", require(`../../src/routes/${name}.routes`));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return { server, base: `http://127.0.0.1:${server.address().port}` };
};

// Small HTTP helper: api(base, "POST", "/api/login", { body, cookie })
const api = async (base, method, url, { body, cookie } = {}) => {
  const res = await fetch(base + url, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* the route sent plain text */ }
  const setCookie = res.headers.get("set-cookie") || "";
  return { status: res.status, text, json, token: (setCookie.match(/token=([^;]+)/) || [])[1] };
};

const login = async (base, emailId, password = PASSWORD) => {
  const res = await api(base, "POST", "/api/login", { body: { emailId, password } });
  return { ...res, cookie: res.token ? `token=${res.token}` : "" };
};

module.exports = {
  hasDatabase, connect, cleanUpAndDisconnect, seedProfiles, loadSeedProfiles, makeUser,
  startServer, api, login, PASSWORD, User, ConnectionRequest, Block, mongoose,
};
