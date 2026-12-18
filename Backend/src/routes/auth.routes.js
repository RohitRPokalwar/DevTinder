const express = require("express");
const crypto = require("crypto");
const authRouter = express.Router();

const { validateSignUpData } = require("../utils/validation");
const User = require("../models/user.model");
const bcrypt = require("bcrypt");
const { userAuth } = require("../middlewares/auth.middleware");
const { sendPasswordResetEmail, sendVerificationEmail } = require("../utils/emailService");
const validator = require("validator");

// One set of cookie rules for signup, login and logout (same lifetime as the 7-day token).
// httpOnly: page scripts cannot read it. secure: HTTPS only (always in production).
// sameSite: "lax" for one site; set COOKIE_SAMESITE=none if the frontend is on another domain.
const sameSite = process.env.COOKIE_SAMESITE || "lax";
// How slow the password hashing is (higher = safer but slower). Used by signup AND password reset.
const BCRYPT_ROUNDS = 12;
//Verification links will be work for 15min
// A verification link works for 15Min; "resend" is allowed once per minute
const VERIFY_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || sameSite === "none",
  sameSite,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

const setVerifyToken=(user)=>{
  const rawToken=crypto.randomBytes(32).toString("hex");
  user.emailVerifyToken=crypto.createHash("sha256").update(rawToken).digest("hex");
  user.emailVerifyExpires=Date.now()+VERIFY_TTL_MS;
  return rawToken;
}


const sendVerifyLink=(user , rawToken)=>{
  const frontendUrl=process.env.FRONTEND_URL || "http://localhost:5173";
  const verifyUrl=`${frontendUrl}/verify-email/${rawToken}`;
  if (process.env.NODE_ENV !== "production") console.log("Verify link:", verifyUrl);
  return sendVerificationEmail(user.emailId , user.firstName, verifyUrl);
}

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

    const rawToken=setVerifyToken(user);
    const savedUser = await user.save();
    const token = await savedUser.getJWT();

    try{
      await sendVerifyLink(savedUser , rawToken);
    }catch(mailErr){
      console.error("Verification email failed:" , mailErr.message);
    }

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

authRouter.post("/verify-email/:token" , async(req , res)=>{
  try{
    const hashedToken=crypto.createHash("sha256").update(req.params.token).digest("hex");
    const user= await User.findOne({
      emailVerifyToken:hashedToken,
      emailVerifyExpires:{$gt:Date.now()},
    })
    if(!user){
      throw new Error("This link is invalid or expired");
    }

    user.isEmailVerified=true;
    user.emailVerifyToken=undefined;
    user.emailVerifyExpires=undefined;
    await user.save({validateBeforeSave:false});

    res.json({message:"Email Verified. You can now send requests"})
  }catch(err){
    res.status(400).send("ERROR : "+ err.message);
  }
});

authRouter.post("/resend-verification", userAuth, async (req, res) => {
  try {
    const user = req.user;                  // userAuth already loaded the full user
    if (user.isEmailVerified) {
      return res.status(400).send("ERROR : Your email is already verified");
    }

    // Cool-down: the old token was made when expires = now + 15, so
    if (user.emailVerifyExpires && user.emailVerifyExpires.getTime() - Date.now() > VERIFY_TTL_MS - RESEND_COOLDOWN_MS) {
      return res.status(429).send("ERROR : Please wait a minute before asking again");
    }

    const rawToken = setVerifyToken(user);  // a new token replaces the old one
    await user.save({ validateBeforeSave: false });

    try {
      await sendVerifyLink(user, rawToken);
    } catch (mailErr) {
      console.error("Verification email failed:", mailErr.message);
      return res.status(500).send("ERROR : Could not send the email. Try again later");
    }

    res.json({ message: "Verification email sent" });
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

module.exports = authRouter;
