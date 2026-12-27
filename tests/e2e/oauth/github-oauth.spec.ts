import { expect, test } from "@playwright/test";

const stateCookieName = "morphfolio_github_oauth_state";
const sessionCookieName = "morphfolio_owner_session";

test.describe("GitHub OAuth callback", () => {
  test("first successful owner login provisions a workspace and database session", async ({ request, page }) => {
    const start = await request.get("/api/auth/github", { maxRedirects: 0 });
    expect(start.status()).toBe(307);

    const authorizationUrl = new URL(start.headers().location);
    expect(authorizationUrl.origin).toBe("https://github.com");
    expect(authorizationUrl.pathname).toBe("/login/oauth/authorize");
    expect(authorizationUrl.searchParams.get("client_id")).toBe("morphfolio-e2e-client");
    expect(authorizationUrl.searchParams.get("scope")).toBe("read:user");
    expect(authorizationUrl.searchParams.get("redirect_uri")).toBe("http://localhost:3101/api/auth/github/callback");

    const state = authorizationUrl.searchParams.get("state");
    expect(state).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const stateCookie = (await request.storageState()).cookies.find((cookie) => cookie.name === stateCookieName);
    expect(stateCookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/api/auth/github/callback" });
    expect(stateCookie?.value).toBe(state);

    const callback = await request.get(`/api/auth/github/callback?code=valid-code&state=${encodeURIComponent(state!)}`, {
      maxRedirects: 0
    });
    expect(callback.status()).toBe(307);
    expect(callback.headers().location).toBe("http://localhost:3101/owner/cms");

    const sessionCookie = (await request.storageState()).cookies.find((cookie) => cookie.name === sessionCookieName);
    expect(sessionCookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(sessionCookie?.value).toBeTruthy();
    expect(sessionCookie?.value).not.toContain("e2e-first-login");

    // The request fixture has its own cookie jar; transfer the authenticated
    // session explicitly before testing navigation in the browser context.
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto("/owner");
    await expect(page).toHaveURL(/\/owner\/cms$/);

    const builder = await request.get("/owner/cms");
    expect(builder.status()).toBe(200);
    const workspaceHtml = await builder.text();
    expect(workspaceHtml).toContain("Build your portfolio.");
    expect(workspaceHtml).toContain("Studio");
  });

  test("callback rejects an OAuth state mismatch and clears the state cookie", async ({ request }) => {
    const start = await request.get("/api/auth/github", { maxRedirects: 0 });
    expect(start.status()).toBe(307);

    const callback = await request.get("/api/auth/github/callback?code=valid-code&state=attacker-state", {
      maxRedirects: 0
    });
    expect(callback.status()).toBe(307);
    expect(callback.headers().location).toContain("/sign-in?error=github-auth-invalid-state");
    expect((await request.storageState()).cookies.some((cookie) => cookie.name === sessionCookieName)).toBe(false);
  });

  test("callback rejects a GitHub identity that is not the configured owner", async ({ request }) => {
    const start = await request.get("/api/auth/github", { maxRedirects: 0 });
    const state = new URL(start.headers().location).searchParams.get("state");
    expect(state).toBeTruthy();

    const callback = await request.get(`/api/auth/github/callback?code=wrong-owner&state=${encodeURIComponent(state!)}`, {
      maxRedirects: 0
    });
    expect(callback.status()).toBe(307);
    expect(callback.headers().location).toContain("/sign-in?error=github-account-not-authorized");
    expect((await request.storageState()).cookies.some((cookie) => cookie.name === sessionCookieName)).toBe(false);
  });

  test("callback fails closed when GitHub rejects the authorization code", async ({ request }) => {
    const start = await request.get("/api/auth/github", { maxRedirects: 0 });
    const state = new URL(start.headers().location).searchParams.get("state");
    expect(state).toBeTruthy();

    const callback = await request.get(`/api/auth/github/callback?code=token-failure&state=${encodeURIComponent(state!)}`, {
      maxRedirects: 0
    });
    expect(callback.status()).toBe(307);
    expect(callback.headers().location).toContain("/sign-in?error=github-auth-failed");
    expect((await request.storageState()).cookies.some((cookie) => cookie.name === sessionCookieName)).toBe(false);
  });
});