import { test as base, chromium, expect } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extensionPath = path.resolve(__dirname, "../..");

export const test = base.extend({
  context: async ({}, use) => {
    const channel = process.env.TS_CHANNEL || "chromium";
    const userDataDir = process.env.TS_USER_DATA_DIR || "";
    const context = await chromium.launchPersistentContext(userDataDir, {
      channel,
      headless: false,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-first-run",
        "--no-default-browser-check"
      ]
    });
    await use(context);
    await context.close();
  },

  serviceWorker: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) {
      const waitP = context
        .waitForEvent("serviceworker", { timeout: 60_000 })
        .catch(() => null);
      const poker = await context.newPage();
      await poker.goto("about:blank").catch(() => {});
      [sw] = context.serviceWorkers();
      if (!sw) sw = await waitP;
      await poker.close().catch(() => {});
    }
    if (!sw) {
      throw new Error(
        "Extension service worker never registered. For real Chrome (TS_CHANNEL=chrome), make sure Chrome is not already running with the same profile."
      );
    }
    await use(sw);
  },

  extensionId: async ({ serviceWorker }, use) => {
    const id = serviceWorker.url().split("/")[2];
    await use(id);
  }
});

export { expect };

export async function triggerTranslate(serviceWorker, text, frameId = 0) {
  await serviceWorker.evaluate(
    async ({ text, frameId }) => {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true
      });
      await chrome.tabs.sendMessage(
        tab.id,
        { type: "translate", text },
        { frameId }
      );
    },
    { text, frameId }
  );
}
