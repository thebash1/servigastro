import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  ...(process.env.DOCKER_BUILD === "true" ? { output: "standalone" } : {}),
  serverExternalPackages: ["ioredis", "pg", "nodemailer"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
