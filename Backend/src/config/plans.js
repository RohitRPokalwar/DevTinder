// FILE: config/plans.js
// This is the PRICE LIST. It is the only place where prices live.
// The browser only sends a plan NAME (like "premium_30"). It never sends an amount,
// so nobody can ask for "premium for 1 paisa".

// Money is stored in the smallest unit (paise), never as 99.5 rupees, to avoid
// rounding errors: Rs 99 = 9900 paise.
const PLANS = {
  premium_30: {                         // the plan's key (its name)
    label: "Premium - 30 days",         // text shown to the user
    days: 30,                           // how long premium lasts after paying
    amount: 9900,                       // price in paise (Rs 99)
    currency: "INR",                    // Indian rupees
  },
};

module.exports = PLANS;                 // other files do: const PLANS = require("../config/plans")
