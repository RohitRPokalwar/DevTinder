// FILE: components/CheckoutModal.jsx
// The FAKE payment popup. It copies how Razorpay / Stripe Checkout behave:
//   1. a popup opens (the site's page stays behind it)
//   2. the user picks a method (Card or UPI) and fills in details, which are CHECKED
//   3. a card goes to a "bank" step that asks for an OTP
//   4. a "processing" screen, then a success or failed screen
// Nothing is charged. Card and UPI details stay in this popup: they are NEVER sent to our
// server (a real gateway keeps them away from the shop's server too).
// Test values:  card 4111 1111 1111 1111 = success,  4000 0000 0000 0002 = declined,
//               OTP 123456,  UPI success@mock = success,  failure@mock = failed.
import { useState } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { addUser } from "../utils/userSlice";

const OK_CARDS = ["4111111111111111", "5555555555554444"];   // test cards that succeed
const DECLINED_CARDS = ["4000000000000002"];                  // test card that is declined
const TEST_OTP = "123456";

// Luhn check: the checksum every real card number passes. It catches typing mistakes.
const luhnOk = (num) => {
  let sum = 0;
  let double = false;
  for (let i = num.length - 1; i >= 0; i--) {                 // walk the digits from the right
    let d = Number(num[i]);
    if (double) {                                             // every second digit is doubled
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));   // pause, to feel like a real bank

// order = { orderId, amount }  (amount in paise);  onClose(paid) is called when the popup closes
function CheckoutModal({ order, onClose }) {
  const dispatch = useDispatch();
  const [method, setMethod] = useState("card");               // "card" or "upi"
  const [step, setStep] = useState("form");                   // form -> otp -> processing -> result
  const [card, setCard] = useState({ number: "", expiry: "", cvv: "", name: "" });
  const [upi, setUpi] = useState("");
  const [otp, setOtp] = useState("");
  const [errors, setErrors] = useState({});                   // one message per field
  const [result, setResult] = useState(null);                 // { ok: true/false, text }

  const rupees = (order.amount / 100).toFixed(0);             // 9900 paise -> "99"

  // ---------- input helpers (format as the user types) ----------
  const onNumber = (v) => {                                   // keep digits only, max 16, groups of 4
    const digits = v.replace(/\D/g, "").slice(0, 16);
    setCard({ ...card, number: digits.replace(/(.{4})/g, "$1 ").trim() });
  };
  const onExpiry = (v) => {                                   // "1228" -> "12/28"
    const digits = v.replace(/\D/g, "").slice(0, 4);
    setCard({ ...card, expiry: digits.length > 2 ? digits.slice(0, 2) + "/" + digits.slice(2) : digits });
  };

  // ---------- checks before we go on ----------
  const checkCard = () => {
    const e = {};
    const digits = card.number.replace(/\s/g, "");
    if (digits.length !== 16 || !luhnOk(digits)) e.number = "Enter a valid 16-digit card number";
    const m = card.expiry.match(/^(\d\d)\/(\d\d)$/);
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) {
      e.expiry = "Use MM/YY";
    } else {
      const endOfMonth = new Date(2000 + Number(m[2]), Number(m[1]), 1);   // first day of the NEXT month
      if (endOfMonth <= new Date()) e.expiry = "This card has expired";
    }
    if (!/^\d{3}$/.test(card.cvv)) e.cvv = "3 digits";
    if (!card.name.trim()) e.name = "Enter the name on the card";
    return e;
  };
  const checkUpi = () => {
    const e = {};
    if (!/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi.trim())) e.upi = "Enter a UPI id like name@bank";
    return e;
  };

  // ---------- the buttons ----------
  const submitForm = () => {
    const e = method === "card" ? checkCard() : checkUpi();
    setErrors(e);
    if (Object.keys(e).length) return;                        // stop: something is wrong

    if (method === "card") {
      const digits = card.number.replace(/\s/g, "");
      if (DECLINED_CARDS.includes(digits)) return finish("fail", "Your card was declined by the bank.");
      if (!OK_CARDS.includes(digits)) {
        setErrors({ number: "Test mode: use 4111 1111 1111 1111" });
        return;
      }
      setStep("otp");                                         // a good card goes to the bank step
    } else {
      const id = upi.trim().toLowerCase();
      if (id === "success@mock") return finish("pay");
      if (id === "failure@mock") return finish("fail", "The UPI payment was declined.");
      setErrors({ upi: "Test mode: use success@mock or failure@mock" });
    }
  };

  const submitOtp = () => {
    if (otp !== TEST_OTP) {
      setErrors({ otp: "Wrong OTP. Test mode: use " + TEST_OTP });
      return;
    }
    setErrors({});
    finish("pay");
  };

  // Tell the gateway the result. The gateway then calls our webhook, and only after that
  // does this request answer, so when it returns our server already knows the result.
  const finish = async (kind, failText) => {
    setStep("processing");
    await wait(1800);
    try {
      await axios.post(`/api/mock-gateway/orders/${order.orderId}/${kind}`);
      // Reload my profile so the navbar and every page see the new Premium state
      const me = await axios.get("/api/profile/view");
      dispatch(addUser(me.data));
      setResult(kind === "pay"
        ? { ok: true, text: "Payment successful. Premium is now active." }
        : { ok: false, text: failText || "Payment failed." });
    } catch (err) {
      setResult({ ok: false, text: String(err.response?.data || "Something went wrong").replace(/^ERROR\s*:\s*/, "") });
    }
    setStep("result");
  };

  const close = () => {
    if (step === "processing") return;                        // never close in the middle of a payment
    onClose(Boolean(result?.ok));                             // tell the page whether it was paid
  };

  const field = (label, error, input) => (
    <label className="flex flex-col w-full">
      <span className="label-text text-xs mb-1">{label}</span>
      {input}
      {error && <span className="text-red-500 text-xs mt-1">{error}</span>}
    </label>
  );

  return (
    <div className="modal modal-open" role="dialog" aria-modal="true">
      <div className="modal-box max-w-md">
        {/* Header: who is asking for money, and how much */}
        <div className="flex items-start justify-between">
          <div>
            <h3 className="font-bold text-lg">MatchStack Premium</h3>
            <p className="text-xs opacity-70 break-all">Order {order.orderId}</p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold">₹{rupees}</div>
            <span className="badge badge-warning badge-sm">TEST MODE</span>
          </div>
        </div>
        <div className="divider my-2"></div>

        {/* STEP 1: choose a method and fill in the details */}
        {step === "form" && (
          <div className="flex flex-col gap-3">
            <div role="tablist" className="tabs tabs-box">
              <button role="tab" className={"tab " + (method === "card" ? "tab-active" : "")} onClick={() => { setMethod("card"); setErrors({}); }}>Card</button>
              <button role="tab" className={"tab " + (method === "upi" ? "tab-active" : "")} onClick={() => { setMethod("upi"); setErrors({}); }}>UPI</button>
            </div>

            {method === "card" ? (
              <>
                {field("Card number", errors.number,
                  <input className="input input-bordered input-sm" inputMode="numeric" placeholder="4111 1111 1111 1111"
                    value={card.number} onChange={(e) => onNumber(e.target.value)} />)}
                <div className="flex gap-2">
                  {field("Expiry", errors.expiry,
                    <input className="input input-bordered input-sm" inputMode="numeric" placeholder="MM/YY"
                      value={card.expiry} onChange={(e) => onExpiry(e.target.value)} />)}
                  {field("CVV", errors.cvv,
                    <input className="input input-bordered input-sm" inputMode="numeric" type="password" placeholder="123" maxLength={3}
                      value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, "").slice(0, 3) })} />)}
                </div>
                {field("Name on card", errors.name,
                  <input className="input input-bordered input-sm" placeholder="Your name"
                    value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} />)}
                <p className="text-xs opacity-70">Test cards: 4111 1111 1111 1111 (success), 4000 0000 0000 0002 (declined). Any future expiry, any 3-digit CVV.</p>
              </>
            ) : (
              <>
                {field("UPI id", errors.upi,
                  <input className="input input-bordered input-sm" placeholder="success@mock"
                    value={upi} onChange={(e) => setUpi(e.target.value)} />)}
                <p className="text-xs opacity-70">Test UPI ids: success@mock (success), failure@mock (failed).</p>
              </>
            )}

            <div className="modal-action mt-1">
              <button className="btn btn-ghost btn-sm" onClick={close}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={submitForm}>Pay ₹{rupees}</button>
            </div>
          </div>
        )}

        {/* STEP 2 (card only): the bank asks for an OTP, like 3-D Secure */}
        {step === "otp" && (
          <div className="flex flex-col gap-3">
            <p className="font-semibold">Bank verification</p>
            <p className="text-sm opacity-80">Your bank sent a one-time password (OTP) to your phone. Test mode: the OTP is {TEST_OTP}.</p>
            {field("OTP", errors.otp,
              <input className="input input-bordered input-sm" inputMode="numeric" maxLength={6} placeholder="6 digits"
                value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />)}
            <div className="modal-action mt-1">
              <button className="btn btn-ghost btn-sm" onClick={close}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={submitOtp}>Verify and pay</button>
            </div>
          </div>
        )}

        {/* STEP 3: waiting, like a real bank */}
        {step === "processing" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <span className="loading loading-spinner loading-lg"></span>
            <p>Processing your payment...</p>
            <p className="text-xs opacity-70">Please do not close this window.</p>
          </div>
        )}

        {/* STEP 4: the result */}
        {step === "result" && result && (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <div className={"text-5xl " + (result.ok ? "text-success" : "text-error")}>{result.ok ? "✓" : "✕"}</div>
            <p className="font-semibold">{result.text}</p>
            <button className="btn btn-primary btn-sm" onClick={close}>{result.ok ? "Done" : "Close"}</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default CheckoutModal;
