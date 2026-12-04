"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { Readable } = require("stream");

require("../extension/lib/kuromoji-engine.js");
const FuriganaUtils = require("../extension/lib/furigana.js");

const { KuromojiEngine } = globalThis;

function segmentsToMarkup(segments) {
  return segments
    .map((s) => (s.type === "ruby" ? `<ruby>${s.base}<rt>${s.reading}</rt></ruby>` : s.text))
    .join("");
}

async function nodeStreamGzipLoader(dicDir, filename) {
  const filePath = path.join(dicDir, filename);
  const webReadable = Readable.toWeb(fs.createReadStream(filePath));
  const decompressed = webReadable.pipeThrough(new DecompressionStream("gzip"));
  return await new Response(decompressed).arrayBuffer();
}

async function runTests() {
  console.log("Loading dictionary...");
  const t0 = performance.now();
  const dictDir = path.join(__dirname, "..", "extension", "dict");
  const tokenizer = await KuromojiEngine.createTokenizer(dictDir, nodeStreamGzipLoader);
  const loadMs = (performance.now() - t0).toFixed(1);
  console.log(`Loaded dictionary in ${loadMs} ms`);

  console.log("Checking tokenization and okurigana alignment...");
  const testCases = [
    {
      input: "初見です！よろしくお願いします",
      expected: "<ruby>初見<rt>しょけん</rt></ruby>です！よろしくお<ruby>願<rt>ねが</rt></ruby>いします"
    },
    {
      input: "配信助かる 草",
      expected: "<ruby>配信<rt>はいしん</rt></ruby><ruby>助<rt>たす</rt></ruby>かる <ruby>草<rt>くさ</rt></ruby>"
    },
    {
      input: "可愛いすぎw",
      expected: "<ruby>可愛<rt>かわい</rt></ruby>いすぎw"
    },
    {
      input: "お疲れ様でした！",
      expected: "お<ruby>疲<rt>つか</rt></ruby>れ<ruby>様<rt>さま</rt></ruby>でした！"
    },
    {
      input: "申し込みました",
      expected: "<ruby>申<rt>もう</rt></ruby>し<ruby>込<rt>こ</rt></ruby>みました"
    },
    {
      input: "ゴミ箱に捨てた",
      expected: "ゴミ<ruby>箱<rt>ばこ</rt></ruby>に<ruby>捨<rt>す</rt></ruby>てた"
    },
    {
      input: "日本語の勉強をしています",
      expected: "<ruby>日本語<rt>にほんご</rt></ruby>の<ruby>勉強<rt>べんきょう</rt></ruby>をしています"
    },
    {
      input: "peepoHappy ナイスプレイ！ GG",
      expected: "peepoHappy ナイスプレイ！ GG"
    }
  ];

  for (const tc of testCases) {
    const tokens = tokenizer.tokenize(tc.input);
    const segments = FuriganaUtils.tokensToSegments(tokens);
    const actual = segmentsToMarkup(segments);
    assert.strictEqual(actual, tc.expected, `Mismatch for "${tc.input}"`);
  }

  console.log("Checking romaji conversion...");
  assert.strictEqual(FuriganaUtils.hiraganaToRomaji("しょけん"), "shoken");
  assert.strictEqual(FuriganaUtils.hiraganaToRomaji("いっかげつ"), "ikkagetsu");
  assert.strictEqual(FuriganaUtils.hiraganaToRomaji("ふんいき"), "fun'iki");
  assert.strictEqual(FuriganaUtils.hiraganaToRomaji("おちゃ"), "ocha");
  assert.strictEqual(FuriganaUtils.hiraganaToRomaji("まっちゃ"), "matcha");

  console.log("Checking manifest and extension files...");
  const extDir = path.join(__dirname, "..", "extension");
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, "manifest.json"), "utf8"));
  assert.strictEqual(manifest.manifest_version, 3);
  assert.ok(manifest.description.length <= 132, "Manifest description must be <= 132 chars for AMO");
  assert.ok(manifest.browser_specific_settings.gecko.id);
  assert.deepStrictEqual(manifest.browser_specific_settings.gecko.data_collection_permissions, {
    required: ["none"]
  });

  const requiredFiles = [
    ...manifest.background.scripts,
    ...manifest.content_scripts[0].js,
    ...manifest.content_scripts[0].css,
    manifest.action.default_popup,
    manifest.icons["48"],
    manifest.icons["96"],
    manifest.icons["128"],
    "popup.css",
    "popup.js",
    "dict/base.dat.gz",
    "dict/tid.dat.gz"
  ];
  for (const rel of requiredFiles) {
    const full = path.join(extDir, rel);
    assert.ok(fs.existsSync(full), `Missing required extension file: ${rel}`);
  }

  for (const scriptRel of ["background.js", "content.js", "popup.js", "lib/furigana.js", "lib/kuromoji-engine.js"]) {
    const code = fs.readFileSync(path.join(extDir, scriptRel), "utf8");
    assert.ok(!/\.innerHTML\s*=/.test(code), `Disallowed innerHTML assignment found in ${scriptRel}`);
    assert.ok(!/\beval\s*\(/.test(code), `Disallowed eval() found in ${scriptRel}`);
  }

  console.log("All checks passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
