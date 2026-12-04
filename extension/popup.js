"use strict";

(function () {
  const ext = typeof browser !== "undefined" ? browser : chrome;

  const DEFAULT_SETTINGS = {
    enabled: true,
    readingMode: "hiragana",
    rtSizePercent: 62,
    rtOpacityPercent: 92,
    hoverOnly: false,
    includeUsernames: false,
    colorPreset: "inherit"
  };

  const FALLBACK_PREVIEW_SEGMENTS = [
    { type: "ruby", base: "初見", reading: "しょけん", romaji: "shoken" },
    { type: "text", text: "です！" },
    { type: "ruby", base: "配信", reading: "はいしん", romaji: "haishin" },
    { type: "ruby", base: "助", reading: "たす", romaji: "tasu" },
    { type: "text", text: "かる " },
    { type: "ruby", base: "草", reading: "くさ", romaji: "kusa" }
  ];

  const toggleEnabled = document.getElementById("toggle-enabled");
  const modeBtns = Array.from(document.querySelectorAll(".seg-btn"));
  const rangeSize = document.getElementById("range-size");
  const sizeValue = document.getElementById("size-value");
  const rangeOpacity = document.getElementById("range-opacity");
  const opacityValue = document.getElementById("opacity-value");
  const toggleHover = document.getElementById("toggle-hover");
  const toggleUsernames = document.getElementById("toggle-usernames");
  const swatches = Array.from(document.querySelectorAll(".swatch"));
  const previewBox = document.getElementById("preview-box");
  const previewBody = document.getElementById("preview-body");
  const previewInput = document.getElementById("preview-input");
  const controlsSection = document.getElementById("controls-section");
  const dictStatus = document.getElementById("dict-status");
  const btnReset = document.getElementById("btn-reset");

  let state = { ...DEFAULT_SETTINGS };
  let currentPreviewSegments = FALLBACK_PREVIEW_SEGMENTS;
  let debounceTimer = null;

  function renderPreviewSegments(segments) {
    currentPreviewSegments = segments;
    while (previewBody.firstChild) {
      previewBody.removeChild(previewBody.firstChild);
    }

    const useRomaji = state.readingMode === "romaji";
    for (const seg of segments) {
      if (seg.type === "ruby" && seg.base && seg.reading) {
        const ruby = document.createElement("ruby");
        ruby.className = "p-ruby";
        ruby.appendChild(document.createTextNode(seg.base));

        const rt = document.createElement("rt");
        rt.className = "p-rt";
        rt.textContent = useRomaji ? (seg.romaji || seg.reading) : seg.reading;
        ruby.appendChild(rt);

        previewBody.appendChild(ruby);
      } else if (seg.text) {
        previewBody.appendChild(document.createTextNode(seg.text));
      }
    }
  }

  async function updateLivePreviewFromInput() {
    const raw = previewInput.value || "";
    if (!raw.trim()) {
      renderPreviewSegments([{ type: "text", text: "" }]);
      return;
    }
    try {
      const res = await ext.runtime.sendMessage({
        type: "ANNOTATE_BATCH",
        texts: [raw]
      });
      if (res && res.ok && res.results && Array.isArray(res.results[raw])) {
        renderPreviewSegments(res.results[raw]);
        refreshStatus();
        return;
      }
    } catch (_err) {}
    renderPreviewSegments([{ type: "text", text: raw }]);
  }

  function renderUI() {
    toggleEnabled.checked = Boolean(state.enabled);
    rangeSize.value = String(state.rtSizePercent);
    sizeValue.textContent = `${state.rtSizePercent}%`;
    rangeOpacity.value = String(state.rtOpacityPercent);
    opacityValue.textContent = `${state.rtOpacityPercent}%`;
    toggleHover.checked = Boolean(state.hoverOnly);
    toggleUsernames.checked = Boolean(state.includeUsernames);

    for (const btn of modeBtns) {
      btn.classList.toggle("active", btn.dataset.mode === state.readingMode);
    }

    for (const btn of swatches) {
      btn.classList.toggle("active", btn.dataset.color === state.colorPreset);
    }

    controlsSection.classList.toggle("disabled", !state.enabled);
    previewBox.classList.toggle("disabled", !state.enabled);
    previewBox.classList.toggle("hover-only", Boolean(state.hoverOnly));
    previewBox.style.setProperty("--preview-rt-size", `${state.rtSizePercent / 100}em`);
    previewBox.style.setProperty("--preview-rt-opacity", String(state.rtOpacityPercent / 100));
    previewBox.style.setProperty(
      "--preview-rt-color",
      state.colorPreset !== "inherit" ? state.colorPreset : "inherit"
    );

    renderPreviewSegments(currentPreviewSegments);
  }

  async function savePatch(patch) {
    state = { ...state, ...patch };
    renderUI();
    try {
      await ext.storage.local.set(patch);
    } catch (_err) {}
  }

  async function refreshStatus() {
    try {
      const status = await ext.runtime.sendMessage({ type: "GET_STATUS" });
      if (status && status.ok) {
        if (status.error) {
          dictStatus.textContent = `Error: ${status.error}`;
        } else if (status.ready) {
          dictStatus.textContent = `Offline • Active (${status.cachedPhrases} cached)`;
        } else if (status.loading) {
          dictStatus.textContent = "Loading dictionary...";
        } else {
          dictStatus.textContent = "Offline • Ready";
        }
      }
    } catch (_err) {
      dictStatus.textContent = "Offline • Ready";
    }
  }

  async function init() {
    try {
      const stored = await ext.storage.local.get(DEFAULT_SETTINGS);
      state = { ...DEFAULT_SETTINGS, ...stored };
    } catch (_err) {
      state = { ...DEFAULT_SETTINGS };
    }
    renderUI();
    refreshStatus();

    toggleEnabled.addEventListener("change", () => {
      savePatch({ enabled: toggleEnabled.checked });
    });

    for (const btn of modeBtns) {
      btn.addEventListener("click", () => {
        savePatch({ readingMode: btn.dataset.mode || "hiragana" });
      });
    }

    rangeSize.addEventListener("input", () => {
      const val = Number(rangeSize.value) || 62;
      sizeValue.textContent = `${val}%`;
      previewBox.style.setProperty("--preview-rt-size", `${val / 100}em`);
    });
    rangeSize.addEventListener("change", () => {
      savePatch({ rtSizePercent: Number(rangeSize.value) || 62 });
    });

    rangeOpacity.addEventListener("input", () => {
      const val = Number(rangeOpacity.value) || 92;
      opacityValue.textContent = `${val}%`;
      previewBox.style.setProperty("--preview-rt-opacity", String(val / 100));
    });
    rangeOpacity.addEventListener("change", () => {
      savePatch({ rtOpacityPercent: Number(rangeOpacity.value) || 92 });
    });

    toggleHover.addEventListener("change", () => {
      savePatch({ hoverOnly: toggleHover.checked });
    });

    toggleUsernames.addEventListener("change", () => {
      savePatch({ includeUsernames: toggleUsernames.checked });
    });

    for (const btn of swatches) {
      btn.addEventListener("click", () => {
        savePatch({ colorPreset: btn.dataset.color || "inherit" });
      });
    }

    previewInput.addEventListener("input", () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(updateLivePreviewFromInput, 120);
    });

    btnReset.addEventListener("click", () => {
      previewInput.value = "初見です！配信助かる 草";
      currentPreviewSegments = FALLBACK_PREVIEW_SEGMENTS;
      savePatch({ ...DEFAULT_SETTINGS });
    });
  }

  init();
})();
