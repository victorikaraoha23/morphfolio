import "server-only";

import { Receiver } from "@upstash/qstash";
import { z } from "zod";

const dispatchPayloadSchema = z.object({ workspaceId: z.string().uuid().optional() }).strict();
export type GitHubJobDispatchPayload = z.infer<typeof dispatchPayloadSchema>;

/** Verify QStash's signed raw request before parsing or executing its payload. */
export async function verifyGitHubJobDispatch(request: Request): Promise<GitHubJobDispatchPayload | null> {
  const signature = request.headers.get("upstash-signature");
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;

  if (!signature || !currentSigningKey || !nextSigningKey) return null;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) return null;
  const expectedUrl = new URL("/api/internal/github/worker", appUrl).toString();
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 4_096) return null;
  const body = await request.text();
  if (body.length > 4_096) return null;
  try {
    const receiver = new Receiver({ currentSigningKey, nextSigningKey, devMode: false });
    const valid = await receiver.verify({ body, signature, url: expectedUrl });
    if (!valid) return null;
    const parsedBody: unknown = JSON.parse(body);
    const parsed = dispatchPayloadSchema.safeParse(parsedBody);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}


const portfolioGenerationDispatchSchema = z.object({ jobId: z.string().uuid() }).strict();
export type PortfolioGenerationDispatchPayload = z.infer<typeof portfolioGenerationDispatchSchema>;

/** Verify a signed QStash delivery for one portfolio-generation job. */
export async function verifyPortfolioGenerationDispatch(request: Request): Promise<PortfolioGenerationDispatchPayload | null> {
  const signature = request.headers.get("upstash-signature");
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!signature || !currentSigningKey || !nextSigningKey) return null;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!appUrl) return null;
  let expectedUrl: string;
  try {
    expectedUrl = new URL("/api/internal/portfolio-generation/worker", appUrl).toString();
  } catch {
    return null;
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 4_096) return null;
  const body = await request.text();
  if (body.length > 4_096) return null;

  try {
    const receiver = new Receiver({ currentSigningKey, nextSigningKey, devMode: false });
    const valid = await receiver.verify({ body, signature, url: expectedUrl });
    if (!valid) return null;
    const parsed = portfolioGenerationDispatchSchema.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
