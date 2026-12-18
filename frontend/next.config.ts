import type { NextConfig } from "next";

const origin = (process.env.DJANGO_ORIGIN || "http://127.0.0.1:8000").replace(
  /\/$/,
  "",
);
const legacyPages: [string, string][] = [
  ["/accounts/login", "/?signin=1"],
  ["/accounts/signup", "/?signin=1"],
  ["/accounts/register/employer", "/?register=employer"],
  ["/accounts/register/jobseeker", "/?register=candidate"],
  ["/accounts/activate/:uid/:token", "/verify?uid=:uid&token=:token"],
  ["/jobs/list", "/"],
  ["/jobs/dashboard", "/workspace"],
  ["/jobs/saved", "/candidate?view=saved"],
  ["/jobs/recommended", "/candidate?view=recommended"],
  ["/jobs/my-applications", "/candidate?view=applications"],
  ["/jobs/alerts", "/candidate?view=alerts"],
  ["/jobs/alerts/inbox", "/candidate?view=matches"],
  ["/resumes/list", "/candidate?view=resumes"],
  ["/resumes/upload", "/candidate?view=resumes"],
  ["/jobs/my-jobs", "/employer?view=vacancies"],
  ["/jobs/create", "/employer?view=vacancies&create=1"],
  ["/jobs/edit/:id(\\d+)", "/employer?view=vacancies&vacancy=:id"],
  ["/jobs/all-applications", "/employer?view=applicants"],
  ["/jobs/applications/:id(\\d+)", "/employer?view=applicants&job=:id"],
  ["/jobs/application/:id(\\d+)", "/workspace?application=:id"],
  ["/jobs/apply/:id(\\d+)", "/candidate?apply=:id"],
  ["/jobs/:id(\\d+)", "/?job=:id"],
  ["/accounts/notifications", "/workspace?view=notifications"],
];

const config: NextConfig = {
  devIndicators: false,
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async redirects() {
    return legacyPages.map(([source, destination]) => ({
      source,
      destination,
      permanent: false,
    }));
  },
  async rewrites() {
    return [
      { source: "/api/v1/:path*", destination: `${origin}/api/v1/:path*/` },
      { source: "/static/:path*", destination: `${origin}/static/:path*` },
    ];
  },
};
export default config;
