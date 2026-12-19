const express = require("express")
const crypto = require("crypto")
const bcrypt = require("bcrypt")
const validator = require("validator")
const User = require("../models/user.model")
const cookieOptions = require("../utils/cookieOptions")

const oauthRouter = express.Router();

const FRONTEND = process.env.FRONTEND_URL || "http://localhost:5173";
const CALLBACK = process.env.GITHUB_CALLBACK_URL;

const isConfigured = () =>
    Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && CALLBACK)

const fail = (res) => res.redirect(`${FRONTEND}/login?error=github`);

const ghFetch = (url, options = {}) => fetch(url, {...options, signal: AbortSignal.timeout(8000) });

//1.Start
oauthRouter.get("/auth/github", (req, res) => {
    if (!isConfigured()) return fail(res);

    const state = crypto.randomBytes(16).toString("hex");
    // "lax" is right even for a cross-site setup: GitHub comes back by a top-level GET navigation
    res.cookie("oauth_state", state, {
        httpOnly: true, sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 10 * 60 * 1000,
    })
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID);
    url.searchParams.set("redirect_uri", CALLBACK);
    url.searchParams.set("scope", "read:user user:email");
    url.searchParams.set("state", state);
    res.redirect(url.toString());
})

// 2. GitHub sends the user back here with ?code=...&state=...
oauthRouter.get("/auth/github/callback", async (req, res) => {
  try {
    if (!isConfigured()) return fail(res);
    const { code, state } = req.query;
    // typeof checks: a query value can be an array or object
    if (typeof code !== "string" || typeof state !== "string") return fail(res);
    // Rule 2: state must equal the cookie
    if (!req.cookies.oauth_state || state !== req.cookies.oauth_state) return fail(res);
    res.clearCookie("oauth_state");

    // Swap the one-time code for an access token (the secret stays here)
    const tokenRes = await ghFetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: CALLBACK,
      }),
    });
    const { access_token } = await tokenRes.json();
    if (!access_token) return fail(res);

    const headers = { Authorization: `Bearer ${access_token}`, "User-Agent": "matchstack" };
    const gh = await (await ghFetch("https://api.github.com/user", { headers })).json();
    const emails = await (await ghFetch("https://api.github.com/user/emails", { headers })).json();

    // Rule 3: only a primary AND verified email counts
    const primary = Array.isArray(emails) && emails.find((e) => e.primary && e.verified);
    if (!gh.id || !primary) return fail(res);
    const email = primary.email.toLowerCase();

    // Find: by githubId first, then by that verified email
    let user = await User.findOne({ githubId: String(gh.id) });
    if (!user) user = await User.findOne({ emailId: email });

    if (user) {
      if (!user.githubId) user.githubId = String(gh.id);
      user.isEmailVerified = true;   // GitHub already proved this email (primary + verified)
      await user.save({ validateBeforeSave: false });
    } else {
      // Rule 4: nobody knows this password
      const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
      user = new User({
        firstName: (gh.name || gh.login).split(" ")[0],
        emailId: email,
        password: randomHash,
        githubId: String(gh.id),
        isEmailVerified: true,
        ...(validator.isURL(gh.avatar_url || "") ? { photoUrl: gh.avatar_url } : {}),
      });
      await user.save();
    }

    // Same login cookie as /login
    const token = await user.getJWT();
    res.cookie("token", token, cookieOptions);
    res.redirect(FRONTEND);
  } catch (err) {
    console.error("GitHub sign-in failed:", err.message);
    fail(res);
  }
});

module.exports = oauthRouter;