const express = require("express");
const crypto = require("crypto");
const authRouter = express.Router();

const { validateSignUpData } = require("../utils/validation");
const User = require("../models/user.model");
const bcrypt = require("bcrypt");
const { userAuth } = require("../middlewares/auth.middleware");
const { sendPasswordResetEmail } = require("../utils/emailService");
const validator = require("validator");

// One set of cookie rules for signup, login and logout (same lifetime as the 7-day token).
// httpOnly: page scripts cannot read it. secure: HTTPS only (always in production).
// sameSite: "lax" for one site; set COOKIE_SAMESITE=none if the frontend is on another domain.
const sameSite = process.env.COOKIE_SAMESITE || "lax";
// How slow the password hashing is (higher = safer but slower). Used by signup AND password reset.
const BCRYPT_ROUNDS = 12;
const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || sameSite === "none",
  sameSite,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

authRouter.post("/signup", async (req, res) => {
  try {
    // Validation of data
    validateSignUpData(req);

    const { firstName, lastName, emailId, password } = req.body;

    // Encrypt the password
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    // console.log(passwordHash);

    //   Creating a new instance of the User model
    const user = new User({
      firstName,
      lastName,
      emailId,
      password: passwordHash,
    });

    const savedUser = await user.save();
    const token = await savedUser.getJWT();

    res.cookie("token", token, cookieOptions);

    res.json({ message: "User Added successfully!", data: savedUser });
  } catch (err) {
    // 11000 = the unique index on emailId rejected a duplicate
    if (err.code === 11000) {
      return res.status(400).send("ERROR : An account with this email already exists");
    }
    res.status(400).send("ERROR : " + err.message);
  }
});

authRouter.post("/login", async (req, res) => {
  try {
    const { emailId, password } = req.body;

    // Both must be plain text (an object like {"$ne": null} must never reach the query)
    if (typeof emailId !== "string" || typeof password !== "string") {
      throw new Error("Invalid credentials");
    }

    const user = await User.findOne({ emailId: emailId.trim().toLowerCase() });
    if (!user) {
      throw new Error("Invalid credentials");
    }
    const isPasswordValid = await user.validatePassword(password);

    if (isPasswordValid) {
      const token = await user.getJWT();

      res.cookie("token", token, cookieOptions);
      res.send(user);
    } else {
      throw new Error("Invalid credentials");
    }
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

// No userAuth here: logging out must work even when the session already expired
authRouter.post("/logout", (req, res) => {
  try {
    // The options must match the ones used when the cookie was set
    res.clearCookie("token", cookieOptions);
    res.send("User logged out successfully!");
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

authRouter.post("/forgot-password", async (req, res) => {
  try {
    const { emailId } = req.body;
    if (typeof emailId !== "string") {
      return res.status(400).send("ERROR : Email is required");
    }

    // Same reply whether or not the account exists, so nobody can test which emails are registered
    const reply = { message: "If that email is registered, a reset link has been sent" };

    const user = await User.findOne({ emailId: emailId.trim().toLowerCase() });
    if (!user) {
      return res.json(reply);
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetToken = crypto
      .createHash("sha256")
      .update(resetToken)
      .digest("hex");
    user.passwordResetExpires = Date.now() + 15 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
    const resetUrl = `${frontendUrl}/reset-password/${resetToken}`;

    // A mail failure is logged, not shown (showing it would reveal that the account exists)
    try {
      await sendPasswordResetEmail(user.emailId, user.firstName, resetUrl);
    } catch (mailErr) {
      console.error("Password reset email failed:", mailErr.message);
    }

    res.json(reply);
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

authRouter.post("/reset-password/:token", async (req, res) => {
  try {
    const { token } = req.params;
    const { password } = req.body;

    const hashedToken = crypto
      .createHash("sha256")
      .update(token)
      .digest("hex");

    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: Date.now() },
    });

    if (!user) {
      throw new Error("Token is invalid or has expired");
    }

    if (typeof password !=="string" || !validator.isStrongPassword(password)) {
      throw new Error("Please enter a strong password");
    }

    user.password = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false });

    res.json({ message: "Password reset successful" });
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

module.exports = authRouter;
