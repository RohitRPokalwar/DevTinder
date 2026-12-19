/**
 * FILE: models/user.model.js
 * SUMMARY: Describes one MatchStack user (name, email, password hash, skills,
 * premium/admin flags, password-reset fields) and the rules for saving it.
 * Also adds two helper methods: getJWT() makes a login token and
 * validatePassword() checks a typed password against the saved hash.
 */
const mongoose = require("mongoose");
const validator = require("validator");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
      minLength: 2,
      maxLength: 50,
    },
    lastName: {
      type: String,
    },
    emailId: {
      type: String,
      lowercase: true,
      required: true,
      unique: true,
      trim: true,
      validate(value) {
        if (!validator.isEmail(value)) {
          throw new Error("Invalid email address: " + value);
        }
      },
    },
    //Here why to validate as this is Password
    password: {
      type: String,
      required: true,
    },
    age: {
      type: Number,
      min: 18,
    },
    gender: {
      type: String,
      enum: {
        values: ["male", "female", "other"],
        message: `{VALUE} is not a valid gender type`,
      },
      // validate(value) {
      //   if (!["male", "female", "others"].includes(value)) {
      //     throw new Error("Gender data is not valid");
      //   }
      // },
    },
    isPremium: {
      type: Boolean,
      default: false,
    },
    membershipType: {
      type: String,
    },
    premiumUntil:{
      type:Date,
    },
    swipeDay:{
      type:String,
    },
    swipeCount:{
      type:Number,
      default:0,
    },
    photoUrl: {
      type: String,
      default: "https://geographyandyou.com/images/user-profile.png",
      validate(value) {
        // Either a normal web address, or a photo uploaded to this server (/api/uploads/<id>-<random>.jpg)
        const isUpload = /^\/api\/uploads\/[a-f0-9]{24}-[a-f0-9]{16}\.(jpg|png|webp)$/.test(value);
        if (!isUpload && !validator.isURL(value)) {
          throw new Error("Invalid Photo URL: " + value);
        }
      },
    },
    about: {
      type: String,
      default: "This is a default about of the user!",
    },
    skills: {
      type: [String],
      // Trim, drop empty ones and repeats (React / react count once, first spelling kept)
      set: (list) => {
        if (!Array.isArray(list)) return list;
        const seen = new Set();
        return list
          .map((s) => (typeof s === "string" ? s.trim() : s))
          .filter((s) => {
            if (typeof s !== "string" || s === "") return false;
            const key = s.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
          });
      },
    },
    passwordResetToken: {
      type: String,
    },
    isEmailVerified:    { type: Boolean, default: false },
    githubId: { type: String },
    emailVerifyToken:   { type: String },
    emailVerifyExpires: { type: Date },
    passwordResetExpires: {
      type: Date,
    },
    isAdmin: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

//Hide private fields from responses
userSchema.set("toJSON", {
  transform: (doc, ret) => {
    delete ret.password;
    delete ret.passwordResetToken;
    delete ret.passwordResetExpires;
    delete ret.emailVerifyToken;
    delete ret.emailVerifyExpires;
    // The GitHub id is private: the browser only learns "signed in with GitHub: yes or no"
    ret.usesGithub = Boolean(ret.githubId);
    delete ret.githubId;
    return ret;
  },
});

userSchema.methods.getJWT = async function () {
  const user = this;

  const token = await jwt.sign({ _id: user._id }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

  return token;
};

userSchema.methods.validatePassword = async function (passwordInputByUser) {
  const user = this;
  const passwordHash = user.password;

  const isPasswordValid = await bcrypt.compare(
    passwordInputByUser,
    passwordHash
  );

  return isPasswordValid;
};


userSchema.index({ githubId: 1 }, { unique: true, sparse: true });
// Mongoose stores this model in the collection "usermatchstacks"
module.exports = mongoose.model("UserMatchStack", userSchema);
