import type { NextConfig } from "next";

/* Statischer Export: Cloudflare liefert die Seiten aus, der Worker (worker/index.ts) stellt die API bereit. */
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};
export default nextConfig;
