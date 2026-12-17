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
const http = require("http");
const initalizeSocket = require("./utils/chatSocket").initializeSocket;

require("./utils/cronJob");

const app = express();
const cookieParser = require("cookie-parser");

// Allow the frontend (local + vercel) to call us, and to send cookies
//For now it is all vercel links
app.use(cors({
    origin: ["http://localhost:5173", /\.vercel\.app$/],
    credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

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
