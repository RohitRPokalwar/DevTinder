import Loader from "./Loader";
import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import ReportUser from "./ReportUser";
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
    const isOnline = useSelector((store) => store.chatStatus.online.includes(targetUserId));

    const [messages, setMessages] = useState([]);
    const [chatLoaded, setChatLoaded] = useState(false);
    const [newMessage, setNewMessage] = useState("");
    const [target, setTarget] = useState(null);
    const [errorMessage, setErrorMessage] = useState("");
    const [peerTyping, setPeerTyping] = useState(false);
    const navigate = useNavigate();
    const socketRef = useRef(null);
    const bottomRef = useRef(null);
    const iAmTypingRef = useRef(false);      // have I told the other person I am typing?
    const stopTypingTimer = useRef(null);    // fires when I stop typing
    const peerTypingTimer = useRef(null);    // hides "typing..." if the stop signal is lost

    // 1. Load the other person's name (cached public profile) and the old messages
    useEffect(() => {
        axios
            .get(`/api/profile/view/${targetUserId}`, { withCredentials: true })
            .then((res) => setTarget(res.data))
            .catch(() => {});

        axios
            .get(`/api/chat/${targetUserId}`, { withCredentials: true })
            .then((res) => { setMessages((prev) => mergeMessages(prev, res.data)); setChatLoaded(true); })
            .catch((err) => {
                // The server said no (not connected, unmatched or blocked): leave this page
                if (err.response) {
                    navigate("/connections", { replace: true });
                    return;
                }
                setErrorMessage(String(err.response?.data || "Could not load the chat"));
                setChatLoaded(true);
            });
    }, [targetUserId, navigate]);

    // 2. One socket connection for this chat
    useEffect(() => {
        if (!userId) return;

        const socket = createSocketConnection();
        socketRef.current = socket;

        // Join the room on every (re)connect
        socket.on("connect", () => socket.emit("joinRoom", { targetUserId }));
        socket.on("receiveMessage", (msg) => {
            setMessages((prev) => mergeMessages(prev, [msg]));
            // A message from the other person while this chat is open: it is read right away
            if (msg.senderId !== userId) {
                setPeerTyping(false);
                socket.emit("markRead", { targetUserId });
            }
        });
        socket.on("typing", (t) => {
            if (t.userId !== targetUserId) return;
            setPeerTyping(Boolean(t.isTyping));
            clearTimeout(peerTypingTimer.current);
            if (t.isTyping) peerTypingTimer.current = setTimeout(() => setPeerTyping(false), 4000);
        });
        // The other person opened the chat: my messages are now "Seen"
        socket.on("messagesRead", ({ by }) => {
            if (by !== targetUserId) return;
            const now = new Date().toISOString();
            setMessages((prev) => prev.map((m) => (m.senderId === userId && !m.readAt ? { ...m, readAt: now } : m)));
        });
        socket.on("chatError", (text) => setErrorMessage(String(text)));
        socket.on("connect_error", (err) => setErrorMessage(err.message));

        return () => {
            clearTimeout(stopTypingTimer.current);
            clearTimeout(peerTypingTimer.current);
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
        stopTyping();
    };

    // Tell the other person "I am typing" once, and "I stopped" after 1.5 seconds of quiet
    const stopTyping = () => {
        clearTimeout(stopTypingTimer.current);
        if (iAmTypingRef.current && socketRef.current) {
            socketRef.current.emit("typing", { targetUserId, isTyping: false });
        }
        iAmTypingRef.current = false;
    };
    const handleTyping = (value) => {
        setNewMessage(value);
        if (!socketRef.current) return;
        if (!iAmTypingRef.current) {
            iAmTypingRef.current = true;
            socketRef.current.emit("typing", { targetUserId, isTyping: true });
        }
        clearTimeout(stopTypingTimer.current);
        stopTypingTimer.current = setTimeout(stopTyping, 1500);
    };

    // The last message I sent, to show "Seen" under it
    const lastMineId = [...messages].reverse().find((m) => m.senderId === userId)?._id;

    // Block this person, then leave the chat (the server also closes the connection)
    const blockPerson = async () => {
        if (!window.confirm("Block this person? You will not see each other any more.")) return;
        try {
            await axios.post(`/api/block/${targetUserId}`);
            navigate("/connections");
        } catch (err) {
            setErrorMessage(String(err.response?.data || "Could not block").replace(/^ERROR\s*:\s*/, ""));
        }
    };

    return (
        <div className="w-full max-w-2xl mx-auto border border-base-content/20 my-3 sm:my-5 h-[calc(100dvh-7rem)] min-h-[22rem] sm:h-[calc(100dvh-8rem)] sm:max-h-[44rem] flex flex-col">
            <div className="p-3 sm:p-4 border-b border-base-content/20 flex flex-wrap items-center gap-x-3 gap-y-2">
                {target && (
                    <div className="avatar">
                        <div className="w-10 rounded-full">
                            <img alt="Profile" src={target.photoUrl} />
                        </div>
                    </div>
                )}
                <div className="flex-1 min-w-0">
                    <h1 className="font-bold truncate">
                        {target ? `${target.firstName} ${target.lastName || ""}` : "Chat"}
                    </h1>
                    <p className="text-xs opacity-70">
                        {peerTyping ? "typing…" : isOnline ? <span className="text-success">● Online</span> : "Offline"}
                    </p>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1 w-full sm:w-auto">
                <Link to={`/user/${targetUserId}`} className="btn btn-ghost btn-sm">
                    Profile
                </Link>
                <ReportUser userId={targetUserId} />
                <button className="btn btn-ghost btn-sm text-error" onClick={blockPerson}>
                    Block
                </button>
                <Link to="/connections" className="btn btn-ghost btn-sm">
                    Connections
                </Link>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
                {!chatLoaded && <Loader text="Loading messages" />}
                {chatLoaded && messages.length === 0 && !errorMessage && (
                    <div className="mx-auto mt-10 max-w-xs text-center">
                        <p className="font-serif text-2xl">No messages yet</p>
                        <p className="mt-2 text-sm opacity-70">Start with what you are building right now. It is an easy way in.</p>
                    </div>
                )}
                {messages.map((msg) => {
                    const mine = msg.senderId === userId;
                    return (
                        <div key={msg._id} className={`chat ${mine ? "chat-end" : "chat-start"}`}>
                            <div className={`chat-bubble max-w-[85%] break-words sm:max-w-[65%] ${mine ? "chat-bubble-primary" : "bg-base-300 text-base-content"}`}>
                                {msg.text}
                            </div>
                            <div className="chat-footer font-mono text-[11px] opacity-50">
                                {new Date(msg.createdAt).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                })}
                                {mine && msg._id === lastMineId && msg.readAt && " · Seen"}
                            </div>
                        </div>
                    );
                })}
                <div ref={bottomRef} />
            </div>

            {errorMessage && <p className="px-5 text-error text-sm">{errorMessage}</p>}

            <div className="p-5 border-t border-base-content/20 flex items-center gap-2">
                <input
                    value={newMessage}
                    maxLength={1000}
                    placeholder="Type a message"
                    onChange={(e) => handleTyping(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") sendMessage();
                    }}
                    className="input input-bordered flex-1 rounded-full px-5"
                />
                <button onClick={sendMessage} className="btn btn-primary">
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
