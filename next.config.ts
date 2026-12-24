import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  // dev only: lets a phone on the same Wi-Fi open the dev server by this Mac's IP address
  allowedDevOrigins: ["192.168.1.3"],
};

export default config;
