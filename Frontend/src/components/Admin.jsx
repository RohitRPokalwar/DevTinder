import Loader from "./Loader";
import axios from "axios";
import { useEffect, useState } from "react";

function Admin() {
  const [settings, setSettings] = useState({
    emailEnabled: true,
    dailyDigestEnabled: true,
    connectionNotificationsEnabled: true,
  });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [showToast, setShowToast] = useState(false);

  const [reports, setReports] = useState([]);

  // Open reports about users (newest first)
  const fetchReports = async () => {
    try {
      const res = await axios.get("/api/admin/reports", { withCredentials: true });
      setReports(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const markReviewed = async (id) => {
    try {
      await axios.patch(`/api/admin/reports/${id}`, {}, { withCredentials: true });
      setReports((prev) => prev.filter((r) => r._id !== id));
    } catch (err) {
      setErrorMessage(err.response?.data || "Failed to update the report");
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await axios.get("/api/admin/settings", {
        withCredentials: true,
      });
      setSettings(res.data);
    } catch (err) {
      setErrorMessage(err.response?.data || "Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
    fetchReports();
  }, []);

  const handleToggle = async (key) => {
    try {
      setErrorMessage("");
      const updated = { ...settings, [key]: !settings[key] };
      setSettings(updated);
      await axios.put("/api/admin/settings", updated, {
        withCredentials: true,
      });
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    } catch (err) {
      setErrorMessage(err.response?.data || "Failed to update settings");
      fetchSettings();
    }
  };

  if (loading) {
    return (
      <Loader text="Loading admin panel" />
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-8 sm:py-12 lg:grid-cols-[24rem_1fr]">
      <div className="card w-full border border-base-content/10 bg-base-200">
        <div className="card-body">
          <h2 className="card-title block font-serif text-2xl"><span className="eyebrow mb-1 block">(01) Emails</span>Admin <em className="text-primary">panel</em></h2>

          <div className="flex flex-col gap-4 mt-4">
            <div className="flex items-center justify-between p-3 bg-base-100 rounded-lg">
              <div>
                <p className="font-semibold">Email Notifications</p>
                <p className="text-xs opacity-60">Master toggle for all emails</p>
              </div>
              <input
                type="checkbox"
                className="toggle toggle-primary"
                checked={settings.emailEnabled}
                onChange={() => handleToggle("emailEnabled")}
              />
            </div>

            <div className="flex items-center justify-between p-3 bg-base-100 rounded-lg">
              <div>
                <p className="font-semibold">Daily Digest</p>
                <p className="text-xs opacity-60">Send daily summary emails</p>
              </div>
              <input
                type="checkbox"
                className="toggle toggle-primary"
                checked={settings.dailyDigestEnabled}
                onChange={() => handleToggle("dailyDigestEnabled")}
              />
            </div>

            <div className="flex items-center justify-between p-3 bg-base-100 rounded-lg">
              <div>
                <p className="font-semibold">Connection Notifications</p>
                <p className="text-xs opacity-60">Notify on requests & accepts</p>
              </div>
              <input
                type="checkbox"
                className="toggle toggle-primary"
                checked={settings.connectionNotificationsEnabled}
                onChange={() => handleToggle("connectionNotificationsEnabled")}
              />
            </div>
          </div>

          {errorMessage && <p className="text-error mt-3">{errorMessage}</p>}
        </div>
      </div>

      <div className="card w-full border border-base-content/10 bg-base-200">
        <div className="card-body">
          <h2 className="card-title block font-serif text-2xl"><span className="eyebrow mb-1 block">(02) Safety</span>Open reports ({reports.length})</h2>
          {reports.length === 0 && <p className="opacity-60">Nothing to review. Reports from users will show up here.</p>}
          {reports.map((report) => (
            <div key={report._id} className="p-3 bg-base-100 rounded-lg flex flex-col gap-1">
              <p className="font-semibold">
                {report.reportedId?.firstName} {report.reportedId?.lastName}
                <span className="badge badge-warning ml-2">{report.reason}</span>
              </p>
              <p className="font-mono text-[11px] opacity-60">
                {report.reportedId?.emailId} · reported by {report.reporterId?.firstName} {report.reporterId?.lastName} ·{" "}
                {new Date(report.createdAt).toLocaleString()}
              </p>
              {report.details && <p className="text-sm">{report.details}</p>}
              <div className="flex justify-end">
                <button className="btn btn-sm btn-outline" onClick={() => markReviewed(report._id)}>
                  Mark reviewed
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showToast && (
        <div className="toast toast-bottom toast-end">
          <div className="alert alert-success">
            <span>Settings saved!</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default Admin;
