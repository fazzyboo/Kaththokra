import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Dev only: keep the badge off the sidebar's language switch.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
