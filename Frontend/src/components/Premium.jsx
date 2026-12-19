import Loader from "./Loader";
// FILE: components/Premium.jsx  (route: /premium)
// The pricing page: where I stand today, Free next to Premium, a feature table, a few questions,
// and my recent payments. The Buy button opens the checkout POPUP (CheckoutModal).
import { useEffect, useState } from "react";
import axios from "axios";
import CheckoutModal from "./CheckoutModal";

const rows = [
  ["Interested swipes a day", "10", "Unlimited"],
  ["Search people by skill", false, true],
  ["Premium badge on your profile", false, true],
  ["Chat with everyone you match", true, true],
  ["Undo your last swipe", true, true],
  ["Block and report", true, true],
];

const questions = [
  ["What happens when Premium ends?", "Nothing is deleted. Your profile, matches and chats stay. You just go back to 10 interested swipes a day."],
  ["Can I buy it again before it ends?", "Yes. The new days are added on top of what you have left."],
  ["Is real money charged?", "Not right now. Payments run in test mode while the app is being built."],
];

const Cell = ({ value }) =>
  value === true ? <span className="text-success" aria-label="Included">&#10003;</span>
  : value === false ? <span className="text-base-content/30" aria-label="Not included">&ndash;</span>
  : <span>{value}</span>;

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

  if (!status) return error ? <p className="py-16 text-center">{error}</p> : <Loader text="Loading Premium" />;

  const plan = status.plans[0];
  const rupees = (paise) => (paise / 100).toFixed(0);
  const perDay = (plan.amount / 100 / plan.days).toFixed(2);
  const used = status.freeSwipesPerDay - status.swipesLeftToday;

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:py-14">
      <h1 className="font-serif text-3xl sm:text-5xl"><span className="eyebrow mb-1 block">(01) Premium</span>Swipe without the <em className="text-primary">daily cap.</em></h1>
      <p className="mt-3 max-w-xl text-base-content/70">
        Premium removes the limit and lets you search people by skill. Everything else stays free.
      </p>

      {/* Where I stand today */}
      <div className="mt-8 rounded-box border border-base-content/15 bg-base-200 p-5">
        {status.isPremium ? (
          <p>
            <span className="font-semibold text-success">Premium is on.</span>{" "}
            It runs until {new Date(status.premiumUntil).toLocaleDateString()}. Buying again adds {plan.days} more days.
          </p>
        ) : (
          <>
            <p>
              <span className="font-semibold">You are on the free plan.</span>{" "}
              {status.swipesLeftToday} of {status.freeSwipesPerDay} interested swipes left today.
            </p>
            <progress className="progress progress-primary mt-3 w-full" value={used} max={status.freeSwipesPerDay} aria-label="Free swipes used today"></progress>
          </>
        )}
      </div>

      {/* Free next to Premium */}
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="rounded-box border border-base-content/15 p-7">
          <h2 className="text-lg font-semibold">Free</h2>
          <p className="mt-1 font-serif text-4xl">Rs 0</p>
          <p className="mt-2 text-sm text-base-content/60">Good for trying it out and chatting with your matches.</p>
          <p className="mt-6 text-sm font-medium text-base-content/60">{status.isPremium ? "Your plan when Premium ends" : "Your plan right now"}</p>
        </div>

        <div className="relative rounded-box border-2 border-primary bg-base-100 p-7">
          <span className="absolute -top-3 left-7 rounded-full bg-primary px-3 py-0.5 text-xs font-semibold text-primary-content">Recommended</span>
          <h2 className="text-lg font-semibold">Premium</h2>
          <p className="mt-1 font-serif text-4xl">
            Rs {rupees(plan.amount)} <span className="font-sans text-base text-base-content/60">for {plan.days} days</span>
          </p>
          <p className="mt-2 text-sm text-base-content/60">That is about Rs {perDay} a day. For people who swipe a lot or want a specific stack.</p>
          <button className="btn btn-primary mt-6 w-full" onClick={() => buy(plan.key)} disabled={busy}>
            {busy ? "Please wait..." : status.isPremium ? "Add " + plan.days + " more days" : "Go Premium"}
          </button>
          <p className="mt-2 text-center text-xs text-base-content/50">Test mode: no real money is charged.</p>
          {error && <p className="mt-2 text-sm text-error">{error}</p>}
        </div>
      </div>

      {/* What you get */}
      <div className="mt-12 overflow-x-auto">
        <table className="table">
          <thead>
            <tr className="text-base-content/60">
              <th className="font-medium">What you get</th>
              <th className="text-center font-medium">Free</th>
              <th className="text-center font-medium text-primary">Premium</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, free, premium]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="text-center"><Cell value={free} /></td>
                <td className="text-center"><Cell value={premium} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Questions */}
      <div className="mt-12">
        <h2 className="font-serif text-2xl"><span className="eyebrow mb-1 block">(02) FAQ</span>Questions</h2>
        <div className="mt-4 divide-y divide-base-content/15 border-y border-base-content/15">
          {questions.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}
                <span className="text-xl text-primary transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-base-content/75">{a}</p>
            </details>
          ))}
        </div>
      </div>

      {/* My payments */}
      {status.payments.length > 0 && (
        <div className="mt-12">
          <h2 className="font-serif text-2xl"><span className="eyebrow mb-1 block">(03) History</span>My payments</h2>
          <ul className="mt-4 divide-y divide-base-content/10">
            {status.payments.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-3">
                <span>{new Date(p.createdAt).toLocaleDateString()}</span>
                <span className="text-base-content/70">Rs {rupees(p.amount)}</span>
                <span className={`badge badge-sm ${p.status === "paid" ? "badge-success" : p.status === "failed" ? "badge-error" : "badge-ghost"}`}>{p.status}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* The popup sits on top of the page while an order is open */}
      {order && <CheckoutModal order={order} onClose={closeCheckout} />}
    </div>
  );
}

export default Premium;
