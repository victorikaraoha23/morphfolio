import { expect, test } from "@playwright/test";

test.describe("public website", () => {
  test("homepage explains the product and exposes the main navigation", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle(/MorphFolio/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Your work deserves");
    await expect(page.getByRole("navigation", { name: "Main navigation" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Sign in/ }).first()).toHaveAttribute("href", "/sign-in");
    await expect(page.getByRole("heading", { name: /From a clear brief to a website that feels like yours/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Publish with GitHub Pages/ })).toBeVisible();
  });

  test("primary navigation anchors resolve to real page sections", async ({ page }) => {
    await page.goto("/");

    await page.getByRole("link", { name: "Features" }).click();
    await expect(page).toHaveURL(/#features$/);
    await expect(page.locator("#features")).toBeVisible();

    await page.getByRole("link", { name: "FAQ" }).click();
    await expect(page).toHaveURL(/#faq$/);
    await expect(page.locator("#faq")).toBeVisible();
  });

  test("homepage remains usable at a narrow mobile viewport", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /Sign in/ }).first()).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth
    }));
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  });
});

test.describe("authentication boundaries", () => {
  test("sign-in page presents the GitHub authentication path", async ({ page }) => {
    await page.goto("/sign-in");

    await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
    await expect(page.getByRole("link", { name: /Continue with GitHub/ })).toHaveAttribute("href", "/api/auth/github");
    await expect(page.getByText(/Only the authorized owner account can access this workspace/)).toBeVisible();
  });

  test("unauthenticated owner navigation redirects to sign-in", async ({ page }) => {
    await page.goto("/owner");

    await expect(page).toHaveURL(/\/sign-in$/);
    await expect(page.getByRole("heading", { name: "Welcome back." })).toBeVisible();
  });

  test("malformed owner session cookies do not grant workspace access", async ({ page, context }) => {
    await context.addCookies([{
      name: "morphfolio_owner_session",
      value: "not-a-valid-session",
      url: "http://localhost:3100",
      httpOnly: true,
      sameSite: "Lax"
    }]);

    const response = await page.request.get("/api/github/repositories");
    expect(response.status()).toBe(401);
    const body = await response.json();
    expect(body.error).toMatch(/Authentication required/i);

    await page.goto("/owner");
    await expect(page).toHaveURL(/\/sign-in$/);
  });

  test("GitHub OAuth fails closed with a clear message when not configured", async ({ page }) => {
    await page.goto("/api/auth/github");

    await expect(page).toHaveURL(/\/sign-in\?error=oauth-not-configured$/);
    await expect(page.locator("p[role='alert']")).toContainText(/authentication is not configured/i);
  });

  test("logout rejects cross-origin requests", async ({ request }) => {
    const response = await request.post("/api/auth/logout", {
      headers: { origin: "https://attacker.example" }
    });
    expect(response.status()).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: "Request origin was not accepted."
    });
  });
});