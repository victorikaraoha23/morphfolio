import type { Metadata, Viewport } from "next";
import Script from "next/script";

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
    default: "MorphFolio — The AI portfolio builder",
    template: "%s | MorphFolio"
  },
  description:
    "Create an original portfolio website with AI. Shape every detail in conversation, keep your work private, and publish when it is ready.",
  applicationName: "MorphFolio",
  openGraph: {
    type: "website",
    title: "MorphFolio — The AI portfolio builder",
    description:
      "An AI-first portfolio studio for creating, refining, and publishing original professional websites.",
    siteName: "MorphFolio"
  },
  twitter: {
    card: "summary_large_image",
    title: "MorphFolio — The AI portfolio builder",
    description:
      "Describe your vision. Get an original website. Refine it with AI and publish on your terms."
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
