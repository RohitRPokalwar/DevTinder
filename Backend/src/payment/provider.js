// FILE: payment/provider.js
// The ONLY file the rest of the app uses to talk to "the payment gateway".
// Today the gateway is our built-in fake one. To use a real one (Razorpay, Stripe)
// you would replace this file with the same functions and change nothing else.
//   createOrder({ amount, currency })  ask the gateway for a new order id
//   sign(rawBody)                      the signature (fingerprint) of a webhook body
//   verify(rawBody, signature)         is this signature correct?
//   mockAllowed()                      is the fake gateway switched on?
// SAFETY: in production the fake gateway is OFF unless ALLOW_MOCK_PAYMENTS=true,
// because with a fake gateway anyone could "pay" and get free premium.

const crypto = require("crypto"); //Nodes Inbuilt Security
const MockOrder = require("./mockOrder.model"); //Gateway order stores
const mockAllowed = () => {
    return (process.env.NODE_ENV !== "production" || process.env.ALLOW_MOCK_PAYMENTS === "true");
};

//Create an order
const createOrder = async ({ amount, currency = "INR" }) => {
    if (!mockAllowed()) throw new Error("Payments are not allowed");
    const orderId = "mock_order_" + crypto.randomBytes(8).toString("hex");
    await MockOrder.create({
        orderId,
        amount,
        currency,
        notifyUrl: process.env.PAYMENT_WEBHOOK_URL,//Where to send webhook later
    });
    return { orderId };  //ourApp needs the id
}

// Signature = HMAC-SHA256 of the EXACT body text, written as hex.
// HMAC mixes the text with a SECRET into a fixed-length fingerprint. Without the
// secret nobody can make the right fingerprint for a message.
// rawBody can be a string (sender side) or a Buffer of bytes (receiver side).
const sign = (rawBody) =>
    crypto.createHmac("sha256", process.env.MOCK_WEBHOOK_SECRET).update(rawBody).digest("hex");

const verify = (rawBody, signature) => {
    if (typeof signature !== "string") return false;
    const expected = Buffer.from(sign(rawBody), "hex"); //FingerPrint we Calculated
    const given = Buffer.from(signature, "hex"); //FingerPrint that arrived
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
};

module.exports = { createOrder, sign, verify, mockAllowed };