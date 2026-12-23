import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixture = JSON.parse(readFileSync(".e2e/session.json", "utf8")) as {
  cookieName: string;
  token: string;
  revokedToken: string;
  expiredToken: string;
};
const baseURL = "http://127.0.0.1:3100";

test.describe("authenticated owner workspace", () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([{
      name: fixture.cookieName,
      value: fixture.token,
      url: baseURL,
      httpOnly: true,
      sameSite: "Lax"
    }]);
  });

  test("owner can open the real dashboard with a database-backed session", async ({ page }) => {
    await page.goto("/owner");
    await expect(page.getByRole("heading", { name: "Let's get your portfolio out there." })).toBeVisible();
    await expect(page.getByText("Setup progress")).toBeVisible();
    await expect(page.getByRole("navigation")).toBeVisible();
  });

  test("revoked and expired database sessions cannot access owner APIs", async ({ page, context }) => {
    for (const token of [fixture.revokedToken, fixture.expiredToken]) {
      await context.clearCookies();
      await context.addCookies([{
        name: fixture.cookieName,
        value: token,
        url: baseURL,
        httpOnly: true,
        sameSite: "Lax"
      }]);
      const response = await page.request.get("/api/github/repositories");
      expect(response.status()).toBe(401);
    }
  });

  test("repository inventory is authenticated and scoped to the owner's workspace", async ({ page }) => {
    const response = await page.request.get("/api/github/repositories");
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.connected).toBe(true);
    expect(body.installation.accountLogin).toBe("e2e-owner");
    expect(body.repositories.map((repository: { fullName: string }) => repository.fullName)).toEqual([
      "e2e-owner/sample-project"
    ]);
    expect(JSON.stringify(body)).not.toContain("foreign-owner/private-fixture");
  });

  test("owner can save and retrieve CMS profile data through the real API", async ({ page }) => {
    await page.goto("/owner");
    const profileInput = {
      displayName: "E2E Owner",
      headline: "Building reliable software",
      biography: "A seeded profile used to verify authenticated CMS persistence.",
      location: "Test environment",
      contactEmail: "e2e-owner@example.test",
      availability: "open_to_collaboration"
    };
    const saved = await page.evaluate(async (data) => {
      const response = await fetch("/api/owner/cms/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      return { status: response.status, body: await response.json() };
    }, profileInput);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ profile: { displayName: "E2E Owner" } });

    const fetched = await page.request.get("/api/owner/cms/profile");
    expect(fetched.status()).toBe(200);
    await expect(fetched.json()).resolves.toMatchObject({
      profile: {
        displayName: "E2E Owner",
        headline: "Building reliable software",
        contactEmail: "e2e-owner@example.test"
      }
    });
  });

  test("CMS mutations reject cross-origin requests", async ({ page }) => {
    const response = await page.request.put("/api/owner/cms/profile", {
      headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
      data: { displayName: "Attacker" }
    });
    expect(response.status()).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: "Request origin was not accepted." });
  });

  test("invalid CMS profile data is rejected without a write", async ({ page }) => {
    await page.goto("/owner");
    const response = await page.evaluate(async () => {
      const result = await fetch("/api/owner/cms/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: "   ", unexpected: true })
      });
      return result.status;
    });
    expect(response).toBe(400);
  });

  test("AI generation stops before provider calls when there are no portfolio projects", async ({ page }) => {
    await page.goto("/owner");
    const response = await page.evaluate(async () => {
      const result = await fetch("/api/owner/portfolio/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audience: "Hiring managers", facts: "I build software and automate reliable workflows." })
      });
      return { status: result.status, body: await result.json() };
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "portfolio_projects_required" });
  });

  test("publishing history fails clearly when no destination is configured", async ({ page }) => {
    const response = await page.request.get("/api/owner/publishing/deployments");
    expect(response.status()).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: "Connect a publishing destination first." });
  });
});
