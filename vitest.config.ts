import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Date tests assert local-calendar behaviour for the team's timezone.
process.env.TZ = "Africa/Cairo";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/*.test.ts"],
  },
});
