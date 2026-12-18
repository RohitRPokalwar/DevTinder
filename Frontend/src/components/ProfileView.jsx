import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import UserCard from "./UserCard";
import ReportUser from "./ReportUser";

// Shows one developer's PUBLIC profile (no email).
// It calls GET /api/profile/view/:userId. The backend answers from its
// LRU cache when it can, so repeat views do not hit the database.
const ProfileView = () => {
  const { userId } = useParams();
  const navigate = useNavigate();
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

  return (
    <div className="flex flex-col items-center my-10 gap-6">
      {isLoading && <span className="loading loading-spinner loading-lg"></span>}

      {!isLoading && result.error && <p className="text-red-500">{result.error}</p>}

      {!isLoading && result.profile && <UserCard user={result.profile} />}

      <div className="flex gap-2">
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
  );
};

export default ProfileView;
