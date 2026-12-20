/**
 * FILE: app.js  (Backend entry point)
 * SUMMARY: Starts the MatchStack backend. It loads secrets from .env, sets up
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
const oauthRouter = require("./routes/oauth.routes");
const { handleWebhook } = require("./payment/webhook");   // the signed webhook that switches premium on

require("./utils/cronJob");

const app = express();
const cookieParser = require("cookie-parser");

// Behind a host's proxy (Render, Railway...) the real client IP is in a header; needed for rate limits
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

// Security headers (clickjacking, MIME sniffing, etc.)
app.use(helmet());

// The payment webhook needs the EXACT raw bytes (its signature is calculated over them),
// so it is mounted BEFORE express.json() and uses express.raw().
// No CORS or login here: it is server-to-server, and the signature is the protection.
app.post("/api/payment/webhook", express.raw({ type: "application/json", limit: "10kb" }), handleWebhook);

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
// Folder of uploaded profile photos (see routes/profile.routes.js)
const uploadsDir = require("path").join(__dirname, "../uploads");

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: "ERROR : Too many attempts, please try again in a few minutes",
});
app.use(["/api/login", "/api/signup", "/api/forgot-password", "/api/reset-password" , "/api/verify-email" , "/api/resend-verification" , "/api/auth"], authLimiter);

// Uploads and reports: max 30 per 15 minutes per IP
const actionLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: "ERROR : Too many attempts, please try again in a few minutes",
});
app.use(["/api/profile/photo", "/api/report", "/api/profile/delete", "/api/payment"], actionLimiter);

// Serve the uploaded photos. cross-origin: the frontend may be on another site.
app.use("/api/uploads", express.static(uploadsDir, {
    index: false,
    maxAge: "7d",
    setHeaders: (res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
}));

// Route files (each one handles a group of URLs)
const authRouter = require("./routes/auth.routes");        // signup, login, logout, password reset
const profileRouter = require("./routes/profile.routes");  // view / edit profile
const requestRouter = require("./routes/requests.routes"); // send / review connection requests
const userRouter = require("./routes/user.routes")         // feed, connections, suggestions
const adminRouter = require("./routes/admin.routes")       // admin email settings
const chatRouter = require("./routes/chat.routes");        // chat history
const safetyRouter = require("./routes/safety.routes");    // block and report
const paymentRouter = require("./routes/payment.routes");  // premium: create order, my status
const mockGatewayRouter = require("./payment/mockGateway.routes"); // the FAKE gateway (off in production)
const publicRouter = require("./routes/public.routes");   // home page numbers (no login)

// Every route starts with /api, e.g. /login becomes /api/login
app.use("/api", authRouter);
app.use("/api", profileRouter);
app.use("/api", requestRouter);
app.use("/api", userRouter);
app.use("/api", adminRouter);
app.use("/api", chatRouter);
app.use("/api", safetyRouter);
app.use("/api", oauthRouter);   // GitHub sign-in: after cookieParser and the rate limiters
app.use("/api", paymentRouter);
app.use("/api", mockGatewayRouter);
app.use("/api", publicRouter);

// Unknown /api address -> a short text reply (same "ERROR : ..." style as the routes)
app.use("/api", (req, res) => {
    res.status(404).send("ERROR : Route not found");
});

// Last safety net: anything thrown outside a route's own try/catch lands here.
// It never shows a stack trace to the visitor; the details go to the server log.
app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).send("ERROR : Invalid JSON body");
    }
    if (err.type === "entity.too.large") {
        return res.status(413).send("ERROR : Request body too large");
    }
    console.error("Unhandled error:", err.message);
    res.status(err.status || 500).send("ERROR : Something went wrong");
});

// Wrap Express in an HTTP server so chat (Socket.io) shares the same port
const server = http.createServer(app);
initalizeSocket(server);

// Connect to the database first, then start listening
connectDB()
    .then(() => {
        console.log("Database connection established...");
        // Listen everywhere except Vercel serverless (VERCEL is set there).
        // Hosts like Render give the port in PORT; locally it stays 7777.
        if (!process.env.VERCEL) {
            const port = process.env.PORT || 7777;
            server.listen(port, () => {
                console.log(`Server is successfully listening on port ${port}...`);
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
