// Mentiq runs on the learner's own computer, so these headers mainly stop other websites from
// framing it or sniffing its responses.
const PAGE_CSP = "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // PGlite, pdfjs-dist and tesseract.js load WASM/worker assets dynamically at runtime.
  serverExternalPackages: ["@electric-sql/pglite", "pdfjs-dist", "tesseract.js", "@tesseract.js-data/eng"],
  // Files added to My notes can be up to 25 MB; the request check in src/proxy.js reads bodies up to this size.
  experimental: { proxyClientMaxBodySize: "26mb" },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Files from My notes set a stricter policy of their own (see src/app/api/notes/[id]/file/route.js).
      { source: "/((?!api/notes/[^/]+/file).*)", headers: [{ key: "Content-Security-Policy", value: PAGE_CSP }] },
    ];
  },
};

export default nextConfig;
