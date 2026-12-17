/**
 * FILE: routes/admin.routes.js
 * SUMMARY: Admin-only routes (all start with /api, need an admin login):
 *   GET /admin/settings   read the email on/off switches
 *   PUT /admin/settings   change them (only 3 true/false fields are accepted)
 * There is ONE settings record for the whole app. The Admin Panel screen uses this,
 * and utils/emailService.js checks the switches before sending any email.
 */
const express = require("express");
const adminRouter = express.Router();
const { adminAuth } = require("../middlewares/adminAuth.middleware");
const AdminSettings = require("../models/adminSettings.model");

adminRouter.get("/admin/settings", adminAuth, async (req, res) => {
  try {
    let settings = await AdminSettings.findOne();
    if (!settings) {
      settings = await AdminSettings.create({});
    }
    res.json(settings);
  } catch (err) {
    console.error("admin settings read error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

adminRouter.put("/admin/settings", adminAuth, async (req, res) => {
  try {
    // Only these three on/off switches can be changed, and each must be true or false
    const allowedFields = [
      "emailEnabled",
      "dailyDigestEnabled",
      "connectionNotificationsEnabled",
    ];
    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        if (typeof req.body[field] !== "boolean") {
          return res.status(400).send(`ERROR: ${field} must be true or false`);
        }
        updates[field] = req.body[field];
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).send("ERROR: No settings to update");
    }

    // One step: update the single settings record, or create it if it is missing
    const settings = await AdminSettings.findOneAndUpdate(
      {},
      { $set: updates },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({ message: "Settings updated", settings });
  } catch (err) {
    console.error("admin settings update error:", err.message);
    res.status(500).send("ERROR: Something went wrong");
  }
});

module.exports = adminRouter;
