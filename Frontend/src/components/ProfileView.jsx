import axios from "axios";
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import UserCard from "./UserCard";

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

  return (
    <div className="flex flex-col items-center my-10 gap-6">
      {isLoading && <span className="loading loading-spinner loading-lg"></span>}

      {!isLoading && result.error && <p className="text-red-500">{result.error}</p>}

      {!isLoading && result.profile && <UserCard user={result.profile} />}

      <button className="btn btn-outline btn-sm" onClick={() => navigate(-1)}>
        Back
      </button>
    </div>
  );
};

export default ProfileView;
