import { useEffect, useState } from "react";
import Loader from "./Loader";

// Free hosting (for example Render) puts the backend to sleep when nobody uses it, and the first
// request can take 30-60 seconds. main.jsx sends the "ms-server-slow" event when the first request
// takes more than 2.5 seconds, and "ms-server-ready" when the server answers.
// This shows a full-screen message during that wait, so the page does not look broken.
function ServerWakeup() {
  const [waiting, setWaiting] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const slow = () => { setSeconds(0); setWaiting(true); };
    const ready = () => setWaiting(false);
    window.addEventListener("ms-server-slow", slow);
    window.addEventListener("ms-server-ready", ready);
    return () => {
      window.removeEventListener("ms-server-slow", slow);
      window.removeEventListener("ms-server-ready", ready);
    };
  }, []);

  // Count the seconds so the user sees that something is happening
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [waiting]);

  if (!waiting) return null;

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-base-100/95 backdrop-blur-sm px-6 text-center">
      <Loader fill={false} text="Connecting to the server" />
      <p className="max-w-sm text-sm text-base-content/70">
        The server was asleep and is starting now. This can take up to a minute the first time. Please do not close the page.
      </p>
      <p className="mt-2 text-xs text-base-content/50">{seconds}s</p>
    </div>
  );
}

export default ServerWakeup;
