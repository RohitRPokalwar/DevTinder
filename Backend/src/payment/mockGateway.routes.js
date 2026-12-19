// FILE: payment/mockGateway.routes.js
// The FAKE payment gateway's endpoints. The checkout page (/mock-pay/:orderId in the
// frontend) uses them. A real gateway has its own hosted page and does not know our
// users, so these routes need no login. The order id is random (unguessable) and
// is the only key.
//   GET  /mock-gateway/orders/:orderId        order details for the checkout page
//   POST /mock-gateway/orders/:orderId/pay    "customer paid"  -> signed webhook "payment.paid"
//   POST /mock-gateway/orders/:orderId/fail   "payment failed" -> signed webhook "payment.failed"
// Every route answers 404 when the fake gateway is switched off (production).

const express = require("express");
const crypto = require("crypto");
const MockOrder = require("./mockOrder.model");
const { sign, mockAllowed } = require("./provider");

const mockGatewayRouter = express.Router();
mockGatewayRouter.use("/mock-gateway", (req, res, next) => {
    if (!mockAllowed()) return res.status(404).send("ERROR : Route not found");
    next();
});

const sendWebhook = async (order, event) => {
    const payload = {
        event,
        orderId: order.orderId,
        paymentId: "mock_pay_" + crypto.randomBytes(8).toString("hex"),
        amount: order.amount,
        currency: order.currency,
    };
    const rawBody = JSON.stringify(payload);
    try {
        const res = await fetch(order.notifyUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Signature": sign(rawBody),
            },
            body: rawBody,
            signal: AbortSignal.timeout(8000),
        });
        // fetch does NOT throw on 404/400/500, so report those ourselves
        if (!res.ok) console.error("Mock gateway: webhook answered", res.status);
    } catch (err) {
        console.error("Mock Gateway: Webhook call failed :", err.message);
    }
};

const findOrder = async (req) => {
    const { orderId } = req.params;
    if (typeof orderId !== "string") return null;
    return MockOrder.findOne({ orderId });
};

mockGatewayRouter.get("/mock-gateway/orders/:orderId", async (req, res) => {
    try {
        const order = await findOrder(req);
        if (!order) return res.status(404).send("ERROR : Order not found");
        res.json({                                     // only what the page needs
            orderId: order.orderId,
            amount: order.amount,
            currency: order.currency,
            status: order.status,
        });
    } catch (err) {
        res.status(400).send("ERROR : " + err.message);
    }
})

// "pay" and "fail" do the same work with a different result, so one maker builds both.

const finish = (status, event) => async (req, res) => {
    try {
        const order = await findOrder(req);
        if (!order) return res.status(404).send("ERROR : Order not found");
        if (order.status !== "created") {              // already paid or failed: refuse a second try
            return res.status(400).send("ERROR : Order is already " + order.status);
        }
        order.status = status;                         // remember the result in the gateway's books
        await order.save();
        await sendWebhook(order, event);               // then tell our backend
        res.json({ status });
    } catch (err) {
        res.status(400).send("ERROR : " + err.message);
    }
};

mockGatewayRouter.post("/mock-gateway/orders/:orderId/pay" , finish("paid" , "payment.paid"));
mockGatewayRouter.post("/mock-gateway/orders/:orderId/fail" , finish("failed" , "payment.failed"));

module.exports=mockGatewayRouter;