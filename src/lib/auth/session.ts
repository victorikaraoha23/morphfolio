import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";
import {
  getDatabaseOwnerSession,
  revokeDatabaseOwnerSession
} from "@/lib/auth/database-session";

export const SESSION_COOKIE = "morphfolio_owner_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const sessionSchema = z.object({
  githubUserId: z.string().regex(/^[0-9]+$/),
  login: z.string().min(1).max(39),
  email: z.string().email().max(320),
  avatarUrl: z.string().url().optional(),
  workspaceId: z.string().uuid().optional(),
  expiresAt: z.number().int().positive()
});

export type OwnerSession = z.infer<typeof sessionSchema>;

export function shouldUseDatabaseOwnerSessions(): boolean {
  // Production always uses revocable, workspace-aware database sessions.
  // The opt-in flag remains available for isolated preview environments.
  return process.env.NODE_ENV === "production" ||
    process.env.MORPHFOLIO_DATABASE_SESSIONS_ENABLED === "true";
}

function encryptionKey(): Buffer {
  const secret = process.env.MORPHFOLIO_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("MORPHFOLIO_SESSION_SECRET must contain at least 32 characters.");
  }
  return createHash("sha256").update(secret, "utf8").digest();
}

export function sealOwnerSession(input: Omit<OwnerSession, "expiresAt">): string {
  const session = sessionSchema.parse({
    ...input,
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
  });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(session), "utf8"),
    cipher.final()
  ]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function openOwnerSession(value: string): OwnerSession | null {
  try {
    const [ivPart, tagPart, ciphertextPart, extra] = value.split(".");
    if (!ivPart || !tagPart || !ciphertextPart || extra) return null;
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertextPart, "base64url")),
      decipher.final()
    ]).toString("utf8");
    const parsed = sessionSchema.safeParse(JSON.parse(plaintext));
    if (!parsed.success || parsed.data.expiresAt <= Math.floor(Date.now() / 1000)) return null;
    return parsed.data;
  } catch {
    return null;
  }
}

export async function getOwnerSession(): Promise<OwnerSession | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(SESSION_COOKIE)?.value;
  if (!value) return null;

  let session: OwnerSession | null;
  if (shouldUseDatabaseOwnerSessions()) {
    session = await getDatabaseOwnerSession(value);
  } else {
    session = openOwnerSession(value);
  }

  if (!session || !Number.isSafeInteger(Number(session.githubUserId))) return null;
  const configuredEmail = process.env.MORPHFOLIO_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(
    configuredEmail &&
    session.email === configuredEmail &&
    isConfiguredOwner(Number(session.githubUserId), session.login)
  ) ? session : null;
}

export function setOwnerSessionCookie(response: import("next/server").NextResponse, value: string): void {
  response.cookies.set(SESSION_COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });
}

export async function clearOwnerSessionCookie(
  response: import("next/server").NextResponse,
  token?: string
): Promise<void> {
  if (shouldUseDatabaseOwnerSessions() && token) {
    await revokeDatabaseOwnerSession(token);
  }
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0
  });
}

export function isConfiguredOwner(githubUserId: number, login: string): boolean {
  const configuredId = process.env.MORPHFOLIO_OWNER_GITHUB_ID?.trim();
  const configuredLogin = process.env.MORPHFOLIO_OWNER_GITHUB_LOGIN?.trim().toLowerCase();
  return Boolean(
    configuredId &&
    /^[0-9]+$/.test(configuredId) &&
    String(githubUserId) === configuredId &&
    (!configuredLogin || login.toLowerCase() === configuredLogin)
  );
}
