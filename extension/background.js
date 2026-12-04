"use strict";

const ext = typeof browser !== "undefined" ? browser : chrome;

let tokenizerPromise = null;
let tokenizerReady = false;
let initError = null;

const MAX_CACHE_ENTRIES = 2000;
const segmentCache = new Map();

function getCachedSegments(text) {
  if (!segmentCache.has(text)) return null;
  const val = segmentCache.get(text);
  segmentCache.delete(text);
  segmentCache.set(text, val);
  return val;
}

function setCachedSegments(text, segments) {
  if (segmentCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = segmentCache.keys().next().value;
    segmentCache.delete(oldestKey);
  }
  segmentCache.set(text, segments);
}

function getTokenizer() {
  if (!tokenizerPromise) {
    const dicUrl = ext.runtime.getURL("dict/");
    tokenizerPromise = KuromojiEngine.createTokenizer(dicUrl)
      .then((tokenizer) => {
        tokenizerReady = true;
        initError = null;
        return tokenizer;
      })
      .catch((err) => {
        initError = err ? String(err.message || err) : "Unknown dictionary load error";
        tokenizerPromise = null;
        throw err;
      });
  }
  return tokenizerPromise;
}

function annotateSingleText(tokenizer, text) {
  if (!text || !FuriganaUtils.hasKanji(text)) {
    return [{ type: "text", text: text || "" }];
  }
  const cached = getCachedSegments(text);
  if (cached) return cached;

  const tokens = tokenizer.tokenize(text);
  const segments = FuriganaUtils.tokensToSegments(tokens);
  setCachedSegments(text, segments);
  return segments;
}

ext.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message.type !== "string") {
    return false;
  }

  if (message.type === "WARMUP") {
    getTokenizer()
      .then(() => sendResponse({ ok: true, ready: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === "GET_STATUS") {
    sendResponse({
      ok: true,
      ready: tokenizerReady,
      loading: Boolean(tokenizerPromise && !tokenizerReady),
      error: initError,
      cachedPhrases: segmentCache.size
    });
    return false;
  }

  if (message.type === "ANNOTATE_BATCH") {
    const texts = Array.isArray(message.texts) ? message.texts : [];
    if (texts.length === 0) {
      sendResponse({ ok: true, results: {} });
      return false;
    }

    getTokenizer()
      .then((tokenizer) => {
        const results = Object.create(null);
        for (const text of texts) {
          if (typeof text === "string" && !(text in results)) {
            results[text] = annotateSingleText(tokenizer, text);
          }
        }
        sendResponse({ ok: true, results });
      })
      .catch((err) => {
        sendResponse({ ok: false, error: String(err) });
      });
    return true;
  }

  return false;
});
