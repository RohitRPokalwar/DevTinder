/**
 * FILE: routes/public.routes.js
 * SUMMARY: One PUBLIC route (no login) for the home page:
 *   GET /public/home   the Premium price, how many developers joined, and the most common skills.
 * No names, emails or photos are sent, only totals. The answer is kept for 5 minutes so a busy
 * home page does not hit the database every time.
 */
const express = require("express");
const UserMatchStack = require("../models/user.model");
const PLANS = require("../config/plans");

const publicRouter = express.Router();

let cache = null;          // { at: time in ms, data: {...} }
const KEEP_MS = 5 * 60 * 1000;

publicRouter.get("/public/home", async (req, res) => {
    try {
        if (cache && Date.now() - cache.at < KEEP_MS) return res.json(cache.data);

        const plan = PLANS.premium_30;
        const [developers, skills] = await Promise.all([
            UserMatchStack.countDocuments({}),
            UserMatchStack.aggregate([
                { $unwind: "$skills" },
                { $group: { _id: { $toLower: "$skills" }, name: { $first: "$skills" }, people: { $sum: 1 } } },
                { $sort: { people: -1, _id: 1 } },
                { $limit: 8 },
                { $project: { _id: 0, name: 1, people: 1 } },
            ]),
        ]);

        const data = {
            developers,
            topSkills: skills,
            premium: { rupees: plan.amount / 100, days: plan.days },
        };
        cache = { at: Date.now(), data };
        res.json(data);
    } catch (err) {
        res.status(500).send("ERROR : Could not load the home page numbers");
    }
});

module.exports = publicRouter;
