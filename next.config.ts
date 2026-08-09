import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "output: standalone" dihapus untuk Vercel deployment
  // Untuk self-hosted, uncomment baris di bawah:
  // output: "standalone",
  
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
