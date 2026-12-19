import { useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import { removeUser } from "../utils/userSlice";

// Settings page. For now it has one section: delete my account.
// GitHub users do not know their password, so they confirm with their email instead.
function Settings() {
  const user = useSelector((store) => store.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState("");
  const [deleting, setDeleting] = useState(false);

  const usesGithub = Boolean(user?.usesGithub);

  const close = () => {
    setOpen(false);
    setConfirmText("");
    setError("");
  };

  const deleteAccount = async () => {
    setDeleting(true);
    setError("");
    try {
      await axios.post(
        "/api/profile/delete",
        usesGithub ? { email: confirmText } : { password: confirmText }
      );
      // The server already cleared the login cookie
      dispatch(removeUser());
      navigate("/login");
    } catch (err) {
      setError(String(err.response?.data || "Could not delete the account").replace(/^ERROR\s*:\s*/, ""));
      setDeleting(false);
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-xl mx-auto my-8 px-4">
      <h1 className="text-2xl font-bold mb-6">Settings</h1>

      <div className="border border-error rounded-lg p-5">
        <h2 className="text-lg font-bold text-error">Delete my account</h2>
        <p className="py-3 text-sm opacity-80">
          This cannot be undone. Your profile, requests, matches, messages and photo will be removed for good.
        </p>
        <button className="btn btn-error btn-outline" onClick={() => setOpen(true)}>
          Delete my account
        </button>
      </div>

      {open && (
        <dialog className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg text-error">Delete forever?</h3>
            <p className="py-3 text-sm">
              {usesGithub
                ? "Type your email address to confirm."
                : "Type your password to confirm."}
            </p>
            <input
              className="input input-bordered w-full"
              type={usesGithub ? "email" : "password"}
              placeholder={usesGithub ? "Your email address" : "Your password"}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
            />
            {error && <p className="text-red-500 text-sm mt-2">{error}</p>}
            <div className="modal-action">
              <button className="btn btn-ghost" onClick={close} disabled={deleting}>
                Cancel
              </button>
              <button
                className="btn btn-error"
                onClick={deleteAccount}
                disabled={!confirmText || deleting}
              >
                {deleting ? "Deleting..." : "Delete forever"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}

export default Settings;
