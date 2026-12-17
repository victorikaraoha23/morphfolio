import type { Metadata, Viewport } from "next";
import Script from "next/script";

import "@vercel/analytics/next";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

import "./globals.css";
import { getLocale } from "@/lib/i18n";

const themeInitialization = `(() => {
  try {
    const savedTheme = window.localStorage.getItem("morphfolio-theme");
    const theme = savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    document.documentElement.dataset.theme = theme;
  } catch {
    document.documentElement.dataset.theme = "light";
  }
})();`;

export const metadata: Metadata = {
  metadataBase: new URL("https://morphfolio.vercel.app"),
  title: {
    default: "MorphFolio — A portfolio CMS for developers",
    template: "%s | MorphFolio"
  },
  description:
    "Keep your developer portfolio current with GitHub-aware project management, AI-assisted content editing, and a focused portfolio workspace.",
  applicationName: "MorphFolio",
  openGraph: {
    type: "website",
    title: "MorphFolio — A portfolio CMS for developers",
    description:
      "A focused workspace to manage your developer portfolio, review GitHub project context, and prepare a standalone portfolio website.",
    siteName: "MorphFolio"
  },
  twitter: {
    card: "summary_large_image",
    title: "MorphFolio — A portfolio CMS for developers",
    description:
      "Manage your portfolio content, review GitHub project context, and prepare a standalone portfolio website."
  },
  robots: { index: true, follow: true }
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F7F6F2" },
    { media: "(prefers-color-scheme: dark)", color: "#121210" }
  ],
  colorScheme: "light dark"
};

export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  return (
    <html lang={locale} suppressHydrationWarning>
      <body>
        <Script id="morphfolio-theme-init" strategy="beforeInteractive">
          {themeInitialization}
        </Script>
        {children}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
