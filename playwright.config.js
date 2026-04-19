import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    trace: "retain-on-failure"
  },
  webServer: {
    command: "node tests/fixtures/server.mjs",
    port: 4317,
    reuseExistingServer: true,
    stdout: "ignore",
    stderr: "pipe"
  }
});
