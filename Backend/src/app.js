/**
 * FILE: app.js  (Backend entry point)
 * SUMMARY: Starts the DevTinder backend. It loads secrets from .env, sets up
 * CORS/JSON/cookies, mounts all route files under /api, starts Socket.io chat
 * and the daily-email cron job, connects to MongoDB, then listens on port 7777.
 * REQUEST FLOW: browser -> CORS -> JSON + cookie parsing -> route -> database -> response
 */

// Load secrets (DB url, SMTP, etc.) into process.env. Must be first.
require("dotenv").config({ path: "./src/config/.env" });
const express = require("express");
const connectDB = require("./config/database");
const cors = require('cors')
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const http = require("http");
const initalizeSocket = require("./utils/chatSocket").initializeSocket;

require("./utils/cronJob");

const app = express();
const cookieParser = require("cookie-parser");

// Behind a host's proxy (Render, Railway...) the real client IP is in a header; needed for rate limits
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

// Security headers (clickjacking, MIME sniffing, etc.)
app.use(helmet());

// Only these exact sites may call the API with cookies:
// local dev + FRONTEND_URL + any extra comma-separated sites in CORS_ORIGINS (.env)
const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL,
    ...(process.env.CORS_ORIGINS || "").split(","),
].map((o) => (o || "").trim().replace(/\/$/, "")).filter(Boolean);
app.use(cors({
    origin: allowedOrigins,
    credentials: true,
}));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

// Slow down password guessing and email spam: max 20 tries per 15 minutes per IP
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: "ERROR : Too many attempts, please try again in a few minutes",
});
app.use(["/api/login", "/api/signup", "/api/forgot-password", "/api/reset-password"], authLimiter);

// Route files (each one handles a group of URLs)
const authRouter = require("./routes/auth.routes");        // signup, login, logout, password reset
const profileRouter = require("./routes/profile.routes");  // view / edit profile
const requestRouter = require("./routes/requests.routes"); // send / review connection requests
const userRouter = require("./routes/user.routes")         // feed, connections, suggestions
const adminRouter = require("./routes/admin.routes")       // admin email settings
const chatRouter = require("./routes/chat.routes");        // chat history

// Every route starts with /api, e.g. /login becomes /api/login
app.use("/api", authRouter);
app.use("/api", profileRouter);
app.use("/api", requestRouter);
app.use("/api", userRouter);
app.use("/api", adminRouter);
app.use("/api", chatRouter);

// Wrap Express in an HTTP server so chat (Socket.io) shares the same port
const server = http.createServer(app);
initalizeSocket(server);

// Connect to the database first, then start listening
connectDB()
    .then(() => {
        console.log("Database connection established...");
        // Only listen if not running in a serverless environment like Vercel
        if (process.env.NODE_ENV !== 'production') {
            server.listen(7777, () => {
                console.log("Server is successfully listening on port 7777...");
            });
        }
    })
    .catch((err) => {
        console.error("Database cannot be connected!!");
        console.error("Error details:", err.message);
        console.error("Full error:", err);
        process.exit(1);
    });

// Export the Express app for Vercel Serverless Functions
module.exports = app;
