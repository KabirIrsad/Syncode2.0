import nodemailer from "nodemailer";
import env from "../config/env.js";

export const isMailerConfigured = () => Boolean(env.smtp.host);

let transporter = null;

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.secure, // true for port 465, false for 587 (STARTTLS)
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
};

export const sendOTPEmail = async (email, otp, expiryMinutes) => {
  const text = `Your Syncode sign-in code is ${otp}. It expires in ${expiryMinutes} minutes. If you did not request this code, you can ignore this email.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 420px; margin: 0 auto; color: #111827;">
      <h2 style="margin-bottom: 4px;">Syncode</h2>
      <p>Use this code to sign in:</p>
      <p style="font-size: 32px; letter-spacing: 8px; font-weight: bold; margin: 16px 0;">${otp}</p>
      <p style="color: #6b7280; font-size: 14px;">This code expires in ${expiryMinutes} minutes. If you did not request it, you can ignore this email.</p>
    </div>`;

  await getTransporter().sendMail({
    from: env.smtp.from,
    to: email,
    subject: `${otp} is your Syncode sign-in code`,
    text,
    html,
  });
};

// Checks the SMTP connection at startup so configuration problems show up early.
export const verifyMailer = async () => {
  if (!isMailerConfigured()) {
    console.warn("[auth-service] SMTP is not configured. Email OTP sign-in will not work until SMTP_HOST is set.");
    return;
  }
  try {
    await getTransporter().verify();
    console.log("[auth-service] SMTP connection verified");
  } catch (error) {
    console.warn(`[auth-service] SMTP verification failed: ${error.message}`);
  }
};
