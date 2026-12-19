/**
 * FILE: createSuperUser.js   (run from the Backend folder, TEST DATABASES ONLY)
 * SUMMARY: Creates a test admin (super@matchstack.com) and connects it to every user,
 * so you can try chat, requests and the admin panel quickly.
 * Safety: the password comes from SUPER_USER_PASSWORD (never written in code), it refuses
 * to run when NODE_ENV=production, and it needs the --yes flag after showing the database.
 *   PowerShell:  $env:SUPER_USER_PASSWORD="<strong password>"; node createSuperUser.js --yes
 */
require("dotenv").config({ path: "./src/config/.env" });
const validator = require("validator");
const connectDB = require("./src/config/database");
const mongoose = require("mongoose");
const User = require("./src/models/user.model");
const ConnectionRequest = require("./src/models/connectionRequest.model");
const bcrypt = require("bcrypt");

const createSuperUserAndConnect = async () => {
  try {
    if (process.env.NODE_ENV === "production") {
      console.error("Refusing to run: NODE_ENV is production.");
      process.exit(1);
    }

    const password = process.env.SUPER_USER_PASSWORD;
    if (!password || !validator.isStrongPassword(password)) {
      console.error("Set SUPER_USER_PASSWORD to a strong password (8+ characters, upper, lower, number, symbol).");
      process.exit(1);
    }

    await connectDB();
    console.log(`Database connected: "${mongoose.connection.name}"`);

    if (!process.argv.includes("--yes")) {
      console.log("This will create an admin and connect it to EVERY user in that database.");
      console.log("Run again with --yes if that is the database you want.");
      process.exit(0);
    }

    const email = "super@matchstack.com";
    let superUser = await User.findOne({ emailId: email });

    if (!superUser) {
      console.log("Creating Super User...");
      const passwordHash = await bcrypt.hash(password, 10);
      superUser = new User({
        firstName: "Super",
        lastName: "Admin",
        emailId: email,
        password: passwordHash,
        age: 30,
        gender: "male",
        skills: ["System Design", "Leadership", "Architecture", "JavaScript", "React"],
        about: "I am the super user connected to everyone for testing purposes.",
        isPremium: true,
        isAdmin: true,
      });
      await superUser.save();
      console.log(`Created Super User with ID: ${superUser._id}`);
    } else {
      console.log(`Super User already exists with ID: ${superUser._id} (password not changed)`);
    }

    // Only the ids are needed
    const allOtherUsers = await User.find({ _id: { $ne: superUser._id } }).select("_id");
    console.log(`Found ${allOtherUsers.length} other users.`);

    // Remove the super user's old records so they can be created again without duplicates
    await ConnectionRequest.deleteMany({
      $or: [{ fromUserId: superUser._id }, { toUserId: superUser._id }],
    });
    console.log("Cleared old connections for super user.");

    const connectionRequests = allOtherUsers.map((user) => ({
      fromUserId: user._id,
      toUserId: superUser._id,
      status: "accepted",
    }));

    if (connectionRequests.length > 0) {
      await ConnectionRequest.insertMany(connectionRequests, { ordered: false });
    }

    console.log(`Connected ${email} to ${connectionRequests.length} users with 'accepted' status.`);
    process.exit(0);
  } catch (err) {
    console.error("Error creating super user connections:", err);
    process.exit(1);
  }
};

createSuperUserAndConnect();
