import { defineConfig } from "vitest/config";
import path from "node:path";

/* Unit tests for the pure logic: grading, settings, lesson checks,
   sanitizer, embeds. No database, no browser. Run: npm test */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
