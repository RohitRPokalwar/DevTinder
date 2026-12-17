/**
 * FILE: middlewares/auth.middleware.js
 * SUMMARY: userAuth is a guard that runs before protected routes.
 * It reads the login token from the cookie, verifies it, loads the user
 * from the database and puts it on req.user. If anything is wrong with the
 * login it replies 401 so the frontend sends the user to /login.
 */
const jwt = require("jsonwebtoken");
const User = require("../models/user.model");

const userAuth = async (req, res, next) => {
  // 1. Is there a login cookie?
  const { token } = req.cookies;
  if (!token) {
    return res.status(401).send("Please login again");
  }

  // 2. Is the token real, unedited and not expired?
  let decodedObj;
  try {
    decodedObj = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).send("Please login again");
  }

  // 3. Does this user still exist?
  try {
    const user = await User.findById(decodedObj._id);
    if (!user) {
      return res.status(401).send("Please login again");
    }

    // Later routes can use req.user to know who is calling
    req.user = user;
    next();
  } catch (err) {
    // Real server problem (for example the database is down)
    console.error("userAuth error:", err.message);
    res.status(500).send("Something went wrong");
  }
};

module.exports = {
  userAuth,
};