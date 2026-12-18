import type { NextConfig } from "next";
const origin = process.env.DJANGO_ORIGIN || "http://127.0.0.1:8000";
const config: NextConfig = {
  devIndicators: false,
  skipTrailingSlashRedirect: true,
  async rewrites() {
    return ["api/v1", "accounts", "jobs", "resumes", "static"].map(
      (prefix) => ({
        source: `/${prefix}/:path*`,
        destination:
          `${origin}/${prefix}/:path*` + (prefix === "static" ? "" : "/"),
      }),
    );
  },
};
export default config;
