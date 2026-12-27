import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixture = JSON.parse(readFileSync(".e2e/session.json", "utf8")) as {
  cookieName: string;
  token: string;
  revokedToken: string;
  expiredToken: string;
};
const baseURL = "http://localhost:3100";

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

  test("owner lands directly in the AI portfolio builder", async ({ page }) => {
    await page.goto("/owner");
    await expect(page).toHaveURL(/\/owner\/cms$/);
    await expect(page.getByRole("heading", { name: "Build your portfolio." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What should your portfolio feel like?" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Hide AI panel" })).toBeVisible();
    await page.getByRole("button", { name: "Hide AI panel" }).click();
    await expect(page.getByRole("button", { name: "Open AI tools" })).toBeVisible();
    await page.getByRole("button", { name: "Open AI tools" }).click();
    await expect(page.getByText("MorphFolio AI")).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    const mobileAiPanel = page.locator("#studio-ai-workspace");
    await expect(mobileAiPanel).toBeVisible();
    await expect(page.locator(".studio-ai-backdrop")).toBeHidden();
    const mobileLayout = await mobileAiPanel.evaluate((element) => ({
      position: getComputedStyle(element).position,
      aiTop: element.getBoundingClientRect().top,
      canvasTop: document.querySelector(".studio-canvas-workspace")?.getBoundingClientRect().top ?? 0
    }));
    expect(mobileLayout.position).not.toBe("fixed");
    expect(mobileLayout.aiTop).toBeLessThan(mobileLayout.canvasTop);
    await page.getByRole("button", { name: "Close AI tools", exact: true }).click();
    await expect(mobileAiPanel).toBeHidden();
    await expect(page.getByRole("button", { name: "Open AI tools" })).toBeVisible();
    await page.getByRole("button", { name: "Open AI tools" }).click();
    await expect(mobileAiPanel).toBeVisible();
    await expect(page.locator(".studio-ai-backdrop")).toBeHidden();
    await page.getByRole("button", { name: "Close AI tools", exact: true }).click();
    await page.getByRole("button", { name: "Open navigation menu" }).click();
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Studio", exact: true })).toBeVisible();
  });

  test("secondary workspace tools stay available without hiding the AI builder", async ({ page }) => {
    await page.goto("/owner/cms");
    const navigation = page.getByRole("navigation", { name: "Main navigation" });
    for (const label of ["Studio", "Projects", "Review", "Preview", "Publish"]) {
      await expect(navigation.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("link", { name: "Activity & diagnostics" })).toBeVisible();
  });

  test("reports page explains workspace status and includes publishing history", async ({ page }) => {
    await page.goto("/owner/activity");
    await expect(page.getByRole("heading", { name: "Reports and activity" })).toBeVisible();
    await expect(page.getByText("Workspace status", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Publishing history" })).toBeVisible();
    await expect(page.getByText("Technical details, retries, and generation history")).toBeVisible();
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
    const saved = await page.request.put("/api/owner/cms/profile", {
      headers: { Origin: baseURL, "Content-Type": "application/json" },
      data: {
        displayName: "E2E Owner",
        headline: "Building reliable software",
        biography: "A seeded profile used to verify authenticated CMS persistence.",
        location: "Test environment",
        contactEmail: "e2e-owner@example.test",
        availability: "open_to_collaboration"
      }
    });
    expect(saved.status()).toBe(200);
    await expect(saved.json()).resolves.toMatchObject({ profile: { displayName: "E2E Owner" } });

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
    const response = await page.request.put("/api/owner/cms/profile", {
      headers: { Origin: baseURL, "Content-Type": "application/json" },
      data: { displayName: "   ", unexpected: true }
    });
    expect(response.status()).toBe(400);
  });

  test("AI generation stops before provider calls when there are no portfolio projects", async ({ page }) => {
    const response = await page.request.post("/api/owner/portfolio/generate", {
      headers: { Origin: baseURL, "Content-Type": "application/json" },
      data: { audience: "general", facts: "I build software and automate reliable workflows." }
    });
    expect(response.status()).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ code: "portfolio_projects_required" });
  });

  test("publishing history fails clearly when no destination is configured", async ({ page }) => {
    const response = await page.request.get("/api/owner/publishing/deployments");
    expect(response.status()).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: "Connect a publishing destination first." });
  });
});
