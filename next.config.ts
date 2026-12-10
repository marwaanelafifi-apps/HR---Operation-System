import type { NextConfig } from "next";
import { LEGACY_REDIRECTS } from "./lib/legacy-redirects";

const nextConfig: NextConfig = {
  output: "standalone",
  // Legacy URLs redirect before rendering, so the app shell's route guard never sees them.
  async redirects() {
    return LEGACY_REDIRECTS.map(r => ({ ...r, permanent: false }));
  },
};

export default nextConfig;
