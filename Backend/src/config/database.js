/**
 * FILE: database.js
 * SUMMARY: One function that connects to MongoDB using the link stored in
 * .env as DB_CONNECTION_SECRET. app.js and the seed scripts call it.
 */
const mongoose = require("mongoose");

// async: waits until the connection is ready; throws an error if it fails
const connectDB = async () => {
  await mongoose.connect(process.env.DB_CONNECTION_SECRET);
};

module.exports = connectDB;
