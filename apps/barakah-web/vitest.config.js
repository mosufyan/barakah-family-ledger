import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    // The tests of cards run with them on. What people get while they are off has its own test, tests/assistantChangesOff.test.js.
    env: { ASSISTANT_CHANGES: "on" },
    setupFiles: ["tests/helpers/foundingHousehold.js"],
    // Each database test file starts its own in-memory Postgres; slow on a busy machine.
    // Long enough for GitHub's slower machines; tests with a speed limit hold it themselves.
    testTimeout: 120_000,
    hookTimeout: 60_000,
    // npm run test:coverage. Counting slows the code down, so tests with a speed limit sit it out
    // (skipIf COVERAGE) and run at full speed in npm test. The limits sit just under today's, so coverage can only hold or rise.
    // Screens in src/ are checked by the browser tests, which this does not count.
    coverage: {
      provider: "v8",
      include: ["api/**", "lib/**", "src/**"],
      reporter: ["text-summary", "json-summary"],
      thresholds: {
        "{api,lib}/**": { lines: 87, functions: 87, branches: 75 },
        "src/**": { lines: 33, functions: 38, branches: 30 },
      },
    },
  },
});
