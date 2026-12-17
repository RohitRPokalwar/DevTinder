/**
 * FILE: utils/chatSocket.js
 * SUMMARY: Real-time chat with Socket.io.
 *  - Login: the server reads the login cookie (JWT) when a browser connects,
 *    so the browser can never say "I am someone else".
 *  - joinRoom: allowed only if the two users have an accepted connection.
 *  - sendMessage: the text is checked, saved in MongoDB (Message model), then sent
 *    to everyone in the room (both people).
 *  - Events the browser can send: "joinRoom", "sendMessage".
 *  - Events the server sends: "receiveMessage", "chatError".
 */
const socketIO = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const Message = require("../models/message.model");
const { getRoomId, areConnected } = require("./chatHelpers");

const MAX_TEXT_LENGTH = 1000;
const MAX_MESSAGES_PER_10_SECONDS = 20;

// Reads one cookie value from the raw "Cookie" header text
const readCookie = (header = "", name) => {
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
};

const initializeSocket = (server) => {
  // Who may open a chat connection: the local frontend and FRONTEND_URL from .env
  const allowedOrigins = [
    "http://localhost:5173",
    process.env.FRONTEND_URL,
    ...(process.env.CORS_ORIGINS || "").split(","),
  ].map((o) => (o || "").trim().replace(/\/$/, "")).filter(Boolean);

  const io = socketIO(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  // ---- Login check: runs once for every new connection ----
  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, "token");
      if (!token) return next(new Error("Please login again"));

      const { _id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(_id).select("firstName lastName");
      if (!user) return next(new Error("Please login again"));

      socket.data.user = user;          // who this connection really is
      socket.data.rooms = new Set();    // rooms this connection was allowed to join
      socket.data.sentAt = [];          // times of recent messages (spam limit)
      next();
    } catch (err) {
      next(new Error("Please login again"));
    }
  });

  io.on("connection", (socket) => {
    const me = socket.data.user;

    // ---- Join the chat with one connection ----
    socket.on("joinRoom", async (payload) => {
      try {
        const { targetUserId } = payload || {};
        if (!mongoose.isValidObjectId(targetUserId)) {
          return socket.emit("chatError", "Invalid user");
        }
        if (!(await areConnected(me._id, targetUserId))) {
          return socket.emit("chatError", "You can only chat with your connections");
        }

        const roomId = getRoomId(me._id, targetUserId);
        socket.join(roomId);
        socket.data.rooms.add(roomId);
      } catch (err) {
        console.error("joinRoom error:", err.message);
        socket.emit("chatError", "Something went wrong");
      }
    });

    // ---- Send a message ----
    socket.on("sendMessage", async (payload) => {
      try {
        const { targetUserId, text } = payload || {};
        if (!mongoose.isValidObjectId(targetUserId)) {
          return socket.emit("chatError", "Invalid user");
        }

        // Only rooms this connection joined (and was allowed to join)
        const roomId = getRoomId(me._id, targetUserId);
        if (!socket.data.rooms.has(roomId)) {
          return socket.emit("chatError", "Open the chat first");
        }

        // The text must be 1 to 1000 characters
        if (typeof text !== "string" || !text.trim() || text.trim().length > MAX_TEXT_LENGTH) {
          return socket.emit("chatError", `Message must be 1 to ${MAX_TEXT_LENGTH} characters`);
        }

        // Spam limit: at most 20 messages in any 10 seconds
        const now = Date.now();
        socket.data.sentAt = socket.data.sentAt.filter((t) => now - t < 10000);
        if (socket.data.sentAt.length >= MAX_MESSAGES_PER_10_SECONDS) {
          return socket.emit("chatError", "You are sending too fast, please wait");
        }
        socket.data.sentAt.push(now);

        // Save first, then send to both people (the sender sees it too)
        const saved = await Message.create({
          roomId,
          senderId: me._id,
          text: text.trim(),
        });

        io.to(roomId).emit("receiveMessage", {
          _id: saved._id.toString(),
          senderId: me._id.toString(),
          text: saved.text,
          createdAt: saved.createdAt,
        });
      } catch (err) {
        console.error("sendMessage error:", err.message);
        socket.emit("chatError", "Message could not be sent");
      }
    });
  });
};

module.exports = { initializeSocket };
