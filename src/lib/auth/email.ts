import "server-only";

import { createHash, randomBytes } from "node:crypto";

export function normalizeOwnerEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function createLoginToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashLoginToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export async function sendOwnerLoginEmail(email: string, verificationUrl: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.MORPHFOLIO_EMAIL_FROM?.trim();
  if (!apiKey || !from) throw new Error("Email delivery is not configured.");

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Your MorphFolio sign-in link",
      text: `Use this secure link to sign in to your MorphFolio owner dashboard. It expires in 10 minutes and can only be used once.\n\n${verificationUrl}\n\nIf you did not request this email, ignore this message.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#161614"><p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#B00C5C;font-weight:700">MorphFolio · Owner access</p><h1 style="font-size:26px;letter-spacing:-1px">Sign in to your dashboard</h1><p style="line-height:1.6;color:#5A5854">Use the secure link below to access your private owner workspace. This link expires in 10 minutes and can only be used once.</p><p style="margin:28px 0"><a href="${verificationUrl}" style="display:inline-block;background:#DF1377;color:#fff;text-decoration:none;padding:13px 22px;border-radius:999px;font-weight:700">Sign in to MorphFolio</a></p><p style="font-size:12px;color:#777">If you did not request this email, you can safely ignore it.</p></div>`
    })
  });
  if (!response.ok) throw new Error("Email provider rejected the sign-in message.");
}
