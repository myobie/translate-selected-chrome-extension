# translate-selected

Chrome extension: select text, right-click, **Translate "..."**. Uses Chrome's
built-in on-device Translator API (Chrome 138+).

## Install (local dev)

1. Open `chrome://extensions`
2. Toggle **Developer mode** on
3. Click **Load unpacked** and pick this folder
4. Select text on any page → right-click → **Translate "..."**

Target language is auto-detected from your Chrome UI language
(`chrome.i18n.getUILanguage()`, falling back to `navigator.language`, then
`en`). To pin a different target for a specific page, add
`data-ts-target="de"` (or whatever) to that page's `<html>` tag.

## Features

- On-device translation via Chrome's built-in `Translator` API — no network
  round-trip, no API key. Model downloads lazily on first use per language
  pair.
- Overlay anchors to the selection with `position: fixed`, so scrolling the
  page won't leave it behind.
- Works on text inside `<iframe>`s — the overlay always renders in the top
  frame so it isn't clipped by the iframe's viewport.
- Header includes a **↗** button that opens `translate.google.com` in a new
  tab pre-filled with the selected text and detected source language, for
  editing / playing with alternatives.
- Line breaks are preserved: input is split on newlines, each non-blank
  segment is translated separately, then rejoined with the original
  separators intact (the Translator API itself flattens newlines).
- Source-language detection uses `LanguageDetector` when its model is
  present, otherwise falls back to the page's `<html lang>`.

## Testing

All tests use Playwright. The normal suite stubs out the Translator API so
tests don't depend on on-device model availability.

```bash
npm install
npx playwright install chromium
npm test            # 14 stub specs, ~11s (2 probe specs skipped by default)
```

### Real-API probe (opt-in)

Checks whether `self.Translator` / `self.LanguageDetector` are exposed and
actually work on this machine. Not part of the default run.

```bash
# Against Playwright's bundled Chromium (fresh, no models downloaded)
TS_PROBE=1 npx playwright test tests/probe.spec.js

# Against your real Chrome install (models may already be present)
TS_PROBE=1 TS_CHANNEL=chrome npx playwright test tests/probe.spec.js
```

Findings from this machine (Chrome 147 / Playwright chromium 147):

- `self.Translator` and `self.LanguageDetector` globals **exist** in both
  Playwright's Chromium and real Chrome.
- `Translator.availability({es,en})` returns `"downloadable"` on a fresh
  profile — the model must be downloaded on first use.
- In real Chrome, `Translator.create({es,en}).translate("Hola mundo")`
  returned **`"Hello world"`** ✅ — the model downloads transparently on
  first call.
- `LanguageDetector.create().detect(...)` errors with **"Model not available"**
  until its own model is downloaded. The extension falls back to the page's
  `<html lang>` attribute when detection fails.
- The integration path (opening a second persistent context with
  `channel: 'chrome'`) can fail to register the extension's service worker
  if your normal Chrome is already running. Close Chrome or rely on the
  capability report + stubbed specs.

### Manual smoke test

Playwright cannot drive Chrome's native right-click context menu. After any
release-y change, do a 30-second manual pass:

- [ ] Select Spanish text on a page → right-click → menu shows **Translate "..."**
- [ ] Click it → overlay appears near selection with English translation
- [ ] Scroll the page — overlay stays put (position: fixed)
- [ ] Escape / outside-click / × button all dismiss the overlay
- [ ] Works on text inside an `<iframe>` (overlay shows in top frame, not clipped)
- [ ] Multi-line selection keeps its line breaks in the output
- [ ] **↗** button opens translate.google.com in a new tab with the source text

## Test-mode stub

`content.js` reads `data-ts-stub="1"` on `<html>` and swaps the real
Translator/LanguageDetector calls for an in-script stub. The stub can be
tuned via more `data-ts-stub-*` attributes (see `content.js` and the specs).
This is the only production concession made for testability.
