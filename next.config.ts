import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Photo and ID uploads go through server actions.
  experimental: { serverActions: { bodySizeLimit: "25mb" } },
};

export default nextConfig;
