/**
 * FILE: models/report.model.js
 * SUMMARY: One record = "reporterId reported reportedId for a reason".
 * Admins read open reports in the Admin Panel and mark them reviewed.
 * A person can have only ONE open report against the same user (checked in the route).
 */
const mongoose = require("mongoose");

const reportSchema = new mongoose.Schema(
  {
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserMatchStack",
      required: true,
    },
    reportedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserMatchStack",
      required: true,
    },
    reason: {
      type: String,
      required: true,
      enum: {
        values: ["spam", "fake", "harassment", "inappropriate", "other"],
        message: "{VALUE} is not a valid reason",
      },
    },
    details: {
      type: String,
      trim: true,
      maxLength: 300,
    },
    status: {
      type: String,
      enum: ["open", "reviewed"],
      default: "open",
    },
  },
  { timestamps: true }
);

// Admin list: open reports, newest first
reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ reporterId: 1, reportedId: 1, status: 1 });

module.exports = mongoose.model("Report", reportSchema);
