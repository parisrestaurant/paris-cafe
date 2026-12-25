import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import pkg from "./package.json";

function getGitValue(cmd: string, fallback: string): string {
  try {
    const out = execSync(cmd, { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
    return out || fallback;
  } catch {
    return fallback;
  }
}

const buildCommit = (
  process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
  getGitValue("git rev-parse --short HEAD", "local")
).trim();

const buildCount = getGitValue("git rev-list --count HEAD", "0");
const buildTime = new Date().toISOString();
const deployEnv = process.env.VERCEL_ENV || process.env.NODE_ENV || "development";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version || "0.1.0",
    NEXT_PUBLIC_BUILD_COMMIT: buildCommit,
    NEXT_PUBLIC_BUILD_COUNT: buildCount,
    NEXT_PUBLIC_BUILD_TIME: buildTime,
    NEXT_PUBLIC_DEPLOY_ENV: deployEnv,
  },
  allowedDevOrigins: [
    "192.168.0.135",
    "cbe9-49-238-55-129.ngrok-free.app",
    "*.ngrok-free.app",
  ],
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "firebasestorage.googleapis.com" },
      { protocol: "https", hostname: "paris-cafe-5a569.firebasestorage.app" },
      { protocol: "https", hostname: "*.r2.dev" },
      { protocol: "https", hostname: "*.r2.cloudflarestorage.com" },
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "http", hostname: "127.0.0.1" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
