import { test, expect, triggerTranslate } from "./fixtures/extension.js";

const BASE = "http://localhost:4317";

test("Escape dismisses the overlay", async ({ context, serviceWorker }) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Hola");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(overlay).toHaveCount(0);
});

test("clicking outside dismisses the overlay", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Hola");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toBeVisible();

  await page.locator("h1").click();
  await expect(overlay).toHaveCount(0);
});

test("clicking the close button dismisses the overlay", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Hola");
  const overlay = page.locator(".translate-selected-overlay");
  await overlay.locator(".ts-close").click();
  await expect(overlay).toHaveCount(0);
});

test("second trigger replaces the prior overlay", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "uno");
  await expect(page.locator(".translate-selected-overlay .ts-body")).toHaveText(
    "[es→en] uno"
  );

  await triggerTranslate(serviceWorker, "dos");
  await expect(page.locator(".translate-selected-overlay")).toHaveCount(1);
  await expect(page.locator(".translate-selected-overlay .ts-body")).toHaveText(
    "[es→en] dos"
  );
});

test("same-language input short-circuits to the original text", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-ts-stub-lang", "en")
  );

  await triggerTranslate(serviceWorker, "Hello world");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay.locator(".ts-body")).toHaveText("Hello world");
  await expect(overlay.locator(".ts-lang")).toHaveText("en → en");
});

test("translator error surfaces in the overlay", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");
  await page.evaluate(() =>
    document.documentElement.setAttribute(
      "data-ts-stub-error",
      "model refused"
    )
  );

  await triggerTranslate(serviceWorker, "qualquer coisa");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toHaveClass(/ts-error/);
  await expect(overlay.locator(".ts-body")).toHaveText("model refused");
  await expect(overlay.locator(".ts-lang")).toHaveText("Error");
});

test("unavailable language surfaces a helpful error", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-ts-stub-lang", "zh");
    document.documentElement.setAttribute(
      "data-ts-stub-availability",
      "unavailable"
    );
  });

  await triggerTranslate(serviceWorker, "你好");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toHaveClass(/ts-error/);
  await expect(overlay.locator(".ts-body")).toContainText(
    "zh → en is not supported"
  );
});

test("missing Translator API surfaces a helpful error", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-ts-stub-no-api", "1")
  );

  await triggerTranslate(serviceWorker, "irrelevant");
  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toHaveClass(/ts-error/);
  await expect(overlay.locator(".ts-body")).toContainText("not available");
});

test("iframe selections render overlay in top frame (not clipped by iframe)", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Bonjour le monde");

  const topOverlay = page.locator("body > .translate-selected-overlay");
  await expect(topOverlay).toHaveCount(1);
  await expect(topOverlay.locator(".ts-body")).toHaveText(
    "[es→en] Bonjour le monde"
  );

  const iframeFrame = page
    .frames()
    .find((f) => f.url().endsWith("/iframe.html"));
  const overlayInIframe = await iframeFrame.locator(
    ".translate-selected-overlay"
  );
  await expect(overlayInIframe).toHaveCount(0);
});
