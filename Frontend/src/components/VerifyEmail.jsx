
import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useParams } from "react-router";

function VerifyEmail() {
  const { token } = useParams();

  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");

  const called = useRef(false);

  useEffect(() => {
    if (called.current) return;
    called.current = true;

    const verifyEmail = async () => {
      try {
        const res = await axios.post(`/api/verify-email/${token}`);

        setMessage(res.data.message);
        setStatus("success");
      } catch (err) {
        const error = err.response?.data;
        setMessage(
          typeof error === "string"
            ? error.replace(/^ERROR\s*:\s*/, "")
            : "Email verification failed"
        );
        setStatus("error");
      }
    };

    verifyEmail();
  }, [token]);

  return (
    <div className="min-h-screen flex justify-center items-center bg-base-200">
      <div className="card bg-base-100 w-96 max-w-[calc(100vw-2rem)] shadow-xl">
        <div className="card-body">
          <h2 className="card-title justify-center text-2xl">
            Email Verification
          </h2>

          {status === "loading" && (
            <p className="text-center">Verifying your email...</p>
          )}

          {status === "success" && (
            <>
              <p className="text-green-500 text-center">{message}</p>

              <div className="card-actions mt-5">
                <button
                  className="btn btn-primary w-full"
                  onClick={() => window.location.assign("/")}
                >
                  Go to app
                </button>
              </div>
            </>
          )}

          {status === "error" && (
            <p className="text-red-500 text-center">{message}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default VerifyEmail;
