"use strict";

(function () {
  const ext = typeof browser !== "undefined" ? browser : chrome;
  const KANJI_TEST_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF々〆〇]/;
  const URL_LIKE_REGEX = /^https?:\/\/\S+$/i;

  const DEFAULT_SETTINGS = {
    enabled: true,
    readingMode: "hiragana",
    rtSizePercent: 62,
    rtOpacityPercent: 92,
    hoverOnly: false,
    includeUsernames: false,
    colorPreset: "inherit"
  };

  let settings = { ...DEFAULT_SETTINGS };
  let didWarmup = false;

  // Message body selectors across Twitch live/popout/VOD chat, 7TV, FFZ, and BTTV
  const BASE_MESSAGE_SELECTORS = [
    '[data-a-target="chat-line-message-body"]',
    ".chat-line__message-body",
    ".bttv-message-body",
    ".bttv-message-container .text-fragment",
    ".chat-line__message .message",
    ".ffz--points-line .message",
    '.chat-line__message [data-a-target="chat-message-text"]',
    ".chat-line__message .text-fragment",
    ".video-chat__message",
    '.video-chat__message-list-wrapper [data-a-target="chat-message-text"]',
    ".seventv-chat-message-body",
    ".seventv-message-body",
    '.seventv-user-message [class*="message-body"]',
    ".seventv-user-message",
    ".seventv-message",
    ".seventv-chat-list .seventv-text-token",
    ".seventv-chat-list .text-token"
  ];

  const USERNAME_SELECTORS_IN_CHAT = [
    '.chat-line__message .chat-author__display-name',
    '.video-chat__message-list-wrapper .chat-author__display-name',
    ".seventv-chat-user-username",
    ".chat-line__message .ffz--username",
    ".chat-line__message .bttv-username"
  ];

  const CHAT_REGION_SELECTOR = [
    ".stream-chat",
    ".chat-room",
    ".video-chat",
    ".seventv-chat-list",
    ".chat-scrollable-area__message-container",
    '[data-test-selector="chat-room-component-layout"]'
  ].join(", ");

  const ALWAYS_EXCLUDED_ANCESTOR_SELECTOR = [
    "ruby",
    "rt",
    "rp",
    "script",
    "style",
    "noscript",
    "textarea",
    "input",
    "button",
    '[contenteditable="true"]',
    '[role="textbox"]',
    '[role="tooltip"]',
    ".chat-author__intl-login",
    ".chat-line__timestamp",
    ".seventv-chat-message-timestamp",
    ".seventv-emote-menu",
    ".timestamp",
    ".chat-input"
  ];

  const USERNAME_EXCLUSION_SELECTORS = [
    '[data-a-target="chat-message-username"]',
    ".chat-author__display-name",
    ".chat-line__username",
    ".chat-line__username-container",
    ".vod-message__header",
    ".seventv-chat-user",
    ".seventv-chat-user-username",
    ".ffz--username",
    ".bttv-username"
  ];

  function getActiveTargetSelector() {
    if (settings.includeUsernames) {
      return [...BASE_MESSAGE_SELECTORS, ...USERNAME_SELECTORS_IN_CHAT].join(", ");
    }
    return BASE_MESSAGE_SELECTORS.join(", ");
  }

  function getActiveExclusionSelector() {
    if (settings.includeUsernames) {
      return ALWAYS_EXCLUDED_ANCESTOR_SELECTOR.join(", ");
    }
    return [...ALWAYS_EXCLUDED_ANCESTOR_SELECTOR, ...USERNAME_EXCLUSION_SELECTORS].join(", ");
  }

  const processedTextNodes = new WeakSet();
  const pendingContainers = new Set();
  let flushScheduled = false;

  function syncExistingReadingModes() {
    const mode = settings.readingMode === "romaji" ? "romaji" : "hiragana";
    const rts = document.querySelectorAll("rt.tcf-rt");
    for (const rt of rts) {
      const nextText = mode === "romaji" ? rt.dataset.romaji : rt.dataset.hira;
      if (nextText && rt.textContent !== nextText) {
        rt.textContent = nextText;
      }
    }
  }

  function applySettingsToDOM() {
    const rootEl = document.documentElement;
    if (!rootEl) return;

    rootEl.classList.toggle("tcf-disabled", !settings.enabled);
    rootEl.classList.toggle("tcf-hover-only", Boolean(settings.hoverOnly));
    rootEl.style.setProperty("--tcf-rt-size", `${(settings.rtSizePercent || 62) / 100}em`);
    rootEl.style.setProperty(
      "--tcf-rt-opacity",
      String((settings.rtOpacityPercent ?? 92) / 100)
    );
    rootEl.style.setProperty(
      "--tcf-rt-color",
      settings.colorPreset && settings.colorPreset !== "inherit"
        ? settings.colorPreset
        : "inherit"
    );
  }

  async function initSettings() {
    try {
      const stored = await ext.storage.local.get(DEFAULT_SETTINGS);
      settings = { ...DEFAULT_SETTINGS, ...stored };
    } catch (_err) {
      settings = { ...DEFAULT_SETTINGS };
    }
    applySettingsToDOM();

    ext.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      const wasEnabled = settings.enabled;
      const prevMode = settings.readingMode;
      const prevUsernames = settings.includeUsernames;

      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (key in changes && changes[key].newValue !== undefined) {
          settings[key] = changes[key].newValue;
        }
      }
      applySettingsToDOM();

      if (prevMode !== settings.readingMode) {
        syncExistingReadingModes();
      }
      if ((!wasEnabled && settings.enabled) || (!prevUsernames && settings.includeUsernames)) {
        scanExistingChatMessages();
      }
    });
  }

  function maybeWarmupDictionary() {
    if (didWarmup || !settings.enabled) return;
    if (document.querySelector(CHAT_REGION_SELECTOR)) {
      didWarmup = true;
      ext.runtime.sendMessage({ type: "WARMUP" }).catch(() => {});
    }
  }

  function collectKanjiTextNodes(container) {
    const found = [];
    const excludedSelector = getActiveExclusionSelector();
    const walker = document.createTreeWalker(
      container,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (processedTextNodes.has(node)) {
            return NodeFilter.FILTER_REJECT;
          }
          const val = node.nodeValue;
          if (!val || !KANJI_TEST_REGEX.test(val)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (URL_LIKE_REGEX.test(val.trim())) {
            return NodeFilter.FILTER_REJECT;
          }
          const parent = node.parentElement;
          if (!parent) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest(excludedSelector)) {
            return NodeFilter.FILTER_REJECT;
          }
          const anchor = parent.closest("a");
          if (anchor && URL_LIKE_REGEX.test((anchor.textContent || "").trim())) {
            return NodeFilter.FILTER_REJECT;
          }
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );

    let current;
    while ((current = walker.nextNode())) {
      found.push(current);
    }
    return found;
  }

  function buildRubyFragment(segments) {
    const frag = document.createDocumentFragment();
    const useRomaji = settings.readingMode === "romaji";

    for (const seg of segments) {
      if (seg.type === "ruby" && seg.base && seg.reading) {
        const ruby = document.createElement("ruby");
        ruby.className = "tcf-ruby";
        ruby.appendChild(document.createTextNode(seg.base));

        const rt = document.createElement("rt");
        rt.className = "tcf-rt";
        rt.dataset.hira = seg.reading;
        rt.dataset.romaji = seg.romaji || seg.reading;
        rt.textContent = useRomaji ? (seg.romaji || seg.reading) : seg.reading;
        ruby.appendChild(rt);

        frag.appendChild(ruby);
      } else if (seg.text) {
        const tNode = document.createTextNode(seg.text);
        processedTextNodes.add(tNode);
        frag.appendChild(tNode);
      }
    }
    return frag;
  }

  async function flushPendingContainers() {
    flushScheduled = false;
    if (!settings.enabled) {
      pendingContainers.clear();
      return;
    }

    const containers = Array.from(pendingContainers);
    pendingContainers.clear();

    const textNodesToAnnotate = [];
    const uniqueTexts = new Set();

    for (const container of containers) {
      if (!container.isConnected) continue;
      const nodes = collectKanjiTextNodes(container);
      for (const tNode of nodes) {
        processedTextNodes.add(tNode);
        textNodesToAnnotate.push(tNode);
        uniqueTexts.add(tNode.nodeValue);
      }
    }

    if (textNodesToAnnotate.length === 0) return;

    try {
      const response = await ext.runtime.sendMessage({
        type: "ANNOTATE_BATCH",
        texts: Array.from(uniqueTexts)
      });

      if (!response || !response.ok || !response.results) {
        for (const tNode of textNodesToAnnotate) {
          processedTextNodes.delete(tNode);
        }
        return;
      }

      for (const tNode of textNodesToAnnotate) {
        if (!tNode.isConnected || !tNode.parentNode) continue;

        const segments = response.results[tNode.nodeValue];
        if (!Array.isArray(segments) || segments.length === 0) continue;

        const hasRuby = segments.some((s) => s.type === "ruby");
        if (!hasRuby) continue;

        const frag = buildRubyFragment(segments);
        tNode.parentNode.replaceChild(frag, tNode);
      }
    } catch (_err) {
      for (const tNode of textNodesToAnnotate) {
        processedTextNodes.delete(tNode);
      }
    }
  }

  function scheduleFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    setTimeout(flushPendingContainers, 20);
  }

  function inspectAddedNode(node) {
    if (!settings.enabled) return;
    const targetSelector = getActiveTargetSelector();

    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.nodeValue || !KANJI_TEST_REGEX.test(node.nodeValue)) return;
      const parent = node.parentElement;
      if (!parent) return;
      if (parent.classList.contains("tcf-ruby") || parent.classList.contains("tcf-rt")) {
        return;
      }
      const msgBody = parent.closest(targetSelector);
      if (msgBody) {
        pendingContainers.add(msgBody);
        scheduleFlush();
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    if (node.classList.contains("tcf-ruby") || node.classList.contains("tcf-rt")) {
      return;
    }

    if (!didWarmup && (node.matches(CHAT_REGION_SELECTOR) || node.querySelector(CHAT_REGION_SELECTOR))) {
      maybeWarmupDictionary();
    }
    if (!KANJI_TEST_REGEX.test(node.textContent || "")) {
      return;
    }

    const ancestorBody = node.closest(targetSelector);
    if (ancestorBody) {
      pendingContainers.add(ancestorBody);
      scheduleFlush();
      return;
    }

    const bodies = node.querySelectorAll(targetSelector);
    if (bodies.length > 0) {
      for (const body of bodies) {
        pendingContainers.add(body);
      }
      scheduleFlush();
    }
  }

  function scanExistingChatMessages() {
    maybeWarmupDictionary();
    if (!settings.enabled) return;

    const targetSelector = getActiveTargetSelector();
    const bodies = document.querySelectorAll(targetSelector);
    for (const body of bodies) {
      if (KANJI_TEST_REGEX.test(body.textContent || "")) {
        pendingContainers.add(body);
      }
    }
    if (pendingContainers.size > 0) {
      scheduleFlush();
    }
  }

  function startObserver() {
    const observer = new MutationObserver((mutations) => {
      if (!settings.enabled) return;
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          for (const added of mutation.addedNodes) {
            inspectAddedNode(added);
          }
        } else if (mutation.type === "characterData") {
          inspectAddedNode(mutation.target);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  async function boot() {
    await initSettings();
    if (document.body) {
      scanExistingChatMessages();
      startObserver();
    } else {
      document.addEventListener(
        "DOMContentLoaded",
        () => {
          scanExistingChatMessages();
          startObserver();
        },
        { once: true }
      );
    }
  }

  boot();
})();
