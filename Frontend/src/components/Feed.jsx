import axios from 'axios'
import { useDispatch, useSelector } from 'react-redux';
import { addFeed, removeFeed, restoreFeed } from '../utils/feedSlice';
import { useEffect, useState } from 'react';
import UserCard from './UserCard';
import { Link } from 'react-router';

function Feed() {
  const feed=useSelector((store)=>store.feed)
  const dispatch=useDispatch();
  const user=useSelector((store)=>store.user)

  // Email-verification banner: result text of "Resend" and a busy flag
  const [resendMsg, setResendMsg] = useState("");
  const [resending, setResending] = useState(false);

  // Filter boxes (what the person typed) and the filters that are active now
  const [form, setForm] = useState({ skills: "", minAge: "", maxAge: "" });
  const [active, setActive] = useState({ skills: "", minAge: "", maxAge: "" });
  const [message, setMessage] = useState("");
  const [limitMsg, setLimitMsg] = useState("");   // text of the "daily limit" popup (empty = closed)

  // Only the filled filters are sent: ?skills=React,Go&minAge=20&maxAge=30
  const getFeed=async(filters = active)=>{
    try{
      const params = {};
      if (filters.skills.trim()) params.skills = filters.skills.trim();
      if (filters.minAge) params.minAge = filters.minAge;
      if (filters.maxAge) params.maxAge = filters.maxAge;
      const res=await axios.get("/api/user/feed" , { params });
      dispatch(addFeed(res.data));
      setMessage("");
    }catch(err){
      setMessage(String(err.response?.data || "Could not load the feed").replace(/^ERROR:\s*/, ""));
    }
  }

  const applyFilters = () => {
    setActive(form);
    getFeed(form);
  };
  const clearFilters = () => {
    const empty = { skills: "", minAge: "", maxAge: "" };
    setForm(empty);
    setActive(empty);
    getFeed(empty);
  };

  // Undo my last swipe (the server allows it for 10 minutes)
  const undoSwipe = async () => {
    try {
      const res = await axios.post("/api/request/undo");
      if (res.data.user) dispatch(restoreFeed(res.data.user));
      setMessage("");
    } catch (err) {
      setMessage(String(err.response?.data || "Nothing to undo").replace(/^ERROR:\s*/, ""));
    }
  };

  const sendRequest = async (status, toUserId) => {
    try {
      await axios.post(`/api/request/send/${status}/${toUserId}`, {}, {
        withCredentials: true,
      });
    } catch (err) {
      // Unverified email: the server refused, so keep the card and say why
      const text = String(err.response?.data || "");
      // Daily limit reached: keep the card and show a popup that offers Premium
      if (text.includes("Daily limit")) {
        setLimitMsg(text.replace(/^ERROR\s*:\s*/, ""));
        return;
      }
      if (text.includes("verify your email")) {
        setMessage(text.replace(/^ERROR\s*:\s*/, ""));
        return;
      }
      console.error(err);
    }
    dispatch(removeFeed());
    // Last card of this batch: fetch the next people (swiped ones are already excluded)
    if (feed && feed.length <= 1) getFeed();
  };

  // Ask the server to email a new verification link (it allows one per minute)
  const resendVerification = async () => {
    setResending(true);
    try {
      const res = await axios.post("/api/resend-verification");
      setResendMsg(res.data.message);
    } catch (err) {
      setResendMsg(String(err.response?.data || "Could not send the email").replace(/^ERROR\s*:\s*/, ""));
    } finally {
      setResending(false);
    }
  };

  // First load: the default feed (no filters)
  useEffect(()=>{
    axios.get("/api/user/feed")
      .then((res) => dispatch(addFeed(res.data)))
      .catch((err) => console.error(err));
  },[dispatch])

  return (
    <div className="flex flex-col items-center gap-4 py-4 min-h-[80vh]">
      {/* Shown only when the server says the email is not verified (=== false, not just falsy) */}
      {user && user.isEmailVerified === false && (
        <div className="alert alert-warning max-w-xl">
          <span>Please verify your email to send requests. Check your inbox.</span>
          <button className="btn btn-sm" onClick={resendVerification} disabled={resending}>
            {resending ? "Sending..." : "Resend email"}
          </button>
          {resendMsg && <span className="text-sm">{resendMsg}</span>}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-end justify-center gap-2">
        <input
          className="input input-bordered input-sm w-48"
          placeholder="Skills: React, Go"
          value={form.skills}
          onChange={(e) => setForm({ ...form, skills: e.target.value })}
        />
        <input
          className="input input-bordered input-sm w-24"
          type="number" min="18" max="100" placeholder="Min age"
          value={form.minAge}
          onChange={(e) => setForm({ ...form, minAge: e.target.value })}
        />
        <input
          className="input input-bordered input-sm w-24"
          type="number" min="18" max="100" placeholder="Max age"
          value={form.maxAge}
          onChange={(e) => setForm({ ...form, maxAge: e.target.value })}
        />
        <button className="btn btn-primary btn-sm" onClick={applyFilters}>Filter</button>
        <button className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear</button>
        <button className="btn btn-outline btn-sm" onClick={undoSwipe}>↩ Undo</button>
      </div>
      {message && (
        <p className="text-red-500 text-sm">
          {message}
          {/* Messages from the server that mention Premium get a link to the pricing page */}
          {message.includes("Premium") && (
            <> <Link to="/premium" className="link link-primary">See Premium</Link></>
          )}
        </p>
      )}

      {/* Popup: shown when the free daily swipe limit is reached */}
      {limitMsg && (
        <div className="modal modal-open" role="dialog" aria-modal="true">
          <div className="modal-box text-center">
            <h3 className="font-bold text-lg">Daily limit reached</h3>
            <p className="py-4">{limitMsg}</p>
            <div className="modal-action justify-center">
              <button className="btn btn-ghost" onClick={() => setLimitMsg("")}>Not now</button>
              <Link to="/premium" className="btn btn-primary">Go Premium</Link>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setLimitMsg("")}></div>
        </div>
      )}

      {feed && feed.length > 0 ? (
        <div className="flex flex-col items-center gap-3">
          <UserCard user={feed[0]} sendRequest={sendRequest} />
        </div>
      ) : (
        <h1 className="text-3xl font-bold">No New Users Found</h1>
      )}
    </div>
  );
}

export default Feed;