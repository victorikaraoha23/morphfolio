import { test, expect } from "@playwright/test";
import { renderFolioEditorial } from "../../src/lib/templates/folio-editorial";

const snapshot = {
  schemaVersion: 1,
  locale: "en",
  portfolio: { name: "Browser QA", slug: "browser-qa" },
  profile: {
    displayName: "Ari Morgan", headline: "Product designer and engineer",
    biography: "I build useful, accessible software.", location: "London",
    avatarUrl: null, contactEmail: null, availability: null
  },
  projects: [], experiences: [], educations: [], skills: [], socialLinks: [], pages: [],
  design: {
    title: "Ari Morgan — Portfolio",
    description: "Selected work and experience.",
    pages: [{
      slug: "home", title: "Home", description: "Introduction",
      markup: '<header><a href="#work">Work</a></header><main id="main"><section><p>Independent practice</p><h1>Ari Morgan</h1><p>Product designer and engineer</p></section><section id="work"><h2>Selected work</h2><p>I build useful, accessible software.</p></section></main>'
    }],
    css: ":root{font-family:system-ui;color:#161616;background:#f7f6f2}body{margin:0}main{max-width:70rem;margin:auto;padding:clamp(1rem,5vw,4rem)}h1{font-size:clamp(2.5rem,8vw,6rem)}",
    missingInformation: []
  }
};

test("AI-authored static output renders in Chromium at mobile and desktop widths", async ({ page }) => {
  const rendered = renderFolioEditorial(snapshot as never);
  const html = rendered.files["index.html"];
  const runtimeErrors: string[] = [];
  page.on("pageerror", (error) => runtimeErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") runtimeErrors.push(message.text());
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(html, { waitUntil: "load" });
  await expect(page).toHaveTitle("Ari Morgan — Portfolio");
  await expect(page.locator("main h1")).toHaveText("Ari Morgan");
  await expect(page.locator('a[href="#work"]')).toBeVisible();
  const mobileWidth = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(mobileWidth.content).toBeLessThanOrEqual(mobileWidth.viewport);

  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopWidth = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(desktopWidth.content).toBeLessThanOrEqual(desktopWidth.viewport);
  expect(runtimeErrors).toEqual([]);
});
