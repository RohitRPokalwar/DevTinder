/**
 * FILE: middlewares/adminAuth.middleware.js
 * SUMMARY: Runs userAuth first (login check), then one more check:
 * the user must have isAdmin = true, otherwise 403 "Access denied".
 * Used only on /admin routes.
 */
const { userAuth } = require("./auth.middleware");

const adminAuth = (req, res, next) => {
  // userAuth runs first. The function below runs only when the login is valid.
  userAuth(req, res, () => {
    if (!req.user.isAdmin) {
      return res.status(403).send("Access denied. Admin only.");
    }
    next();
  });
};

module.exports = { adminAuth };
