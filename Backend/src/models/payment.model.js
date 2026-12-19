// FILE: models/payment.model.js
// One record = one attempt to buy a plan.
// It is created when the user starts checkout (status "created") and it is changed
// ONLY by the signed webhook (to "paid" or "failed"). The browser can never mark
// a payment as paid.
// It is also the proof that stops a repeated webhook from giving premium twice.
const mongoose = require("mongoose");   // the library that talks to MongoDB

const paymentSchema = new mongoose.Schema(   // the shape of one payment record
  {
    userId: {                                  // WHO is buying
      type: mongoose.Schema.Types.ObjectId,    // a MongoDB id
      ref: "UserMatchStack",                    // it points to the user collection
      required: true,                          // a payment without a user is not allowed
    },
    orderId: {                                 // the id the gateway gave us for this order
      type: String,
      required: true,
    },
    paymentId: {                               // the id of the successful payment (set by the webhook)
      type: String,                            // empty until the payment is confirmed
    },
    plan: {                                    // which plan: a key of config/plans.js
      type: String,
      required: true,
    },
    amount: {                                  // price in paise, copied from the plan table
      type: Number,                            // when the order is made. The webhook amount
      required: true,                          // must equal this number.
    },
    currency: {
      type: String,
      default: "INR",                          // if nothing is given, it is rupees
    },
    status: {
      type: String,
      enum: ["created", "paid", "failed"],     // only these three words are allowed
      default: "created",                      // every new payment starts as "created"
    },
    paidAt: {                                  // the time the payment was confirmed
      type: Date,
    },
  },
  { timestamps: true }                         // MongoDB adds createdAt and updatedAt by itself
);

// One order id can exist only once (so one order = one record).
paymentSchema.index({ orderId: 1 }, { unique: true });
// One payment id can exist only once. "sparse" = records WITHOUT a paymentId are ignored
// by this rule (many records are still waiting and have no paymentId yet).
paymentSchema.index({ paymentId: 1 }, { unique: true, sparse: true });
// Makes "show my payments, newest first" fast.
paymentSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Payment", paymentSchema);   // the collection is called "payments"
