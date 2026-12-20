import Loader from "./Loader";
import axios from 'axios'
import { useDispatch, useSelector } from 'react-redux';
import { addFeed, removeFeed, restoreFeed } from '../utils/feedSlice';
import { useEffect, useRef, useState } from 'react';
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
  const [showFilters, setShowFilters] = useState(false);   // filter panel is closed by default (saves room on phones)
  const [limitMsg, setLimitMsg] = useState("");   // text of the "daily limit" popup (empty = closed)
  const [premiumMsg, setPremiumMsg] = useState("");   // text of the "Premium feature" popup (empty = closed)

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
      const text = String(err.response?.data || "");
      // Free users cannot use the skills filter: show the Premium popup and drop that filter again
      if (err.response?.status === 403 && text.includes("Premium")) {
        setPremiumMsg("Filtering by skills is a Premium feature. Go Premium to find developers by the exact skills you need.");
        setForm((f) => ({ ...f, skills: "" }));
        setActive((a) => ({ ...a, skills: "" }));
        return;
      }
      setMessage(String(err.response?.data || "Could not load the feed").replace(/^ERROR:\s*/, ""));
    }
  }

  const applyFilters = () => {
    setActive(form);
    setShowFilters(false);   // the panel closes by itself once the filter is applied
    getFeed(form);
  };
  const clearFilters = () => {
    const empty = { skills: "", minAge: "", maxAge: "" };
    setForm(empty);
    setActive(empty);
    setShowFilters(false);
    getFeed(empty);
  };

  // Undo is only offered right after a swipe (the server allows it for 10 minutes)
  const [canUndo, setCanUndo] = useState(false);
  const undoTimer = useRef(null);
  const offerUndo = () => {
    setCanUndo(true);
    clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setCanUndo(false), 10 * 60 * 1000);
  };
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  const undoSwipe = async () => {
    try {
      const res = await axios.post("/api/request/undo");
      if (res.data.user) dispatch(restoreFeed(res.data.user));
      setMessage("");
      setCanUndo(false);
    } catch (err) {
      setMessage(String(err.response?.data || "Nothing to undo").replace(/^ERROR:\s*/, ""));
      setCanUndo(false);
    }
  };

  // A loader is shown only when the LAST card of the batch is swiped (the next people are being fetched)
  const [swiping, setSwiping] = useState(false);

  // The card goes away at once and the server is told in the background.
  // If the server says no (daily limit, email not verified) the card is brought back.
  const sendRequest = async (status, toUserId) => {
    const person = feed && feed.find((u) => u._id === toUserId);
    const lastCard = !feed || feed.length <= 1;
    dispatch(removeFeed());
    if (lastCard) setSwiping(true);
    try {
      await axios.post(`/api/request/send/${status}/${toUserId}`, {}, {
        withCredentials: true,
      });
      offerUndo();
    } catch (err) {
      const text = String(err.response?.data || "");
      if (text.includes("Daily limit") || text.includes("verify your email")) {
        if (person) dispatch(restoreFeed(person));
        if (text.includes("Daily limit")) setLimitMsg(text.replace(/^ERROR\s*:\s*/, ""));
        else setMessage(text.replace(/^ERROR\s*:\s*/, ""));
        setSwiping(false);
        return;
      }
      console.error(err);
    }
    // Last card of this batch: fetch the next people (swiped ones are already excluded)
    if (lastCard) {
      await getFeed();
      setSwiping(false);
    }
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

  // overflow-x-clip below: a card flying off the side must never make the page wider than the screen
  return (
    <div className="flex items-center justify-center gap-6 xl:gap-12 px-4 py-3 flex-1 overflow-x-clip">
      {/* Laptop only: left column, my own stack */}
      <aside className="hidden lg:flex flex-col gap-3 w-64 shrink-0 rounded-box bg-base-200 border border-base-content/10 p-4 self-center">
        <p className="text-xs uppercase tracking-wide opacity-60">Your stack</p>
        {user && (
          <>
            <div className="flex items-center gap-3">
              <div className="avatar"><div className="w-12 rounded-full"><img alt="You" src={user.photoUrl} /></div></div>
              <p className="font-serif text-lg leading-tight">{user.firstName} {user.lastName}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(user.skills || []).length === 0 && <span className="text-sm opacity-60">No skills added yet.</span>}
              {(user.skills || []).map((s) => (
                <span key={s} className="rounded-md bg-base-300 px-2 py-0.5 font-mono text-[11px]">{s}</span>
              ))}
            </div>
            <Link to="/profile" className="btn btn-sm btn-outline mt-1">Edit profile</Link>
          </>
        )}
        <p className="text-xs opacity-60">People who share your skills are highlighted on their card.</p>
      </aside>

      {/* Middle: the card (and, on phones, the filter bar) */}
      <div className="flex flex-col items-center justify-center gap-3 min-w-0">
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

      {/* Top bar: filters (closed by default) and undo. The filter panel floats over the card so the page height never changes */}
      <div className="relative flex items-center gap-2 lg:hidden">
        <button className="btn btn-sm btn-ghost gap-1" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          Filters
          {(active.skills || active.minAge || active.maxAge) && <span className="h-2 w-2 rounded-full bg-primary" aria-label="filters on" />}
          <span className="text-xs opacity-60">{showFilters ? "▴" : "▾"}</span>
        </button>
        {canUndo && <button className="btn btn-sm btn-ghost" onClick={undoSwipe}>↩ Undo</button>}
      {showFilters && (
        <div className="absolute top-full left-1/2 -translate-x-1/2 z-20 mt-1 flex flex-wrap items-end justify-center gap-2 p-3 w-[min(92vw,26rem)] rounded-box bg-base-200 border border-base-content/15 shadow-xl">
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
          <button className="btn btn-primary btn-sm" onClick={applyFilters}>Apply</button>
          <button className="btn btn-ghost btn-sm" onClick={clearFilters}>Clear</button>
        </div>
      )}
      </div>
      {message && (
        <p className="text-error text-sm">
          {message}
          {/* Messages from the server that mention Premium get a link to the pricing page */}
          {message.includes("Premium") && (
            <> <Link to="/premium" className="link link-primary">See Premium</Link></>
          )}
        </p>
      )}

      {/* Popup: shown when the free daily swipe limit is reached */}
      {/* Popup: shown when a free user tries the skills filter */}
      {premiumMsg && (
        <div className="modal modal-open" role="dialog" aria-modal="true">
          <div className="modal-box text-center">
            <h3 className="font-bold text-lg">Premium feature</h3>
            <p className="py-4">{premiumMsg}</p>
            <div className="modal-action justify-center flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => setPremiumMsg("")}>Not now</button>
              <Link to="/premium" className="btn btn-primary">Go Premium</Link>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setPremiumMsg("")}></div>
        </div>
      )}

      {limitMsg && (
        <div className="modal modal-open" role="dialog" aria-modal="true">
          <div className="modal-box text-center">
            <h3 className="font-bold text-lg">Daily limit reached</h3>
            <p className="py-4">{limitMsg}</p>
            <div className="modal-action justify-center flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => setLimitMsg("")}>Not now</button>
              <Link to="/premium" className="btn btn-primary">Go Premium</Link>
            </div>
          </div>
          <div className="modal-backdrop" onClick={() => setLimitMsg("")}></div>
        </div>
      )}

      {feed === null ? (
        <Loader text="Finding developers" fill={false} />
      ) : swiping ? (
        <Loader text="Finding developers" fill={false} />
      ) : feed.length > 0 ? (
        <UserCard key={feed[0]._id} user={feed[0]} sendRequest={sendRequest} behind={feed.length - 1} />
      ) : (
        <div className="mt-10 max-w-xs text-center">
          <h1 className="font-serif text-2xl">That is everyone for now</h1>
          <p className="mt-2 text-sm opacity-70">
            You have seen all the developers that match. Check back later, or loosen your filters.
          </p>
          {(active.skills || active.minAge || active.maxAge) && (
            <button className="btn btn-sm btn-outline mt-4" onClick={clearFilters}>Clear filters</button>
          )}
        </div>
      )}
      </div>

      {/* Laptop only: right column, filters (always open), undo and shortcuts */}
      <aside className="hidden lg:flex flex-col gap-3 w-64 shrink-0 rounded-box bg-base-200 border border-base-content/10 p-4 self-center">
        <p className="text-xs uppercase tracking-wide opacity-60">Filters</p>
        <input
          className="input input-bordered input-sm w-full"
          placeholder="Skills: React, Go"
          value={form.skills}
          onChange={(e) => setForm({ ...form, skills: e.target.value })}
        />
        <div className="flex gap-2">
          <input
            className="input input-bordered input-sm w-full"
            type="number" min="18" max="100" placeholder="Min age"
            value={form.minAge}
            onChange={(e) => setForm({ ...form, minAge: e.target.value })}
          />
          <input
            className="input input-bordered input-sm w-full"
            type="number" min="18" max="100" placeholder="Max age"
            value={form.maxAge}
            onChange={(e) => setForm({ ...form, maxAge: e.target.value })}
          />
        </div>
        <div className="flex gap-2">
          <button className="btn btn-primary btn-sm flex-1" onClick={applyFilters}>Apply</button>
          <button className="btn btn-ghost btn-sm flex-1" onClick={clearFilters}>Clear</button>
        </div>
        {canUndo && <button className="btn btn-sm btn-ghost justify-start" onClick={undoSwipe}>↩ Undo last swipe</button>}
        <div className="border-t border-base-content/10 pt-3 text-xs opacity-70 leading-relaxed">
          <p><kbd className="kbd kbd-xs">←</kbd> pass</p>
          <p><kbd className="kbd kbd-xs">→</kbd> connect</p>
          <p>Click the card for the full profile.</p>
        </div>
      </aside>
    </div>
  );
}

export default Feed;