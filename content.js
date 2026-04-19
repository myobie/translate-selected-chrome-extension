const TARGET_LANG = detectTargetLang();

function detectTargetLang() {
  const override = document.documentElement?.getAttribute("data-ts-target");
  if (override) return override.split("-")[0].toLowerCase();
  const uiLang =
    (typeof chrome !== "undefined" && chrome.i18n?.getUILanguage?.()) ||
    navigator.language ||
    "en";
  return uiLang.split("-")[0].toLowerCase();
}

document.documentElement?.setAttribute("data-ts-injected", "1");

const STUB_MODE =
  document.documentElement?.getAttribute("data-ts-stub") === "1";

const api = STUB_MODE ? stubAPI() : realAPI();

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === "translate" && typeof msg.text === "string") {
    translateAndShow(msg.text);
  }
});

async function translateAndShow(text) {
  const overlay = showOverlay(text);
  try {
    if (!api.hasTranslator()) {
      throw new Error(
        "Built-in Translator API not available. Requires Chrome 138+ with translation models enabled."
      );
    }

    const sourceLanguage = await api.detect(text);
    if (sourceLanguage === TARGET_LANG) {
      overlay.setContent(text, sourceLanguage);
      return;
    }

    const availability = await api.availability(sourceLanguage, TARGET_LANG);
    if (availability === "unavailable") {
      throw new Error(
        `Translation ${sourceLanguage} → ${TARGET_LANG} is not supported on this device.`
      );
    }
    if (availability === "downloadable" || availability === "downloading") {
      overlay.setContent("Downloading language model…", sourceLanguage);
    }

    const translator = await api.create(sourceLanguage, TARGET_LANG);
    const translation = await translatePreservingLineBreaks(translator, text);
    overlay.setContent(translation, sourceLanguage);
  } catch (err) {
    overlay.setError(err?.message || String(err));
  }
}

function realAPI() {
  return {
    hasTranslator: () => "Translator" in self,
    detect: async (text) => {
      if ("LanguageDetector" in self) {
        try {
          const detector = await LanguageDetector.create();
          const results = await detector.detect(text);
          const code = results?.[0]?.detectedLanguage;
          if (code && code !== "und") return code;
        } catch {}
      }
      const htmlLang = document.documentElement?.lang;
      if (htmlLang) return htmlLang.split("-")[0].toLowerCase();
      return "und";
    },
    availability: (sourceLanguage, targetLanguage) =>
      Translator.availability({ sourceLanguage, targetLanguage }),
    create: (sourceLanguage, targetLanguage) =>
      Translator.create({ sourceLanguage, targetLanguage })
  };
}

function stubAPI() {
  const root = document.documentElement;
  const readAttr = (name, fallback = "") =>
    root.getAttribute(name) ?? fallback;
  return {
    hasTranslator: () => readAttr("data-ts-stub-no-api") !== "1",
    detect: async () => readAttr("data-ts-stub-lang", "es"),
    availability: async () => readAttr("data-ts-stub-availability", "available"),
    create: async (sourceLanguage, targetLanguage) => ({
      translate: async (text) => {
        const delay = Number(readAttr("data-ts-stub-delay", "0"));
        if (delay > 0) await new Promise((r) => setTimeout(r, delay));
        const err = readAttr("data-ts-stub-error");
        if (err) throw new Error(err);
        return `[${sourceLanguage}→${targetLanguage}] ${text}`;
      }
    })
  };
}

function showOverlay(sourceText) {
  document
    .querySelectorAll(".translate-selected-overlay")
    .forEach((n) => n.remove());

  const rect = getSelectionRect();
  const el = document.createElement("div");
  el.className = "translate-selected-overlay";
  el.setAttribute("role", "dialog");
  el.innerHTML =
    '<div class="ts-header">' +
    '<span class="ts-lang">Translating…</span>' +
    '<div class="ts-actions">' +
    '<a class="ts-external" target="_blank" rel="noopener noreferrer" ' +
    'aria-label="Open in Google Translate" ' +
    'title="Open in Google Translate">↗</a>' +
    '<button class="ts-close" aria-label="Close">×</button>' +
    "</div>" +
    "</div>" +
    '<div class="ts-body"></div>';
  el.querySelector(".ts-body").textContent = "Translating…";
  setExternalHref(el, sourceText, "auto");
  document.body.appendChild(el);

  if (rect) {
    el.style.top = rect.bottom + 8 + "px";
    el.style.left = Math.max(8, rect.left) + "px";
  } else {
    el.style.top = "16px";
    el.style.right = "16px";
  }

  const onDocMouseDown = (ev) => {
    if (!el.contains(ev.target)) close();
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") close();
  };
  const close = () => {
    document.removeEventListener("mousedown", onDocMouseDown, true);
    document.removeEventListener("keydown", onKey, true);
    el.remove();
  };

  el.querySelector(".ts-close").addEventListener("click", close);
  setTimeout(() => {
    document.addEventListener("mousedown", onDocMouseDown, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);

  return {
    setContent(text, sourceLang) {
      el.querySelector(".ts-lang").textContent = sourceLang
        ? sourceLang + " → " + TARGET_LANG
        : TARGET_LANG;
      el.querySelector(".ts-body").textContent = text;
      if (sourceLang) setExternalHref(el, sourceText, sourceLang);
    },
    setError(text) {
      el.classList.add("ts-error");
      el.querySelector(".ts-lang").textContent = "Error";
      el.querySelector(".ts-body").textContent = text;
    }
  };
}

async function translatePreservingLineBreaks(translator, text) {
  const parts = text.split(/(\r?\n+)/);
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i % 2 === 1 || part.trim() === "") {
      out.push(part);
    } else {
      out.push(await translator.translate(part));
    }
  }
  return out.join("");
}

function setExternalHref(el, sourceText, sourceLang) {
  const url =
    "https://translate.google.com/?sl=" +
    encodeURIComponent(sourceLang || "auto") +
    "&tl=" +
    encodeURIComponent(TARGET_LANG) +
    "&text=" +
    encodeURIComponent(sourceText) +
    "&op=translate";
  el.querySelector(".ts-external").href = url;
}

function getSelectionRect() {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const rect = sel.getRangeAt(0).getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return rect;
}
