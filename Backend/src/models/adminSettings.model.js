/**
 * FILE: models/adminSettings.model.js
 * SUMMARY: Admin on/off switches for emails. Only ONE record exists for the
 * whole app (not one per user).
 *   emailEnabled                   -> master switch, turns off all emails
 *   dailyDigestEnabled             -> the 9 AM summary email
 *   connectionNotificationsEnabled -> "new request" and "accepted" emails
 * All default to true. Edited from the Admin Panel (routes/admin.js) and
 * checked before sending in utils/emailService.js.
 */
const mongoose = require("mongoose");

const adminSettingsSchema = new mongoose.Schema(
  {
    emailEnabled: {
      type: Boolean,
      default: true,
    },
    dailyDigestEnabled: {
      type: Boolean,
      default: true,
    },
    connectionNotificationsEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AdminSettings", adminSettingsSchema);
