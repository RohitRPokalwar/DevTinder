import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { createSocketConnection } from "../utils/socketClient";

// Adds new messages to the list without duplicates, oldest first
const mergeMessages = (current, incoming) => {
    const byId = new Map(current.map((m) => [m._id, m]));
    incoming.forEach((m) => byId.set(m._id, m));
    return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
};

// Chat with ONE connection.
// Old messages come from GET /api/chat/:id, new ones arrive live through the socket.
const ChatRoom = ({ targetUserId }) => {
    const user = useSelector((store) => store.user);
    const userId = user?._id;

    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState("");
    const [target, setTarget] = useState(null);
    const [errorMessage, setErrorMessage] = useState("");
    const socketRef = useRef(null);
    const bottomRef = useRef(null);

    // 1. Load the other person's name (cached public profile) and the old messages
    useEffect(() => {
        axios
            .get(`/api/profile/view/${targetUserId}`, { withCredentials: true })
            .then((res) => setTarget(res.data))
            .catch(() => {});

        axios
            .get(`/api/chat/${targetUserId}`, { withCredentials: true })
            .then((res) => setMessages((prev) => mergeMessages(prev, res.data)))
            .catch((err) =>
                setErrorMessage(String(err.response?.data || "Could not load the chat"))
            );
    }, [targetUserId]);

    // 2. One socket connection for this chat
    useEffect(() => {
        if (!userId) return;

        const socket = createSocketConnection();
        socketRef.current = socket;

        // Join the room on every (re)connect
        socket.on("connect", () => socket.emit("joinRoom", { targetUserId }));
        socket.on("receiveMessage", (msg) =>
            setMessages((prev) => mergeMessages(prev, [msg]))
        );
        socket.on("chatError", (text) => setErrorMessage(String(text)));
        socket.on("connect_error", (err) => setErrorMessage(err.message));

        return () => {
            socket.disconnect();
            socketRef.current = null;
        };
    }, [userId, targetUserId]);

    // 3. Keep the newest message in view
    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages]);

    const sendMessage = () => {
        const text = newMessage.trim();
        if (!text || !socketRef.current) return;
        setErrorMessage("");
        socketRef.current.emit("sendMessage", { targetUserId, text });
        setNewMessage("");
    };

    return (
        <div className="w-full max-w-2xl mx-auto border border-gray-600 my-5 h-[70vh] flex flex-col">
            <div className="p-4 border-b border-gray-600 flex items-center gap-3">
                {target && (
                    <div className="avatar">
                        <div className="w-10 rounded-full">
                            <img alt="Profile" src={target.photoUrl} />
                        </div>
                    </div>
                )}
                <h1 className="flex-1 font-bold">
                    {target ? `${target.firstName} ${target.lastName || ""}` : "Chat"}
                </h1>
                <Link to="/connections" className="btn btn-ghost btn-sm">
                    Connections
                </Link>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
                {messages.length === 0 && !errorMessage && (
                    <p className="text-center opacity-60">No messages yet. Say hello!</p>
                )}
                {messages.map((msg) => {
                    const mine = msg.senderId === userId;
                    return (
                        <div key={msg._id} className={`chat ${mine ? "chat-end" : "chat-start"}`}>
                            <div className={`chat-bubble ${mine ? "chat-bubble-primary" : ""}`}>
                                {msg.text}
                            </div>
                            <div className="chat-footer opacity-50 text-xs">
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })}
                            </div>
                        </div>
                    );
                })}
                <div ref={bottomRef} />
            </div>

            {errorMessage && <p className="px-5 text-red-500 text-sm">{errorMessage}</p>}

            <div className="p-5 border-t border-gray-600 flex items-center gap-2">
                <input
                    value={newMessage}
                    maxLength={1000}
                    placeholder="Type a message"
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") sendMessage();
                    }}
                    className="input input-bordered flex-1"
                />
                <button onClick={sendMessage} className="btn btn-secondary">
                    Send
                </button>
            </div>
        </div>
    );
};

// The key makes React start a fresh chat when you open a different person
const Chat = () => {
    const { targetUserId } = useParams();
    return <ChatRoom key={targetUserId} targetUserId={targetUserId} />;
};

export default Chat;
