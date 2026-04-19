import { test, expect, triggerTranslate } from "./fixtures/extension.js";

const BASE = "http://localhost:4317";

test("extension loads and registers service worker", async ({
  serviceWorker,
  extensionId
}) => {
  expect(serviceWorker.url()).toMatch(/^chrome-extension:\/\/[a-z]+\/background\.js$/);
  expect(extensionId).toMatch(/^[a-p]+$/);
});

test("happy path: stubbed translator renders into overlay", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Hola mundo");

  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay).toBeVisible();
  await expect(overlay.locator(".ts-body")).toHaveText(
    "[es→en] Hola mundo"
  );
  await expect(overlay.locator(".ts-lang")).toHaveText("es → en");
});

test("header exposes an external-link button pointing at Google Translate", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(serviceWorker, "Hola mundo");

  const link = page.locator(".translate-selected-overlay .ts-external");
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);

  const href = await link.getAttribute("href");
  expect(href).toContain("translate.google.com");
  expect(href).toContain("sl=es");
  expect(href).toContain("tl=en");
  expect(href).toContain("text=Hola%20mundo");
  expect(href).toContain("op=translate");
});

test("preserves line breaks through translation", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");

  await triggerTranslate(
    serviceWorker,
    "Hola mundo.\nEsta es una segunda línea.\n\nY un tercer párrafo."
  );

  const body = page.locator(".translate-selected-overlay .ts-body");
  await expect(body).toHaveText(
    "[es→en] Hola mundo.\n[es→en] Esta es una segunda línea.\n\n[es→en] Y un tercer párrafo."
  );
});

test("respects custom detected source language from stub", async ({
  context,
  serviceWorker
}) => {
  const page = await context.newPage();
  await page.goto(BASE + "/sample.html");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-ts-stub-lang", "fr")
  );

  await triggerTranslate(serviceWorker, "Bonjour");

  const overlay = page.locator(".translate-selected-overlay");
  await expect(overlay.locator(".ts-body")).toHaveText("[fr→en] Bonjour");
  await expect(overlay.locator(".ts-lang")).toHaveText("fr → en");
});
