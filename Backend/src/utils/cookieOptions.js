// One set of cookie rules for signup, login, logout AND GitHub sign-in (same 7-day token).
// httpOnly: page scripts cannot read it. secure: HTTPS only (always in production).
// sameSite: "lax" for one site; set COOKIE_SAMESITE=none if the frontend is on another domain.
const sameSite = process.env.COOKIE_SAMESITE || "lax";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production" || sameSite === "none",
  sameSite,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

module.exports = cookieOptions;
