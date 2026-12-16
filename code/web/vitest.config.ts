import { cloudflareTest } from "@cloudflare/vitest-pool-workers";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" } })],
        test: { name: "workers", include: ["test/**/*.test.ts"], exclude: ["test/ui/**"] },
      },
      {
        test: { name: "ui", environment: "node", include: ["test/ui/**/*.test.ts", "ui/**/*.test.ts"] },
      },
    ],
  },
});
