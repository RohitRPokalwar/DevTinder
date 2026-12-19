// FILE: payment/webhook.js
// The WEBHOOK: the ONLY place in the whole app that can switch premium on.
// The gateway calls it (server to server, no browser). req.body here is a Buffer of the
// EXACT raw bytes, because app.js mounts this route with express.raw() BEFORE express.json().
// Order of work: signature -> shape -> find payment -> amount -> paid/failed -> premium.

// FILE: payment/webhook.js
// The WEBHOOK: the ONLY place in the whole app that can switch premium on.
// The gateway calls it (server to server, no browser). req.body here is a Buffer of the
// EXACT raw bytes, because app.js mounts this route with express.raw() BEFORE express.json().
// Order of work: signature -> shape -> find payment -> amount -> paid/failed -> premium.
const provider = require("./provider");
const profileCache = require("../utils/profileCache");
const Payment = require("../models/payment.model");
const User = require("../models/user.model");
const PLANS = require("../config/plans");

const DAY_MS = 24 * 60 * 60 * 1000;

const handleWebhook = async (req, res) => {
    try {
        // 1. SIGNATURE FIRST. Nothing else is read or changed until this passes.
        //    Express turns header names into lowercase, so it is "x-signature"
        if (!provider.verify(req.body, req.headers["x-signature"])) {
            return res.status(400).send("ERROR : Bad signature");
        }
        // 2. The body is JSON text. Turn it into an object (bad JSON -> 400).

        let event;
        try {
            event = JSON.parse(req.body.toString("utf8"));
        } catch {
            return res.status(400).send("ERROR : Bad body");
        }

        // 3. Check the shape. Never trust a field's type, even from a signed message.
        if (
            !event ||
            typeof event.event !== "string" ||
            typeof event.orderId !== "string" ||
            typeof event.paymentId !== "string" ||
            typeof event.amount !== "number"
        ) {
            return res.status(400).send("ERROR : Bad event");
        }
        // 4. Find OUR record of this order.
        const payment = await Payment.findOne({ orderId: event.orderId });
        if (!payment) return res.status(404).send("ERROR : Unknown order");

        // 5. The gateway must report the same amount we saved when the order was made.
        if (event.amount !== payment.amount) {
            return res.status(400).send("ERROR : Amount mismatch");
        }
        //6a. FAILED: mark it failed, but ONLY if it is still "created".
        //     So a failed message can never undo a payment that is already paid.
        if (event.event === "payment.failed") {
            await Payment.updateOne({ orderId: event.orderId, status: "created" }, { status: "failed" });
            return res.status(200).send("OK");
        }

        // 6b. Any other event type: ignore it with 200 (a real gateway retries forever on errors).
        if (event.event !== "payment.paid") return res.status(200).send("Ignored");

        // 7. PAID, made safe against repeats. ONE conditional atomic update:
        //    "if this order is still 'created', make it 'paid'". If the same webhook arrives
        //    twice (or at the same moment), only the FIRST one matches. The rest get null.
        const done = await Payment.findOneAndUpdate(
            { orderId: event.orderId, status: "created" },
            { status: "paid", paymentId: event.paymentId, paidAt: new Date() },
            { new: true }                              // give back the updated record
        );
        if (!done) return res.status(200).send("Already processed");   // a repeat: do nothing

        // 8. Switch premium on. Only the single winner of step 7 reaches this line.
        const plan = PLANS[done.plan];               // the number of days comes from OUR table
        const user = await User.findById(done.userId);
        // Still premium? then the new period starts when the old one ends (buy twice = 60 days).
        const start = user.premiumUntil && user.premiumUntil > new Date() ? user.premiumUntil : new Date();
        user.premiumUntil = new Date(start.getTime() + plan.days * DAY_MS);
        user.isPremium = true;
        user.membershipType = done.plan;
        await user.save({ validateBeforeSave: false });   // skip unrelated field rules, we only changed premium fields

        // Others may have this person's old public profile cached: remove it
        profileCache.delete(String(user._id));

        return res.status(200).send("OK");
    } catch (err) {
        console.error("Webhook error:", err.message);
        return res.status(500).send("ERROR : Server error");   // 500 = a real gateway would retry
    }
};

module.exports={handleWebhook};