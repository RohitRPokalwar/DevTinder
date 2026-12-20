import Loader from "./Loader";
import axios from 'axios'
import { useEffect, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { addConnections } from '../utils/connectionSlice';
import { Link } from 'react-router-dom';
import ReportUser from './ReportUser';

const Connections = () => {
    const dispatch = useDispatch();
    const connections = useSelector((store) => store.connections);
    const unreadByUser = useSelector((store) => store.chatStatus.unread.byUser);
    const onlineIds = useSelector((store) => store.chatStatus.online);
    const [suggestions, setSuggestions] = useState([]);
    const [blocked, setBlocked] = useState([]);
    const [notice, setNotice] = useState("");
    const [loaded, setLoaded] = useState(false);                  // connections asked for on this visit
    const [suggestionsLoaded, setSuggestionsLoaded] = useState(false);
    const [busy, setBusy] = useState("");                         // which button waits for the server


    const fetchConnections = async () => {
        try {
            const res = await axios.get("/api/user/Allconnections", {
                withCredentials: true,
            })
            dispatch(addConnections(res.data));
        } catch {
            dispatch(addConnections([]));
        }
    }

    const fetchSuggestions = async () => {
        try {
            const res = await axios.get("/api/user/mutual-connections", {
                withCredentials: true,
            });
            setSuggestions(res.data);
        } catch (err) {
            console.error("Error fetching mutual connection suggestions:", err);
        }
    };

    const sendConnectRequest = async (toUserId) => {
        setBusy(toUserId + "connect");
        try { await sendConnectRequestNow(toUserId); } finally { setBusy(""); }
    };

    const sendConnectRequestNow = async (toUserId) => {
        try {
            await axios.post(`/api/request/send/interested/${toUserId}`, {}, {
                withCredentials: true,
            });
            // Remove the user from suggested list
            setSuggestions((prev) => prev.filter((user) => user._id !== toUserId));
        } catch (err) {
            console.error("Error sending connection request:", err);
        }
    };

    const fetchBlocked = async () => {
        try {
            const res = await axios.get("/api/blocks");
            setBlocked(res.data);
        } catch (err) {
            console.error("Error fetching blocked users:", err);
        }
    };

    // End a connection. The two people will not see each other in the feed again.
    const unmatch = async (userId) => {
        setBusy(userId + "unmatch");
        try { await unmatchNow(userId); } finally { setBusy(""); }
    };

    const unmatchNow = async (userId) => {
        if (!window.confirm("Unmatch? You will not be able to chat or connect again.")) return;
        try {
            await axios.post(`/api/request/unmatch/${userId}`);
            setNotice("Connection ended.");
            fetchConnections();
        } catch (err) {
            setNotice(String(err.response?.data || "Could not unmatch").replace(/^ERROR:\s*/, ""));
        }
    };

    const blockUser = async (userId) => {
        setBusy(userId + "block");
        try { await blockUserNow(userId); } finally { setBusy(""); }
    };

    const blockUserNow = async (userId) => {
        if (!window.confirm("Block this person? You will not see each other any more.")) return;
        try {
            await axios.post(`/api/block/${userId}`);
            setNotice("User blocked.");
            fetchConnections();
            fetchSuggestions();
            fetchBlocked();
        } catch (err) {
            setNotice(String(err.response?.data || "Could not block").replace(/^ERROR:\s*/, ""));
        }
    };

    const unblockUser = async (userId) => {
        setBusy(userId + "unblock");
        try { await unblockUserNow(userId); } finally { setBusy(""); }
    };

    const unblockUserNow = async (userId) => {
        try {
            await axios.delete(`/api/block/${userId}`);
            setNotice("User unblocked.");
            fetchConnections();   // the person is back in my connections at once, no refresh needed
            fetchBlocked();
            fetchSuggestions();
        } catch (err) {
            setNotice(String(err.response?.data || "Could not unblock").replace(/^ERROR:\s*/, ""));
        }
    };

    useEffect(() => {
        fetchConnections().finally(() => setLoaded(true));
        fetchSuggestions().finally(() => setSuggestionsLoaded(true));
        fetchBlocked();
    }, [])

    const [query, setQuery] = useState("");   // the search box: matches a name or a skill

    if (!connections || !loaded) return <Loader text="Loading your connections" />;

    const q = query.trim().toLowerCase();
    const shown = q
        ? connections.filter((c) =>
              (c.firstName + " " + (c.lastName || "")).toLowerCase().includes(q) ||
              (c.skills || []).some((s) => String(s).toLowerCase().includes(q)))
        : connections;

    return (
        <div className="flex flex-col items-center my-10 gap-10">
            {/* Connections Section */}
            <div className="flex flex-col items-center gap-6 w-full">
                <h1 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-1 block">(01) Matches</span>Your <em className="text-primary">connections</em></h1>
                {notice && (
                    <div className="alert max-w-md py-2">
                        <span>{notice}</span>
                        <button className="btn btn-ghost btn-xs" onClick={() => setNotice("")}>OK</button>
                    </div>
                )}
                {connections.length > 0 && (
                    <div className="flex w-full max-w-6xl flex-col items-center gap-2 px-4">
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search by name or skill"
                            aria-label="Search your connections"
                            className="input input-bordered w-full max-w-md rounded-full px-5"
                        />
                        <p className="eyebrow">
                            {q ? shown.length + " of " + connections.length : connections.length} {connections.length === 1 ? "connection" : "connections"}
                        </p>
                    </div>
                )}
                {connections.length === 0 ? (
                    <div className="alert alert-info max-w-md shadow-md text-center mt-4">
                        <span>No active connections yet. Start swiping on the feed to find matches!</span>
                    </div>
                ) : (
                    <div className="flex flex-wrap justify-center gap-6 max-w-6xl w-full px-4">
                        {shown.length === 0 && <p className="opacity-70">No one matches "{query}".</p>}
                        {shown.map((connection) => (
                            <div key={connection._id} className="card bg-base-200 w-full max-w-full md:card-side lg:w-[calc(50%-0.75rem)] xl:flex-col xl:w-[calc(33.333%-1rem)] shadow-xl hover:shadow-2xl transition-all duration-300">
                                <figure className="relative md:w-2/5 md:shrink-0 xl:w-full">
                                    <img
                                        src={connection.photoUrl}
                                        alt="Profile"
                                        className="h-60 w-full object-cover md:h-full xl:h-56"
                                    />
                                    {onlineIds.includes(connection._id) && (
                                        <div className="absolute top-2 left-2 badge badge-success gap-1 w-auto! h-auto!">● Online</div>
                                    )}
                                    {connection.isPremium && (
                                        <div className="absolute top-2 right-2 badge badge-warning w-auto! h-auto!">Premium</div>
                                    )}
                                </figure>
                                <div className="card-body">
                                    <h2 className="card-title text-2xl">
                                        {connection.firstName} {connection.lastName}
                                    </h2>
                                    {connection.gender && (
                                        <p className="text-xs opacity-60">
                                            {connection.gender.charAt(0).toUpperCase() + connection.gender.slice(1)}
                                        </p>
                                    )}
                                    <p className="text-base-content/75 text-sm">{connection.about}</p>
                                    <div className="mt-2">
                                        <h3 className="font-bold text-sm opacity-80">Skills</h3>
                                        <div className="flex flex-wrap gap-1.5 mt-1.5">
                                            {connection.skills && connection.skills.map((skill, index) => (
                                                <div key={index} className="badge badge-outline badge-sm">{skill}</div>
                                            ))}
                                        </div>
                                    </div>
                                    <div className="mt-4 flex gap-2">
                                        <Link to={`/chat/${connection._id}`} className="btn btn-primary btn-sm flex-1">
                                            Chat
                                            {unreadByUser[connection._id] > 0 && (
                                                <span className="badge badge-sm">{unreadByUser[connection._id]}</span>
                                            )}
                                        </Link>
                                        <Link to={`/user/${connection._id}`} className="btn btn-outline btn-sm flex-1">View profile</Link>
                                    </div>
                                    <div className="mt-1 flex flex-wrap items-center justify-center gap-1 text-base-content/70">
                                        <button className="btn btn-ghost btn-xs" disabled={busy.startsWith(connection._id)} onClick={() => unmatch(connection._id)}>{busy === connection._id + "unmatch" ? <span className="loading loading-spinner loading-xs"></span> : "Unmatch"}</button>
                                        <button className="btn btn-ghost btn-xs text-error" disabled={busy.startsWith(connection._id)} onClick={() => blockUser(connection._id)}>{busy === connection._id + "block" ? <span className="loading loading-spinner loading-xs"></span> : "Block"}</button>
                                        <ReportUser userId={connection._id} />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* People I blocked (only I can unblock) */}
            {blocked.length > 0 && (
                <div className="flex flex-col items-center gap-3 w-full border-t border-base-300 pt-8">
                    <h2 className="text-xl font-bold opacity-80">Blocked people</h2>
                    {blocked.map((person) => (
                        <div key={person._id} className="flex items-center gap-3 bg-base-200 rounded-lg px-4 py-2 w-full max-w-md">
                            <div className="avatar">
                                <div className="w-9 rounded-full"><img alt="Profile" src={person.photoUrl} /></div>
                            </div>
                            <span className="flex-1">{person.firstName} {person.lastName}</span>
                            <button className="btn btn-outline btn-sm" disabled={busy.startsWith(person._id)} onClick={() => unblockUser(person._id)}>{busy === person._id + "unblock" ? <span className="loading loading-spinner loading-sm"></span> : "Unblock"}</button>
                        </div>
                    ))}
                </div>
            )}

            {/* Suggested Connections (Mutual Connections) Section */}
            {!suggestionsLoaded && <Loader text="Finding people you may know" fill={false} />}
            {suggestions.length > 0 && (
                <div className="flex flex-col items-center gap-6 w-full border-t border-base-300 pt-10 mt-6">
                    <div className="text-center">
                        <h2 className="font-serif text-3xl sm:text-4xl"><span className="eyebrow mb-1 block">(02) Discover</span>People you <em className="text-primary">may know</em></h2>
                        <p className="text-base-content/60 text-sm mt-1">Suggested based on your mutual connections</p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-6 max-w-6xl w-full px-4">
                        {suggestions.map((user) => (
                            <div key={user._id} className="card bg-base-200 w-full max-w-full md:card-side lg:w-[calc(50%-0.75rem)] xl:flex-col xl:w-[calc(33.333%-1rem)] shadow-xl hover:shadow-2xl transition-all duration-300">
                                <figure className="relative md:w-2/5 md:shrink-0 xl:w-full">
                                    <img
                                        src={user.photoUrl}
                                        alt="Profile"
                                        className="h-60 w-full object-cover md:h-full xl:h-56"
                                    />
                                    {user.isPremium && (
                                        <div className="absolute top-2 right-2 badge badge-warning w-auto! h-auto!">Premium</div>
                                    )}
                                </figure>
                                <div className="card-body flex flex-col justify-between">
                                    <div>
                                        <h2 className="card-title text-2xl">
                                            {user.firstName} {user.lastName}
                                        </h2>
                                        <p className="text-base-content/75 text-sm min-h-[40px]">{user.about}</p>

                                        {user.mutualConnections && user.mutualConnections.length > 0 && (
                                            <div className="mt-2 p-2.5 bg-base-300/40 rounded-lg border border-base-300/60">
                                                <p className="text-xs font-semibold text-base-content/70">
                                                    👥 Mutual connections:
                                                </p>
                                                <p className="text-xs text-secondary font-medium mt-0.5">
                                                    {user.mutualConnections.join(", ")}
                                                </p>
                                            </div>
                                        )}

                                        <div className="mt-3">
                                            <h3 className="font-bold text-sm opacity-80">Skills</h3>
                                            <div className="flex flex-wrap gap-1.5 mt-1.5">
                                                {user.skills && user.skills.map((skill, index) => (
                                                    <div key={index} className="badge badge-outline badge-sm">{skill}</div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="card-actions justify-end mt-4">
                                        <Link to={`/user/${user._id}`}>
                                            <button className="btn btn-outline btn-sm">View Profile</button>
                                        </Link>
                                        <button
                                            className="btn btn-secondary btn-sm"
                                            disabled={busy.startsWith(user._id)}
                                            onClick={() => sendConnectRequest(user._id)}
                                        >
                                            {busy === user._id + "connect" ? <span className="loading loading-spinner loading-sm"></span> : "Connect"}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

export default Connections;