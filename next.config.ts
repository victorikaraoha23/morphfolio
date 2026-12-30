import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()"
  }
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // PDFKit loads its standard-font files dynamically at runtime. Keep it
  // external so those files remain available in the Vercel Node.js bundle.
  serverExternalPackages: ["pdfkit", "puppeteer-core", "@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/api/internal/portfolio-generation/worker": ["./node_modules/@sparticuz/chromium/bin/**"]
  },
  async redirects() {
    return [
      { source: "/about", destination: "/", permanent: true },
      { source: "/contact", destination: "/", permanent: true },
      { source: "/services", destination: "/", permanent: true },
      { source: "/resume", destination: "/", permanent: true },
      { source: "/resume/print", destination: "/", permanent: true },
      { source: "/projects", destination: "/", permanent: true },
      { source: "/projects/:slug", destination: "/", permanent: true }
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders
      }
    ];
  }
};

export default nextConfig;
