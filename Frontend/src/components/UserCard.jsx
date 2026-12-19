// FILE: components/UserCard.jsx
// One person's card. Used in three places:
//   - Feed:          swipeable (drag it, use the two buttons, or the arrow keys)
//   - ProfileView:   read-only (no sendRequest)
//   - EditProfile:   read-only live preview
// In the feed, a few faded cards are drawn behind the top one so it feels like a stack.
import { useEffect, useRef, useState } from "react";
import { useSelector } from "react-redux";

const SWIPE_DISTANCE = 110;   // drag this far (px) and the card is sent away
const MAX_TAGS_CLOSED = 4;    // skills shown on a closed card

function UserCard({ user, sendRequest, behind = 0 }) {
  const me = useSelector((store) => store.user);
  const swipeable = Boolean(sendRequest);

  const [dx, setDx] = useState(0);              // how far the card is dragged
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState(!swipeable); // read-only cards always show everything
  const startX = useRef(null);
  const moved = useRef(false);
  const busy = useRef(false);

  const skills = (user.skills || []).filter(Boolean);
  const mine = new Set((me?.skills || []).map((s) => String(s).trim().toLowerCase()));
  const shared = swipeable ? skills.filter((s) => mine.has(s.trim().toLowerCase())) : [];
  const gender = user.gender ? user.gender[0].toUpperCase() + user.gender.slice(1) : "";

  // Send the card away, tell the server, and bring it back if the server said no (e.g. daily limit)
  const decide = async (status) => {
    if (!swipeable || busy.current) return;
    busy.current = true;
    setDragging(false);
    setDx(status === "interested" ? 600 : -600);
    await new Promise((r) => setTimeout(r, 180));
    await sendRequest(status, user._id);
    setDx(0);
    busy.current = false;
  };

  // Keyboard: left arrow = pass, right arrow = interested (not while typing in a field)
  useEffect(() => {
    if (!swipeable) return;
    const onKey = (e) => {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
      if (document.querySelector("[aria-modal='true']")) return;
      if (e.key === "ArrowLeft") decide("ignore");
      if (e.key === "ArrowRight") decide("interested");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onDown = (e) => {
    if (!swipeable || busy.current) return;
    startX.current = e.clientX;
    moved.current = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    if (startX.current === null) return;
    const d = e.clientX - startX.current;
    if (Math.abs(d) > 6) moved.current = true;
    setDx(d);
  };
  const onUp = () => {
    if (startX.current === null) return;
    startX.current = null;
    if (dx > SWIPE_DISTANCE) decide("interested");
    else if (dx < -SWIPE_DISTANCE) decide("ignore");
    else {
      setDragging(false);
      setDx(0);
      if (!moved.current) setOpen((o) => !o);   // a tap, not a drag: open or close the details
    }
  };

  const pull = Math.min(Math.abs(dx) / SWIPE_DISTANCE, 1);   // 0..1, how close to "decided"

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative w-[min(92vw,23rem)] h-[min(58dvh,31rem)] lg:w-[26rem] lg:h-[min(66dvh,36rem)]">
        {/* The pile behind the top card (only in the feed, and only if more people are waiting) */}
        {swipeable && behind > 1 && (
          <div className="absolute inset-0 rounded-3xl bg-neutral border border-base-content/15 -rotate-[5deg] scale-[0.96] translate-y-3" />
        )}
        {swipeable && behind > 0 && (
          <div className="absolute inset-0 rounded-3xl bg-base-200 border border-base-content/20 rotate-[3deg] scale-[0.98] translate-y-1.5" />
        )}

        <article
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{
            transform: `translateX(${dx}px) rotate(${dx / 22}deg)`,
            transition: dragging ? "none" : "transform 180ms ease-out",
            touchAction: "pan-y",
          }}
          className={`relative h-full w-full overflow-hidden rounded-3xl bg-base-300 shadow-xl ring-1 ring-base-content/10 select-none ${
            swipeable ? "cursor-grab active:cursor-grabbing" : ""
          }`}
        >
          <img
            src={user.photoUrl}
            alt={`${user.firstName || "Person"}'s photo`}
            draggable={false}
            className={`absolute inset-0 h-full w-full object-cover transition duration-300 ${
              open && swipeable ? "scale-105 blur-[2px] brightness-50" : ""
            }`}
          />

          {/* Stamps that fade in while dragging */}
          {swipeable && (
            <>
              <span
                style={{ opacity: dx > 0 ? pull : 0 }}
                className="pointer-events-none absolute left-5 top-6 -rotate-12 rounded-md border-4 border-success px-3 py-1 text-2xl font-black uppercase tracking-widest text-success"
              >
                Interested
              </span>
              <span
                style={{ opacity: dx < 0 ? pull : 0 }}
                className="pointer-events-none absolute right-5 top-6 rotate-12 rounded-md border-4 border-error px-3 py-1 text-2xl font-black uppercase tracking-widest text-error"
              >
                Pass
              </span>
            </>
          )}

          {/* Name, short bio and skills sit on a dark fade at the bottom */}
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 via-black/65 to-transparent px-5 pb-5 pt-20 text-white">
            <div className="flex items-baseline gap-2 flex-wrap">
              <h2 className="font-serif text-3xl leading-none tracking-tight">
                {user.firstName} {user.lastName}
              </h2>
              {user.isPremium && (
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">★ Premium</span>
              )}
            </div>
            {gender && <p className="mt-1 text-xs text-white/60">{gender}</p>}

            {user.about && (
              <p className={`mt-3 text-sm leading-snug text-white/85 ${open ? "" : "line-clamp-2"}`}>
                {user.about}
              </p>
            )}

            {skills.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[11px]">
                {(open ? skills : skills.slice(0, MAX_TAGS_CLOSED)).map((s, i) => {
                  const isShared = shared.includes(s);
                  return (
                    <span
                      key={i}
                      className={`rounded px-2 py-0.5 ${
                        isShared
                          ? "bg-primary text-primary-content"
                          : "border border-white/25 text-white/80"
                      }`}
                    >
                      {s}
                    </span>
                  );
                })}
                {!open && skills.length > MAX_TAGS_CLOSED && (
                  <span className="px-1 py-0.5 text-white/60">+{skills.length - MAX_TAGS_CLOSED}</span>
                )}
              </div>
            )}

            {shared.length > 0 && (
              <p className="mt-2 text-[11px] text-white/60">
                {shared.length} in common with your stack
              </p>
            )}
            {swipeable && (user.about?.length > 90 || skills.length > MAX_TAGS_CLOSED) && (
              <p className="mt-2 text-[11px] text-white/40">{open ? "tap to close" : "tap for more"}</p>
            )}
          </div>
        </article>
      </div>

      {swipeable && (
        <div className="flex items-center gap-8">
          <button
            aria-label="Ignore"
            onClick={() => decide("ignore")}
            className="group flex flex-col items-center gap-1 text-xs text-base-content/60"
          >
            <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-error/60 text-error transition group-hover:bg-error group-hover:text-error-content group-active:scale-95">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </span>
            Pass
          </button>
          <button
            aria-label="Interested"
            onClick={() => decide("interested")}
            className="group flex flex-col items-center gap-1 text-xs text-base-content/60"
          >
            <span className="grid h-14 w-14 place-items-center rounded-full border-2 border-success/60 text-success transition group-hover:bg-success group-hover:text-success-content group-active:scale-95">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12.5l4.5 4.5L19 7.5" />
              </svg>
            </span>
            Interested
          </button>
        </div>
      )}
    </div>
  );
}

export default UserCard;
