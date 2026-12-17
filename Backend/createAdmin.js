/**
 * FILE: createAdmin.js   (run: node createAdmin.js   from the Backend folder)
 * SUMMARY: Interactive terminal script. Creates a new admin or turns an existing
 * user into an admin. It shows which database it is connected to and needs "YES".
 */
require("dotenv").config({ path: "./src/config/.env" });
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const validator = require("validator");
const User = require("./src/models/user.model");

const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const ask = (question) =>
  new Promise((resolve) => rl.question(question, resolve));

async function createAdmin() {
  try {
    await mongoose.connect(process.env.DB_CONNECTION_SECRET);
    console.log(`Connected to database: "${mongoose.connection.name}"\n`);
    const sure = await ask("This changes that database. Type YES to continue: ");
    if (sure.trim() !== "YES") {
      console.log("Cancelled. Nothing was changed.");
      process.exit(0);
    }

    const firstName = (await ask("Enter Admin First Name: ")).trim();
    const lastName = (await ask("Enter Admin Last Name: ")).trim();
    const emailId = (await ask("Enter Admin Email: ")).trim().toLowerCase();
    const password = await ask("Enter Admin Password: ");

    if (!firstName || !emailId || !password) {
      console.log("\nFirst Name, Email and Password are required!");
      process.exit(1);
    }
    if (!validator.isEmail(emailId)) {
      console.log("\nEmail is not valid!");
      process.exit(1);
    }

    const existingUser = await User.findOne({ emailId });

    if (existingUser) {
      existingUser.isAdmin = true;
      await existingUser.save({ validateBeforeSave: false });
      console.log(`\n${existingUser.firstName} is now an Admin!`);
    } else {
      if (!validator.isStrongPassword(password)) {
        console.log("\nPassword must have 8+ characters with upper, lower, number and symbol.");
        process.exit(1);
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const admin = new User({
        firstName,
        lastName,
        emailId,
        password: passwordHash,
        isAdmin: true,
      });
      await admin.save();
      console.log(`\nAdmin "${firstName}" created successfully!`);
    }

    console.log(`Email: ${emailId}`);
    process.exit(0);
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
}

createAdmin();
