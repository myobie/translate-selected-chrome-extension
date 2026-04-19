import { test, expect, triggerTranslate } from "./fixtures/extension.js";

const BASE = "http://localhost:4317";

test.describe("real Translator API probe [opt-in via TS_PROBE=1]", () => {
  test.skip(
    !process.env.TS_PROBE,
    "set TS_PROBE=1 to run — not part of normal test runs"
  );
  test.describe.configure({ timeout: 180_000 });

  test("web platform capability report", async ({ context }) => {
    test.setTimeout(120_000);
    const page = await context.newPage();
    await page.goto(BASE + "/probe-bare.html");

    const report = await page.evaluate(async () => {
      const withTimeout = (p, ms, label) =>
        Promise.race([
          p,
          new Promise((_, rej) =>
            setTimeout(() => rej(new Error(`timed out after ${ms}ms: ${label}`)), ms)
          )
        ]);
      const capture = async (label, fn) => {
        try {
          return await withTimeout(fn(), 15000, label);
        } catch (e) {
          return "error: " + (e?.message || String(e));
        }
      };

      const out = {
        userAgent: navigator.userAgent,
        hasTranslator: "Translator" in self,
        hasLanguageDetector: "LanguageDetector" in self,
        translatorKeys: "Translator" in self ? Object.keys(Translator) : null,
        availability_es_en: null,
        detected_es: null,
        translation_es_en: null
      };

      if (out.hasTranslator) {
        out.availability_es_en = await capture("availability(es->en)", () =>
          Translator.availability({
            sourceLanguage: "es",
            targetLanguage: "en"
          })
        );
      }

      if (out.hasLanguageDetector) {
        out.detected_es = await capture("detect(es)", async () => {
          const d = await LanguageDetector.create();
          const r = await d.detect("Hola mundo, ¿cómo estás hoy?");
          return r?.[0]?.detectedLanguage;
        });
      }

      if (
        out.hasTranslator &&
        typeof out.availability_es_en === "string" &&
        out.availability_es_en !== "unavailable" &&
        !out.availability_es_en.startsWith("error")
      ) {
        out.translation_es_en = await capture("translate(es->en)", async () => {
          const t = await Translator.create({
            sourceLanguage: "es",
            targetLanguage: "en"
          });
          return await t.translate("Hola mundo");
        });
        out.multiline_es_en = await capture(
          "translate-multiline(es->en)",
          async () => {
            const t = await Translator.create({
              sourceLanguage: "es",
              targetLanguage: "en"
            });
            const input = "Hola mundo.\nEsta es una segunda línea.\n\nY un tercer párrafo.";
            const output = await t.translate(input);
            return {
              input: JSON.stringify(input),
              output: JSON.stringify(output),
              inputNewlines: (input.match(/\n/g) || []).length,
              outputNewlines: (output.match(/\n/g) || []).length
            };
          }
        );
      }

      return out;
    });

    console.log("\n=== PROBE: Translator/LanguageDetector capability ===");
    console.log(JSON.stringify(report, null, 2));
    console.log("======================================================\n");
  });

  test("extension integration via real API (no stub)", async ({
    context,
    serviceWorker
  }) => {
    test.setTimeout(120_000);

    const page = await context.newPage();
    await page.goto(BASE + "/probe-bare.html");

    await triggerTranslate(serviceWorker, "Hola mundo, ¿cómo estás hoy?");
    const overlay = page.locator(".translate-selected-overlay");
    await expect(overlay).toBeVisible({ timeout: 60_000 });

    await page.waitForFunction(
      () => {
        const lang = document.querySelector(
          ".translate-selected-overlay .ts-lang"
        )?.textContent;
        return lang && lang !== "Translating…" && lang !== "Downloading…";
      },
      null,
      { timeout: 60_000 }
    );

    const lang = await overlay.locator(".ts-lang").textContent();
    const body = await overlay.locator(".ts-body").textContent();
    const isError = (await overlay.getAttribute("class")).includes("ts-error");

    console.log("\n=== PROBE: Extension end-to-end output ===");
    console.log("error?:", isError);
    console.log("lang:  ", lang);
    console.log("body:  ", body);
    console.log("===========================================\n");
  });
});
