/**
 * FILE: utils/emailService.js
 * SUMMARY: Sends the app's emails through SMTP (settings come from .env):
 *   password reset, "someone wants to connect", "request accepted", daily digest.
 * Each sender first checks the admin switches (master switch + its own).
 * All names and text go through esc() so nobody can inject HTML into an email.
 */
const nodemailer = require("nodemailer");
const AdminSettings = require("../models/adminSettings.model");
const validator = require("validator");

// Escape text before putting it inside HTML (stops fake links or tags in names)
const esc = (value) => validator.escape(String(value ?? ""));

// "Raj Kumar", without "undefined" when there is no last name
const fullName = (u) => [u.firstName, u.lastName].filter(Boolean).join(" ");

// SMTP port from .env as a number. Port 465 uses TLS from the start;
// other ports (like 587) upgrade with STARTTLS.
const smtpPort = Number(process.env.SMTP_PORT) || 587;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: process.env.SMTP_USER,
    // Google shows app passwords with spaces; they must be sent without
    pass: (process.env.SMTP_PASS || "").replace(/\s/g, ""),
  },
});

// One place that reads the admin switches (everything is ON if no record exists yet)
const getSettings = async () => (await AdminSettings.findOne()) || {};

// Master switch
const isEmailEnabled = async () => (await getSettings()).emailEnabled !== false;

// The two other switches only count when the master switch is on too
const isDailyDigestEnabled = async () => {
  const s = await getSettings();
  return s.emailEnabled !== false && s.dailyDigestEnabled !== false;
};
const isConnectionNotificationsEnabled = async () => {
  const s = await getSettings();
  return s.emailEnabled !== false && s.connectionNotificationsEnabled !== false;
};

const sendEmail = async ({ to, subject, html }) => {
  try {
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    console.log("Email sent: %s", info.messageId);
    return info;
  } catch (err) {
    console.error("Email send failed:", err.message);
    throw err;
  }
};

const sendPasswordResetEmail = async (email, firstName, resetUrl) => {
  if (!(await isEmailEnabled())) return;
  return sendEmail({
    to: email,
    subject: "MatchStack - Password Reset Request",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #e91e63;">MatchStack Password Reset</h2>
        <p>Hi ${esc(firstName)},</p>
        <p>We received a request to reset your password. Click the button below to reset it:</p>
        <a href="${resetUrl}" style="display: inline-block; padding: 12px 24px; background-color: #e91e63; color: white; text-decoration: none; border-radius: 5px; margin: 16px 0;">Reset Password</a>
        <p>This link will expire in 15 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
        <hr />
        <p style="color: #888; font-size: 12px;">MatchStack - Find your perfect dev match</p>
      </div>
    `,
  });
};

const sendConnectionRequestEmail = async (email, firstName, fromUser) => {
  if (!(await isConnectionNotificationsEnabled())) return;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  return sendEmail({
    to: email,
    subject: `MatchStack - ${fullName(fromUser)} wants to connect with you!`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #e91e63;">New Connection Request</h2>
        <p>Hi ${esc(firstName)},</p>
        <p><strong>${esc(fullName(fromUser))}</strong> has sent you a connection request on MatchStack!</p>
        <p>Log in to view the request and decide whether to connect.</p>
        <a href="${frontendUrl}/requests" style="display: inline-block; padding: 12px 24px; background-color: #e91e63; color: white; text-decoration: none; border-radius: 5px; margin: 16px 0;">View Requests</a>
        <hr />
        <p style="color: #888; font-size: 12px;">MatchStack - Find your perfect dev match</p>
      </div>
    `,
  });
};

const sendConnectionAcceptedEmail = async (email, firstName, acceptedBy) => {
  if (!(await isConnectionNotificationsEnabled())) return;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  return sendEmail({
    to: email,
    subject: `MatchStack - ${fullName(acceptedBy)} accepted your request!`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #4caf50;">Connection Accepted!</h2>
        <p>Hi ${esc(firstName)},</p>
        <p><strong>${esc(fullName(acceptedBy))}</strong> has accepted your connection request on MatchStack!</p>
        <p>You are now connected. Start a conversation!</p>
        <a href="${frontendUrl}/connections" style="display: inline-block; padding: 12px 24px; background-color: #4caf50; color: white; text-decoration: none; border-radius: 5px; margin: 16px 0;">View Connections</a>
        <hr />
        <p style="color: #888; font-size: 12px;">MatchStack - Find your perfect dev match</p>
      </div>
    `,
  });
};

const sendDailyDigestEmail = async (email, firstName, pendingCount, newMatches) => {
  if (!(await isDailyDigestEnabled())) return;
  const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
  const matchListHtml = newMatches.length
    ? newMatches.map((m) => `<li style="padding: 6px 0;"><strong>${esc(fullName(m))}</strong> - ${esc(m.about || "Dev looking for a match")}</li>`).join("")
    : "<li>No new matches today</li>";

  return sendEmail({
    to: email,
    subject: "MatchStack - Your Daily Digest",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #e91e63;">Daily Digest</h2>
        <p>Hi ${esc(firstName)},</p>
        <p>Here's your MatchStack summary for today:</p>

        <div style="background: #f5f5f5; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 4px 0;"><strong>Pending Requests:</strong> ${pendingCount}</p>
          <p style="margin: 4px 0;"><strong>New Matches Today:</strong> ${newMatches.length}</p>
        </div>

        ${newMatches.length ? `
        <h3>New Matches</h3>
        <ul style="list-style: none; padding: 0;">
          ${matchListHtml}
        </ul>
        ` : ""}

        <a href="${frontendUrl}/" style="display: inline-block; padding: 12px 24px; background-color: #e91e63; color: white; text-decoration: none; border-radius: 5px; margin: 16px 0;">Explore Devs</a>
        <hr />
        <p style="color: #888; font-size: 12px;">MatchStack - Find your perfect dev match</p>
      </div>
    `,
  });
};

const sendVerificationEmail = async (email, firstName, verifyUrl) => {
  return sendEmail({
    to: email,
    subject: "MatchStack - Email Verification",
    html: `
       <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #e91e63;">MatchStack Email Verification</h2>
        <p>Hi ${esc(firstName)},</p>
        <p>Please verify your email address by clicking the button below:</p>
        <a href="${esc(verifyUrl)}" style="display: inline-block; padding: 12px 24px; background-color: #e91e63; color: white; text-decoration: none; border-radius: 5px; margin: 16px 0;">Verify Email</a>
        <p>This link will expire in 15 minutes.</p>
        <p>If you didn't create this account, please ignore this email.</p>
        <hr />
        <p style="color: #888; font-size: 12px;">MatchStack - Find your perfect dev match</p>
      </div>
    `,
  });
};

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendConnectionRequestEmail,
  sendConnectionAcceptedEmail,
  sendDailyDigestEmail,
  isEmailEnabled,
  isDailyDigestEnabled,
  isConnectionNotificationsEnabled,
  sendVerificationEmail,
};
