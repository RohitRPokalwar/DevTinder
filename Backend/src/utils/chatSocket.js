/**
 * FILE: utils/chatSocket.js
 * SUMMARY: Real-time chat with Socket.io.
 *  - Login: the server reads the login cookie (JWT) when a browser connects,
 *    so the browser can never say "I am someone else".
 *  - joinRoom: allowed only if the two users have an accepted connection.
 *  - sendMessage: the text is checked, saved in MongoDB (Message model), then sent
 *    to everyone in the room (both people).
 *  - markRead: the other person's messages in an open chat become "read".
 *  - typing: "X is typing" is passed to the other person (nothing is saved).
 *  - Presence: every user is online while at least one browser tab is connected;
 *    only their connections are told when that changes.
 *  - Every connection also joins a private room "user:<id>" for personal notices.
 *  - Events the browser can send: "joinRoom", "sendMessage", "markRead", "typing".
 *  - Events the server sends: "receiveMessage", "chatError", "typing",
 *    "messagesRead", "unreadChanged", "presence".
 */
const socketIO = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const Message = require("../models/message.model");
const { getRoomId, areConnected, getConnectedIds } = require("./chatHelpers");

const MAX_TEXT_LENGTH = 1000;
const MAX_MESSAGES_PER_10_SECONDS = 20;

// userId -> Set of socket ids (one user can have several tabs open). Lives in this one process.
const online = new Map();
// Of the given ids, the ones that are online now
const filterOnline = (ids) => ids.filter((id) => online.has(String(id)));

// The socket server, saved here so other files can send presence notices (see syncPresence)
let ioRef = null;

// Logout: close every open chat connection that belongs to this login (all tabs of the
// browser). They go offline for everyone, and can no longer send messages.
const disconnectByToken = (token) => {
  if (!ioRef || !token) return;
  ioRef.sockets.sockets.forEach((s) => {
    if (s.data.token === token) s.disconnect(true);
  });
};

// Two people just became connected (request accepted) or visible to each other again
// (unblocked). Nobody "came online", so no normal presence notice is sent. Tell EACH of them
// whether the OTHER one is online right now, so both sides show the same status at once.
const syncPresence = async (a, b) => {
  try {
    if (!ioRef || !(await areConnected(a, b))) return;
    ioRef.to(`user:${a}`).emit("presence", { userId: String(b), online: online.has(String(b)) });
    ioRef.to(`user:${b}`).emit("presence", { userId: String(a), online: online.has(String(a)) });
  } catch (err) {
    console.error("syncPresence error:", err.message);
  }
};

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

  ioRef = io;

  // ---- Login check: runs once for every new connection ----
  io.use(async (socket, next) => {
    try {
      const token = readCookie(socket.handshake.headers.cookie, "token");
      if (!token) return next(new Error("Please login again"));

      const { _id } = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(_id).select("firstName lastName");
      if (!user) return next(new Error("Please login again"));

      socket.data.user = user;          // who this connection really is
      socket.data.token = token;        // which login it belongs to (used to close it on logout)
      socket.data.rooms = new Set();    // rooms this connection was allowed to join
      socket.data.sentAt = [];          // times of recent messages (spam limit)
      next();
    } catch (err) {
      next(new Error("Please login again"));
    }
  });

  // Tell ONLY my connections that I came online / went offline
  const announcePresence = async (userId, isOnline) => {
    try {
      const ids = await getConnectedIds(userId);
      ids.forEach((id) =>
        io.to(`user:${id}`).emit("presence", { userId: String(userId), online: isOnline })
      );
    } catch (err) {
      console.error("presence error:", err.message);
    }
  };

  io.on("connection", (socket) => {
    const me = socket.data.user;
    const myId = String(me._id);

    // Personal room for notices that are only for me (unread badge, presence)
    socket.join(`user:${myId}`);

    // Presence: the first open tab = online, the last closed tab = offline
    const mySockets = online.get(myId) || new Set();
    const cameOnline = mySockets.size === 0;
    mySockets.add(socket.id);
    online.set(myId, mySockets);
    if (cameOnline) announcePresence(myId, true);

    socket.on("disconnect", () => {
      const open = online.get(myId);
      if (!open) return;
      open.delete(socket.id);
      if (open.size === 0) {
        online.delete(myId);
        announcePresence(myId, false);
      }
    });

    // The other person's messages in this chat become "read"; both sides are told
    const markRead = async (roomId, otherId) => {
      const result = await Message.updateMany(
        { roomId, senderId: otherId, readAt: null },
        { $set: { readAt: new Date() } }
      );
      if (result.modifiedCount > 0) {
        io.to(`user:${myId}`).emit("unreadChanged");
        io.to(roomId).emit("messagesRead", { by: myId });
      }
    };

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

        // Opening the chat means I have read what is waiting
        await markRead(roomId, targetUserId);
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

        // Still connected? (an unmatch or a block ends the chat even for an open window)
        if (!(await areConnected(me._id, targetUserId))) {
          socket.data.rooms.delete(roomId);
          return socket.emit("chatError", "You can only chat with your connections");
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
          readAt: null,
        });

        // The other person's unread badge should update (even if the chat page is closed)
        io.to(`user:${targetUserId}`).emit("unreadChanged");
      } catch (err) {
        console.error("sendMessage error:", err.message);
        socket.emit("chatError", "Message could not be sent");
      }
    });

    // ---- I read the new message while the chat is open ----
    socket.on("markRead", async (payload) => {
      try {
        const { targetUserId } = payload || {};
        if (!mongoose.isValidObjectId(targetUserId)) return;
        const roomId = getRoomId(me._id, targetUserId);
        if (!socket.data.rooms.has(roomId)) return;
        await markRead(roomId, targetUserId);
      } catch (err) {
        console.error("markRead error:", err.message);
      }
    });

    // ---- "typing..." (passed on, never saved) ----
    socket.on("typing", (payload) => {
      const { targetUserId, isTyping } = payload || {};
      if (!mongoose.isValidObjectId(targetUserId)) return;
      const roomId = getRoomId(me._id, targetUserId);
      if (!socket.data.rooms.has(roomId)) return;

      // At most 30 typing events in any 10 seconds per connection
      const now = Date.now();
      socket.data.typedAt = (socket.data.typedAt || []).filter((t) => now - t < 10000);
      if (socket.data.typedAt.length >= 30) return;
      socket.data.typedAt.push(now);

      // socket.to = everyone in the room EXCEPT me
      socket.to(roomId).emit("typing", { userId: myId, isTyping: Boolean(isTyping) });
    });
  });
};

module.exports = { initializeSocket, filterOnline, syncPresence, disconnectByToken };
