import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // next dev가 AGENTS.md를 만들지 않게 한다.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
