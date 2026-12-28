/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async redirects() {
    const moved = { discover: "matches", saved: "tracker", applications: "tracker", insights: "market", sources: "how-it-works", about: "how-it-works", profile: "ats", resume: "ats", check: "tailor", features: "", extension: "copilot" };
    return Object.entries(moved).map(([from, to]) => ({ source: `/${from}`, destination: `/${to}`, permanent: true }));
  },
  async headers() {
    return [{ source: "/(.*)", headers: [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default nextConfig;
