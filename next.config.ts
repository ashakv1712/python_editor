import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/player.html", headers: [{ key: "Content-Security-Policy", value: "sandbox allow-scripts" }] }];
  },
};
export default nextConfig;
