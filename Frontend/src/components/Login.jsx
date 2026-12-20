import { useState } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router";
import { addUser } from "../utils/userSlice";

function Login() {
  // /login?mode=signup (from the home page) opens the sign-up form first
  const [isLoginForm, setIsLoginForm] = useState(new URLSearchParams(window.location.search).get("mode") !== "signup");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [emailId, setEmailId] = useState("");
  const [password, setPassword] = useState("");
  // GitHub sends the user back to /login?error=github when sign-in fails
  const [errorMessage, setError] = useState(
    new URLSearchParams(window.location.search).get("error") === "github"
      ? "GitHub sign-in failed. Please try again."
      : ""
  );
  const dispatch = useDispatch();
  const navigate = useNavigate();

  // "Verify your email" popup shown right after a successful signup
  const [showVerify, setShowVerify] = useState(false);
  const [emailSent, setEmailSent] = useState(true);   // false = the server could not send the email
  const [resendMsg, setResendMsg] = useState("");
  const [resending, setResending] = useState(false);

  // "I verified it": ask the server for the latest status and continue only if it is verified
  const [checking, setChecking] = useState(false);
  const checkVerified = async () => {
    setChecking(true);
    setResendMsg("");
    try {
      const res = await axios.get("/api/profile/view");
      if (res.data.isEmailVerified) {
        window.location.assign("/feed");   // full reload so the app loads the fresh status
      } else {
        setResendMsg("Not verified yet. Open the link in your email, then try again.");
      }
    } catch {
      setResendMsg("Could not check right now. Please try again.");
    } finally {
      setChecking(false);
    }
  };

  // Ask the server for a new verification email (one per minute)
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

  // true while the server answers Login / Signup (the button shows a spinner and cannot be clicked twice)
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    setSubmitting(true);
    try {
      const res = await axios.post(
        "/api/login",
        {
          emailId,
          password,
        },
        {
          withCredentials: true,
        }
      );

      alert("Login Successful!");
      dispatch(addUser(res.data));
      return navigate("/feed");
    } catch (err) {
      setError(err.response?.data || "Login Failed");
      setSubmitting(false);
    }
  };

  const handleSignup = async () => {
    setSubmitting(true);
    try {
      const res = await axios.post(
        "/api/signup",
        {
          firstName,
          lastName,
          emailId,
          password,
        },
        {
          withCredentials: true,
        }
      );

      dispatch(addUser(res.data.data));
      setEmailSent(res.data.emailSent !== false);
      setShowVerify(true);   // the popup buttons decide where to go next
    } catch (err) {
      setError(err.response?.data || "Signup Failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-1 justify-center items-center px-4 py-8">
      <div className="card bg-base-100 w-96 max-w-[calc(100vw-2rem)] shadow-xl">
        <div className="card-body">
          <h2 className="card-title justify-center font-serif text-3xl">
            {isLoginForm ? "Welcome back" : "Create your profile"}
          </h2>

          <fieldset className="fieldset">
            {!isLoginForm && (
              <>
                <label className="label" htmlFor="firstName">
                  First Name
                </label>
                <input
                  type="text"
                  id="firstName"
                  className="input input-bordered w-full"
                  placeholder="Enter First Name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
                <label className="label mt-3" htmlFor="lastName">
                  Last Name
                </label>
                <input
                  type="text"
                  id="lastName"
                  className="input input-bordered w-full"
                  placeholder="Enter Last Name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </>
            )}

            <label className="label" htmlFor="email">
              Email ID
            </label>

            <input
              type="email"
              id="email"
              className="input input-bordered w-full"
              placeholder="Enter Email"
              value={emailId}
              onChange={(e) => setEmailId(e.target.value)}
            />

            <label className="label mt-3" htmlFor="password">
              Password
            </label>

            <input
              type="password"
              id="password"
              className="input input-bordered w-full"
              placeholder="Enter Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </fieldset>
          <p className="text-error">{errorMessage}</p>
          <div className="card-actions mt-5">
            <button
              className="btn btn-primary w-full"
              onClick={isLoginForm ? handleLogin : handleSignup}
              disabled={submitting}
            >
              {submitting && <span className="loading loading-spinner loading-sm"></span>}
              {submitting ? (isLoginForm ? "Logging in..." : "Creating account...") : (isLoginForm ? "Login" : "Signup")}
            </button>
          </div>
          {/* A plain link (not axios): the browser must navigate to GitHub */}
          <a className="btn btn-outline w-full mt-3"
            href={`${import.meta.env.VITE_API_URL || ""}/api/auth/github`}>
            Continue with GitHub
          </a>
          <p className="text-center mt-3">
            {isLoginForm ? "New to MatchStack?" : "Already have an account?"}{" "}
            <span
              className="text-primary cursor-pointer underline"
              onClick={() => {
                setIsLoginForm(!isLoginForm);
                setError("");
              }}
            >
              {isLoginForm ? "Signup" : "Login"}
            </span>
          </p>
          {isLoginForm && (
            <p className="text-center mt-2">
              <a
                href="/forgot-password"
                className="text-primary cursor-pointer underline text-sm"
              >
                Forgot Password?
              </a>
            </p>
          )}
        </div>
      </div>

      {showVerify && (
        <dialog className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg">Verify your email</h3>
            {emailSent ? (
              <p className="py-3">
                Account created! We sent a verification link to your email. Verify now to send
                requests, or do it later from the banner on the feed.
              </p>
            ) : (
              <p className="py-3 text-warning">
                Account created, but we couldn't send the verification email. Press "Resend email"
                to try again, or do it later from the banner on the feed.
              </p>
            )}
            {resendMsg && <p className="text-sm opacity-80">{resendMsg}</p>}
            <div className="modal-action">
              <button className="btn btn-ghost" onClick={resendVerification} disabled={resending}>
                {resending ? "Sending..." : "Resend email"}
              </button>
              <button className="btn btn-ghost" onClick={() => navigate("/profile")}>
                Later
              </button>
              <button className="btn btn-primary" onClick={checkVerified} disabled={checking}>
                {checking ? "Checking..." : "I verified it"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}

export default Login;