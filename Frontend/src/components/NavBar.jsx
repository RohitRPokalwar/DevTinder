import axios from 'axios';
import React, { useEffect } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Link, useNavigate } from 'react-router';
import { removeUser } from '../utils/userSlice';
import { createSocketConnection } from '../utils/socketClient';
import { setUnread, setOnline, setPresence, resetChatStatus } from '../utils/chatStatusSlice';

const Navbar = () => {
  const user = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const unreadTotal = useSelector((store) => store.chatStatus.unread.total);

  // One socket for the whole app while logged in: it keeps the unread badge and the
  // online dots up to date, even when the chat page is closed.
  useEffect(() => {
    if (!user?._id) return;
    const socket = createSocketConnection();
    const refreshUnread = () =>
      axios.get("/api/chat/unread").then((res) => dispatch(setUnread(res.data))).catch(() => {});
    const refreshOnline = () =>
      axios.get("/api/chat/online").then((res) => dispatch(setOnline(res.data))).catch(() => {});

    socket.on("connect", () => {
      refreshUnread();
      refreshOnline();
    });
    socket.on("unreadChanged", refreshUnread);
    socket.on("presence", (p) => dispatch(setPresence(p)));

    // Safety net: if a notice was missed, both sides still agree within 30 seconds,
    // and at once when you come back to this tab
    const timer = setInterval(refreshOnline, 30000);
    const onFocus = () => { if (document.visibilityState === "visible") refreshOnline(); };
    document.addEventListener("visibilitychange", onFocus);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
      socket.disconnect();
      dispatch(resetChatStatus());
    };
  }, [user?._id, dispatch]);

  const handleLogOut = async () => {
    try {
      await axios.post("/api/logout",
        {}, {
        withCredentials: true,
      });
      dispatch(removeUser());
      return navigate("/login");
    } catch (err) {

    }
  }
  return (
    <div className="navbar bg-base-200 shadow-sm">
      <div className="flex-1">
        <Link to="/" className="btn btn-ghost text-xl">MatchStack</Link>
      </div>
      <div className="flex gap-2 items-center">
        {/* Always-visible way back to the feed */}
        {user && <Link to="/" className="btn btn-ghost btn-sm">Feed</Link>}
        {user && <div className="dropdown dropdown-end flex ">
          <p className="hidden sm:block self-center">Welcome , {user.firstName}</p>
          <div tabIndex={0} role="button" className={`btn btn-ghost btn-circle avatar ${unreadTotal > 0 ? "indicator" : ""}`}>
            {unreadTotal > 0 && (
              <span className="indicator-item badge badge-secondary badge-sm">{unreadTotal > 99 ? "99+" : unreadTotal}</span>
            )}
            <div className="w-10 rounded-full">
              <img
                alt="User Photo"
                src={user.photoUrl} />
            </div>
          </div>
          <ul
            tabIndex="-1"
            className="menu menu-sm dropdown-content bg-base-100 rounded-box z-1 mt-3 w-52 p-2 shadow">
            <li><Link to="/">Feed</Link></li>
            <li>
              <Link to="/profile" className="justify-between">
                Profile
                <span className="badge">New</span>
              </Link>
            </li>
            <li>
              <Link to="/connections" className="justify-between">
                Connections
                {unreadTotal > 0 && <span className="badge badge-secondary badge-sm">{unreadTotal} new</span>}
              </Link>
            </li>
            <li>
              <Link to="/requests" className="justify-between">
                Requests
              </Link>
            </li>
            <li>
              <Link to="/premium" className="justify-between">
                Premium
                {user?.isPremium && <span className="badge badge-success badge-sm">Active</span>}
              </Link>
            </li>
            <li><Link to="/settings">Settings</Link></li>
            {user?.isAdmin && (
              <li>
                <Link to="/admin" className="justify-between">
                  Admin Panel
                </Link>
              </li>
            )}
            <li>
              <button onClick={handleLogOut}>Logout</button>
            </li>
          </ul>
        </div>
        }
      </div>
    </div>
  )
}

export default Navbar;