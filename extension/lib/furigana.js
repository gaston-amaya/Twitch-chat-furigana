"use strict";

(function (root) {
  const KANJI_CHAR_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF々〆〇]/;
  // Include ヶ/ヵ so counters like 一ヶ月 stay grouped with adjacent kanji
  const KANJI_CLUSTER_CHAR_REGEX = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF々〆〇ヶヵ]/;

  const HIRA_DIGRAPHS = {
    きゃ: "kya", きゅ: "kyu", きょ: "kyo",
    しゃ: "sha", しゅ: "shu", しょ: "sho",
    ちゃ: "cha", ちゅ: "chu", ちょ: "cho",
    にゃ: "nya", にゅ: "nyu", にょ: "nyo",
    ひゃ: "hya", ひゅ: "hyu", ひょ: "hyo",
    みゃ: "mya", みゅ: "myu", みょ: "myo",
    りゃ: "rya", りゅ: "ryu", りょ: "ryo",
    ぎゃ: "gya", ぎゅ: "gyu", ぎょ: "gyo",
    じゃ: "ja",  じゅ: "ju",  じょ: "jo",
    ぢゃ: "ja",  ぢゅ: "ju",  ぢょ: "jo",
    びゃ: "bya", びゅ: "byu", びょ: "byo",
    ぴゃ: "pya", ぴゅ: "pyu", ぴょ: "pyo",
    ふぁ: "fa",  ふぃ: "fi",  ふぇ: "fe",  ふぉ: "fo",
    てぃ: "ti",  でぃ: "di",  とぅ: "tu",  どぅ: "du",
    うぃ: "wi",  うぇ: "we",  うぉ: "wo",
    ゔぁ: "va",  ゔぃ: "vi",  ゔぇ: "ve",  ゔぉ: "vo"
  };

  const HIRA_MONOGRAPHS = {
    あ: "a",  い: "i",  う: "u",  え: "e",  お: "o",
    か: "ka", き: "ki", く: "ku", け: "ke", こ: "ko",
    さ: "sa", し: "shi", す: "su", せ: "se", そ: "so",
    た: "ta", ち: "chi", つ: "tsu", て: "te", と: "to",
    な: "na", に: "ni", ぬ: "nu", ね: "ne", の: "no",
    は: "ha", ひ: "hi", ふ: "fu", へ: "he", ほ: "ho",
    ま: "ma", み: "mi", む: "mu", め: "me", も: "mo",
    や: "ya", ゆ: "yu", よ: "yo",
    ら: "ra", り: "ri", る: "ru", れ: "re", ろ: "ro",
    わ: "wa", ゐ: "wi", ゑ: "we", を: "wo", ん: "n",
    が: "ga", ぎ: "gi", ぐ: "gu", げ: "ge", ご: "go",
    ざ: "za", じ: "ji", ず: "zu", ぜ: "ze", ぞ: "zo",
    だ: "da", ぢ: "ji", づ: "zu", で: "de", ど: "do",
    ば: "ba", び: "bi", ぶ: "bu", べ: "be", ぼ: "bo",
    ぱ: "pa", ぴ: "pi", ぷ: "pu", ぺ: "pe", ぽ: "po",
    ゔ: "vu",
    ぁ: "a",  ぃ: "i",  ぅ: "u",  ぇ: "e",  ぉ: "o",
    ゃ: "ya", ゅ: "yu", ょ: "yo", ゎ: "wa", ゕ: "ka", ゖ: "ke"
  };

  function hasKanji(text) {
    return Boolean(text && KANJI_CHAR_REGEX.test(text));
  }

  function katakanaToHiragana(str) {
    if (!str) return "";
    let out = "";
    for (let i = 0; i < str.length; i++) {
      const code = str.charCodeAt(i);
      if (code >= 0x30a1 && code <= 0x30f6) {
        out += String.fromCharCode(code - 0x60);
      } else {
        out += str[i];
      }
    }
    return out;
  }

  function hiraganaToRomaji(hiraStr) {
    if (!hiraStr) return "";
    const str = katakanaToHiragana(hiraStr);
    let out = "";
    let sokuon = false;

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === "っ") {
        sokuon = true;
        continue;
      }

      if (ch === "ー") {
        const lastChar = out[out.length - 1];
        if (lastChar && "aeiou".includes(lastChar)) {
          out += lastChar;
        }
        continue;
      }

      let syllable = null;
      let consumed = 1;
      if (i + 1 < str.length) {
        const pair = str.slice(i, i + 2);
        if (HIRA_DIGRAPHS[pair]) {
          syllable = HIRA_DIGRAPHS[pair];
          consumed = 2;
        }
      }
      if (!syllable && HIRA_MONOGRAPHS[ch]) {
        syllable = HIRA_MONOGRAPHS[ch];
      }

      if (syllable) {
        if (sokuon) {
          if (syllable.startsWith("ch")) {
            out += "t";
          } else if (!"aeiou".includes(syllable[0])) {
            out += syllable[0];
          }
          sokuon = false;
        }

        // Use n' before vowels or y (e.g. ふんいき -> fun'iki)
        if (ch === "ん" && i + 1 < str.length) {
          const nextCh = str[i + 1];
          const nextRom = HIRA_MONOGRAPHS[nextCh] || "";
          if (nextRom && "aeiouy".includes(nextRom[0])) {
            syllable = "n'";
          }
        }

        out += syllable;
        i += consumed - 1;
      } else {
        sokuon = false;
        out += ch;
      }
    }
    return out;
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function makeRubySegment(base, readingHira) {
    return {
      type: "ruby",
      base,
      reading: readingHira,
      romaji: hiraganaToRomaji(readingHira)
    };
  }

  // Splits surface text so furigana is placed only over kanji, leaving okurigana as plain text
  function alignToken(surface, readingKatakana) {
    if (!surface) return [];
    if (!hasKanji(surface) || !readingKatakana || readingKatakana === "*") {
      return [{ type: "text", text: surface }];
    }

    const readingHira = katakanaToHiragana(readingKatakana);
    if (!readingHira || readingHira === surface) {
      return [{ type: "text", text: surface }];
    }

    const parts = [];
    for (const ch of surface) {
      const isKanjiPart = KANJI_CLUSTER_CHAR_REGEX.test(ch);
      if (parts.length > 0 && parts[parts.length - 1].isKanji === isKanjiPart) {
        parts[parts.length - 1].text += ch;
      } else {
        parts.push({ isKanji: isKanjiPart, text: ch });
      }
    }

    if (parts.length === 1 && parts[0].isKanji) {
      return [makeRubySegment(surface, readingHira)];
    }

    let pattern = "^";
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].isKanji) {
        const hasLaterKanji = parts.slice(i + 1).some((p) => p.isKanji);
        pattern += hasLaterKanji ? "(.+?)" : "(.+)";
      } else {
        const kanaNorm = katakanaToHiragana(parts[i].text);
        pattern += escapeRegex(kanaNorm);
      }
    }
    pattern += "$";

    try {
      const regex = new RegExp(pattern);
      const match = readingHira.match(regex);
      if (match) {
        const segments = [];
        let groupIdx = 1;
        for (let i = 0; i < parts.length; i++) {
          if (parts[i].isKanji) {
            const subReading = match[groupIdx++];
            segments.push(makeRubySegment(parts[i].text, subReading));
          } else {
            segments.push({ type: "text", text: parts[i].text });
          }
        }
        return mergeAdjacentTextSegments(segments);
      }
    } catch (_err) {}

    let sStart = 0;
    let sEnd = surface.length;
    let rStart = 0;
    let rEnd = readingHira.length;
    const surfaceHira = katakanaToHiragana(surface);

    while (
      sStart < sEnd &&
      rStart < rEnd &&
      !KANJI_CHAR_REGEX.test(surface[sStart]) &&
      surfaceHira[sStart] === readingHira[rStart]
    ) {
      sStart++;
      rStart++;
    }
    while (
      sEnd > sStart &&
      rEnd > rStart &&
      !KANJI_CHAR_REGEX.test(surface[sEnd - 1]) &&
      surfaceHira[sEnd - 1] === readingHira[rEnd - 1]
    ) {
      sEnd--;
      rEnd--;
    }

    const segments = [];
    if (sStart > 0) {
      segments.push({ type: "text", text: surface.slice(0, sStart) });
    }
    const coreBase = surface.slice(sStart, sEnd);
    const coreReading = readingHira.slice(rStart, rEnd);
    if (coreBase && coreReading && hasKanji(coreBase)) {
      segments.push(makeRubySegment(coreBase, coreReading));
    } else if (coreBase) {
      segments.push({ type: "text", text: coreBase });
    }
    if (sEnd < surface.length) {
      segments.push({ type: "text", text: surface.slice(sEnd) });
    }
    return mergeAdjacentTextSegments(segments);
  }

  function mergeAdjacentTextSegments(segments) {
    const merged = [];
    for (const seg of segments) {
      if (!seg) continue;
      if (
        seg.type === "text" &&
        merged.length > 0 &&
        merged[merged.length - 1].type === "text"
      ) {
        merged[merged.length - 1].text += seg.text;
      } else {
        merged.push(seg);
      }
    }
    return merged;
  }

  // Common stream compounds that IPADIC splits into separate tokens
  const TWO_TOKEN_OVERRIDES = {
    "初|見": { surface_form: "初見", reading: "ショケン" },
    "同|接": { surface_form: "同接", reading: "ドウセツ" },
    "一|ヶ月": { surface_form: "一ヶ月", reading: "イッカゲツ" },
    "六|ヶ月": { surface_form: "六ヶ月", reading: "ロッカゲツ" },
    "十|ヶ月": { surface_form: "十ヶ月", reading: "ジュッカゲツ" },
    "配信|主": { surface_form: "配信主", reading: "ハイシンヌシ" },
    "放送|主": { surface_form: "放送主", reading: "ホウソウヌシ" }
  };

  function normalizeTokens(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      if (i + 1 < tokens.length) {
        const key = `${tokens[i].surface_form}|${tokens[i + 1].surface_form}`;
        if (TWO_TOKEN_OVERRIDES[key]) {
          out.push(TWO_TOKEN_OVERRIDES[key]);
          i++;
          continue;
        }
      }
      out.push(tokens[i]);
    }
    return out;
  }

  function tokensToSegments(tokens) {
    if (!Array.isArray(tokens) || tokens.length === 0) return [];
    const normalized = normalizeTokens(tokens);
    const all = [];
    for (const token of normalized) {
      const aligned = alignToken(token.surface_form, token.reading);
      for (const seg of aligned) {
        all.push(seg);
      }
    }
    return mergeAdjacentTextSegments(all);
  }

  const api = {
    hasKanji,
    katakanaToHiragana,
    hiraganaToRomaji,
    alignToken,
    tokensToSegments
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.FuriganaUtils = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
