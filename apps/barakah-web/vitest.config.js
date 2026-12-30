import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    setupFiles: ["tests/helpers/foundingHousehold.js"],
    // Each database test file starts its own in-memory Postgres; slow on a busy machine.
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
