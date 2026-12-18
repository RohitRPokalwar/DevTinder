import axios from "axios";
import { useState } from "react";

// A "Report" button that opens a small form (reason + optional details).
// It calls POST /api/report/:userId. Used on profiles and on the feed.
const REASONS = [
  { value: "spam", label: "Spam or scam" },
  { value: "fake", label: "Fake profile" },
  { value: "harassment", label: "Harassment" },
  { value: "inappropriate", label: "Inappropriate content" },
  { value: "other", label: "Something else" },
];

const ReportUser = ({ userId }) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [sending, setSending] = useState(false);

  const close = () => {
    setOpen(false);
    setMessage("");
    setFailed(false);
    setDetails("");
  };

  const submit = async () => {
    setSending(true);
    setMessage("");
    try {
      const res = await axios.post(`/api/report/${userId}`, { reason, details: details.trim() || undefined });
      setFailed(false);
      setMessage(res.data.message || "Report sent");
    } catch (err) {
      setFailed(true);
      setMessage(String(err.response?.data || "Could not send the report").replace(/^ERROR:\s*/, ""));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button className="btn btn-outline btn-warning btn-sm" onClick={() => setOpen(true)}>
        Report
      </button>

      {open && (
        <dialog className="modal modal-open">
          <div className="modal-box">
            <h3 className="font-bold text-lg">Report this person</h3>

            <label className="label mt-3" htmlFor="report-reason">Reason</label>
            <select
              id="report-reason"
              className="select select-bordered w-full"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            >
              {REASONS.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </select>

            <label className="label mt-3" htmlFor="report-details">Details (optional)</label>
            <textarea
              id="report-details"
              className="textarea textarea-bordered w-full"
              maxLength={300}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />

            {message && (
              <p className={`mt-3 text-sm ${failed ? "text-red-500" : "text-green-500"}`}>{message}</p>
            )}

            <div className="modal-action">
              <button className="btn btn-ghost" onClick={close}>Close</button>
              <button className="btn btn-warning" onClick={submit} disabled={sending || (!failed && message !== "")}>
                Send report
              </button>
            </div>
          </div>
        </dialog>
      )}
    </>
  );
};

export default ReportUser;
