import Loader from "./Loader";
import { useState } from "react";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router";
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

  if (!user) return <Loader text="Loading settings" />;

  return (
    <div className="max-w-4xl mx-auto my-8 px-4">
      <h1 className="font-serif text-3xl sm:text-4xl mb-6"><span className="eyebrow mb-1 block">(01) Account</span><em className="text-primary">Settings</em></h1>

      <div className="grid gap-6 lg:grid-cols-2 items-start">
      <div className="rounded-box border border-base-content/15 bg-base-200 p-5">
        <h2 className="text-lg font-bold">Your account</h2>
        <dl className="mt-3 divide-y divide-base-content/10 text-sm">
          <div className="flex justify-between gap-4 py-2"><dt className="text-base-content/60">Name</dt><dd>{user.firstName} {user.lastName}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-base-content/60">Email</dt><dd className="break-all text-right">{user.emailId}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-base-content/60">Email status</dt><dd className={user.isEmailVerified ? "text-success" : "text-warning"}>{user.isEmailVerified ? "Verified" : "Not verified yet"}</dd></div>
          <div className="flex justify-between gap-4 py-2"><dt className="text-base-content/60">Sign-in</dt><dd>{usesGithub ? "GitHub" : "Email and password"}</dd></div>
          <div className="flex justify-between gap-4 py-2">
            <dt className="text-base-content/60">Plan</dt>
            <dd>
              {user.isPremium && user.premiumUntil ? "Premium until " + new Date(user.premiumUntil).toLocaleDateString() : "Free"}
              {" "}<Link to="/premium" className="link link-primary">{user.isPremium ? "Extend" : "See Premium"}</Link>
            </dd>
          </div>
        </dl>
        <Link to="/profile" className="btn btn-outline btn-sm mt-4">Edit profile</Link>
      </div>

      <div className="border border-error rounded-box p-5">
        <h2 className="text-lg font-bold text-error">Delete my account</h2>
        <p className="py-3 text-sm opacity-80">
          This cannot be undone. Your profile, requests, matches, messages and photo will be removed for good.
        </p>
        <button className="btn btn-error btn-outline" onClick={() => setOpen(true)}>
          Delete my account
        </button>
      </div>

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
            {error && <p className="text-error text-sm mt-2">{error}</p>}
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
