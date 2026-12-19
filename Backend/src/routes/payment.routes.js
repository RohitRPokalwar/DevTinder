// FILE: routes/payment.routes.js
// Buying premium (the webhook that really switches premium on is in payment/webhook.js).
//   POST /payment/create-order   start checkout for a plan   (login needed)
//   GET  /payment/status         my premium state            (login needed)
// The browser sends only a plan NAME. The price always comes from config/plans.js.
const express = require("express");
const paymentRouter = express.Router();
const { userAuth } = require("../middlewares/auth.middleware");   // checks the login cookie, fills req.user
const PLANS = require("../config/plans");
const Payment = require("../models/payment.model");
const provider = require("../payment/provider");
const { FREE_SWIPES_PER_DAY, isPremiumNow, swipesLeftToday } = require("../utils/swipeLimit");

paymentRouter.post("/payment/create-order", userAuth, async (req, res) => {
  try {
    const { plan } = req.body || {};       // "|| {}" keeps this safe when no body was sent
    // The plan must be plain text AND one of OUR plan names.
    // Object.hasOwn refuses tricks like "__proto__" or "constructor".
    if (typeof plan !== "string" || !Object.hasOwn(PLANS, plan)) {
      throw new Error("Unknown plan");
    }
    const chosen = PLANS[plan];            // the price comes from HERE, never from req.body

    // Ask the gateway to create an order for that amount
    const { orderId } = await provider.createOrder({
      amount: chosen.amount,
      currency: chosen.currency,
    });

    // Our own record. Status starts as "created"; only the webhook can change it.
    await Payment.create({
      userId: req.user._id,
      orderId,
      plan,
      amount: chosen.amount,
      currency: chosen.currency,
    });

    res.json({                             // the browser needs the id to open the checkout page
      orderId,
      amount: chosen.amount,
      currency: chosen.currency,
      label: chosen.label,
    });
  } catch (err) {
    res.status(400).send("ERROR : " + err.message);
  }
});

paymentRouter.get("/payment/status" , userAuth , async(req , res)=>{
    try{
        const user=req.user;
        const payments=await Payment.find({userId:user._id})
        .sort({createdAt:-1})
        .limit(10)
        .select("plan amount currency status paidAt createdAt -_id");
        res.json({
            isPremium:isPremiumNow(user),
            premiumUntil:user.premiumUntil || null,
            freeSwipesPerDay:FREE_SWIPES_PER_DAY,
            swipesLeftToday:isPremiumNow(user) ? null : swipesLeftToday(user),
            plans:Object.entries(PLANS).map(([key , p])=>({
                key , label:p.label, days:p.days , amount:p.amount, currency:p.currency
            })),
            payments,
        });
    }catch(err){
        res.status(400).send("ERROR : " + err.message);
    }
})

module.exports=paymentRouter;