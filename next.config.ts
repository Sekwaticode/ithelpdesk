import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // No other site may show this one in a frame, where it could trick a technician into clicking "Approve and send".
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
    ],
  }],
  turbopack: {
    root: import.meta.dirname,
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"] } },
  },
};

export default config;
