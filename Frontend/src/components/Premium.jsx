// FILE: components/Premium.jsx  (route: /premium)
// The pricing page: my premium state, the perks, a Buy button that opens the checkout
// POPUP, and my recent payments.
import { useEffect, useState } from "react";
import axios from "axios";
import CheckoutModal from "./CheckoutModal";

function Premium() {
  const [status, setStatus] = useState(null);       // answer of GET /payment/status (null = loading)
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);          // true while the order is being created
  const [order, setOrder] = useState(null);         // when set, the checkout popup is open

  const loadStatus = () =>
    axios
      .get("/api/payment/status")
      .then((res) => setStatus(res.data))
      .catch((err) => setError(String(err.response?.data || "Could not load").replace(/^ERROR\s*:\s*/, "")));

  useEffect(() => { loadStatus(); }, []);           // load once, when the page opens

  // Buy: ask the server for an order (only the plan NAME is sent), then open the popup.
  const buy = async (planKey) => {
    setBusy(true);
    setError("");
    try {
      const res = await axios.post("/api/payment/create-order", { plan: planKey });
      setOrder({ orderId: res.data.orderId, amount: res.data.amount });
    } catch (err) {
      setError(String(err.response?.data || "Could not start the payment").replace(/^ERROR\s*:\s*/, ""));
    }
    setBusy(false);
  };

  // The popup closed: hide it and re-read my state (premium date, payments list)
  const closeCheckout = () => {
    setOrder(null);
    loadStatus();
  };

  if (!status) return <p className="text-center py-10">{error || "Loading..."}</p>;

  const plan = status.plans[0];
  const rupees = (paise) => (paise / 100).toFixed(0);

  return (
    <div className="flex justify-center py-8 px-4">
      <div className="card bg-base-200 shadow-xl w-full max-w-xl">
        <div className="card-body gap-3">
          <h2 className="card-title text-2xl">MatchStack Premium</h2>

          {status.isPremium ? (
            <div className="alert alert-success">
              <span>
                You are Premium until {new Date(status.premiumUntil).toLocaleDateString()}.
                Buying again adds {plan.days} more days.
              </span>
            </div>
          ) : (
            <div className="alert">
              <span>You are on the free plan. Free swipes left today: {status.swipesLeftToday} of {status.freeSwipesPerDay}.</span>
            </div>
          )}

          <ul className="list-disc ml-6">
            <li>Unlimited swipes (free users get {status.freeSwipesPerDay} a day)</li>
            <li>Search the feed by skills</li>
            <li>A Premium badge on your profile</li>
          </ul>

          <div className="text-3xl font-bold">
            ₹{rupees(plan.amount)} <span className="text-base font-normal">for {plan.days} days</span>
          </div>
          <button className="btn btn-primary" onClick={() => buy(plan.key)} disabled={busy}>
            {busy ? "Please wait..." : status.isPremium ? "Extend Premium" : "Go Premium"}
          </button>
          <p className="text-xs opacity-70">Test mode: no real money is charged.</p>
          {error && <p className="text-red-500 text-sm">{error}</p>}

          {status.payments.length > 0 && (
            <div>
              <h3 className="font-semibold mt-2">My payments</h3>
              <table className="table table-sm">
                <thead>
                  <tr><th>Date</th><th>Amount</th><th>Status</th></tr>
                </thead>
                <tbody>
                  {status.payments.map((p, i) => (
                    <tr key={i}>
                      <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                      <td>₹{rupees(p.amount)}</td>
                      <td>{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* The popup sits on top of the page while an order is open */}
      {order && <CheckoutModal order={order} onClose={closeCheckout} />}
    </div>
  );
}

export default Premium;
