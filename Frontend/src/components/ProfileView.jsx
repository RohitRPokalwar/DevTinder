import Loader from "./Loader";
import axios from "axios";
import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate, useParams } from "react-router-dom";
import UserCard from "./UserCard";
import ReportUser from "./ReportUser";

// Shows one developer's PUBLIC profile (no email).
// It calls GET /api/profile/view/:userId. The backend answers from its
// LRU cache when it can, so repeat views do not hit the database.
const ProfileView = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
  const me = useSelector((store) => store.user);
  // The result remembers which user it belongs to, so an old profile is
  // never shown for a new user id.
  const [result, setResult] = useState({ id: null, profile: null, error: "" });

  useEffect(() => {
    axios
      .get(`/api/profile/view/${userId}`, { withCredentials: true })
      .then((res) => setResult({ id: userId, profile: res.data, error: "" }))
      .catch((err) =>
        setResult({
          id: userId,
          profile: null,
          error: String(err.response?.data || "Could not load this profile"),
        })
      );
  }, [userId]);

  const isLoading = result.id !== userId;

  // Block this person: they disappear from your feed, requests and chat (and you from theirs)
  const blockUser = async () => {
    if (!window.confirm("Block this person? You will not see each other any more.")) return;
    try {
      await axios.post(`/api/block/${userId}`);
      navigate("/connections");
    } catch (err) {
      setResult((prev) => ({ ...prev, error: String(err.response?.data || "Could not block") }));
    }
  };

  // What we both know, and what only they know (case does not matter)
  const theirSkills = (result.profile?.skills || []).filter(Boolean);
  const mine = new Set((me?.skills || []).map((s) => String(s).trim().toLowerCase()));
  const both = theirSkills.filter((s) => mine.has(s.trim().toLowerCase()));
  const onlyThem = theirSkills.filter((s) => !mine.has(s.trim().toLowerCase()));

  return (
    <div className="mx-auto my-10 grid max-w-4xl items-start justify-items-center gap-8 px-5 lg:grid-cols-[auto_1fr] lg:justify-items-start lg:gap-14">
      {isLoading && <div className="lg:col-span-2"><Loader text="Loading profile" fill={false} /></div>}

      {!isLoading && result.error && <p className="text-error">{result.error}</p>}

      {!isLoading && result.profile && <UserCard user={result.profile} />}

      <div className="flex w-full max-w-sm flex-col gap-6 lg:max-w-none lg:pt-6">
      {!isLoading && result.profile && result.profile.about && (
        <div>
          <h2 className="font-serif text-2xl"><span className="eyebrow mb-1 block">(01) Bio</span>About {result.profile.firstName}</h2>
          <p className="mt-2 max-w-prose text-base-content/80">{result.profile.about}</p>
        </div>
      )}

      {!isLoading && result.profile && (
        <div>
          <h2 className="font-serif text-2xl"><span className="eyebrow mb-1 block">(02) Skills</span>{both.length > 0 ? "What you have in common" : "Your stacks"}</h2>
          {both.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[12px]">
              {both.map((s) => <span key={s} className="rounded-md bg-primary px-2 py-0.5 text-primary-content">{s}</span>)}
            </div>
          ) : (
            <p className="mt-2 text-sm text-base-content/70">You do not share a skill yet. That can make for a good pairing.</p>
          )}
          {onlyThem.length > 0 && (
            <>
              <p className="mt-5 text-sm text-base-content/60">They also work with</p>
              <div className="mt-2 flex flex-wrap gap-1.5 font-mono text-[12px]">
                {onlyThem.map((s) => <span key={s} className="rounded-md bg-base-300 px-2 py-0.5">{s}</span>)}
              </div>
            </>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button className="btn btn-outline btn-sm" onClick={() => navigate(-1)}>
          Back
        </button>
        {!isLoading && result.profile && (
          <>
            <ReportUser userId={userId} />
            <button className="btn btn-outline btn-error btn-sm" onClick={blockUser}>
              Block
            </button>
          </>
        )}
      </div>
      </div>
    </div>
  );
};

export default ProfileView;
