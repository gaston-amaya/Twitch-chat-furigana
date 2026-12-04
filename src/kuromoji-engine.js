"use strict";

const Tokenizer = require("kuromoji/src/Tokenizer");
const DynamicDictionaries = require("kuromoji/src/dict/DynamicDictionaries");

async function browserLoadGzippedBuffer(baseUrl, filename) {
  const url = baseUrl.endsWith("/") ? baseUrl + filename : baseUrl + "/" + filename;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch dictionary file ${filename}: ${response.status}`);
  }
  const decompressedStream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return await new Response(decompressedStream).arrayBuffer();
}

async function createTokenizer(dicPath, customLoader) {
  const loader = customLoader || browserLoadGzippedBuffer;
  const dic = new DynamicDictionaries();

  const [
    baseBuf,
    checkBuf,
    tidBuf,
    tidPosBuf,
    tidMapBuf,
    ccBuf,
    unkBuf,
    unkPosBuf,
    unkMapBuf,
    unkCharBuf,
    unkCompatBuf,
    unkInvokeBuf
  ] = await Promise.all([
    loader(dicPath, "base.dat.gz"),
    loader(dicPath, "check.dat.gz"),
    loader(dicPath, "tid.dat.gz"),
    loader(dicPath, "tid_pos.dat.gz"),
    loader(dicPath, "tid_map.dat.gz"),
    loader(dicPath, "cc.dat.gz"),
    loader(dicPath, "unk.dat.gz"),
    loader(dicPath, "unk_pos.dat.gz"),
    loader(dicPath, "unk_map.dat.gz"),
    loader(dicPath, "unk_char.dat.gz"),
    loader(dicPath, "unk_compat.dat.gz"),
    loader(dicPath, "unk_invoke.dat.gz")
  ]);

  dic.loadTrie(new Int32Array(baseBuf), new Int32Array(checkBuf));
  dic.loadTokenInfoDictionaries(
    new Uint8Array(tidBuf),
    new Uint8Array(tidPosBuf),
    new Uint8Array(tidMapBuf)
  );
  dic.loadConnectionCosts(new Int16Array(ccBuf));
  dic.loadUnknownDictionaries(
    new Uint8Array(unkBuf),
    new Uint8Array(unkPosBuf),
    new Uint8Array(unkMapBuf),
    new Uint8Array(unkCharBuf),
    new Uint32Array(unkCompatBuf),
    new Uint8Array(unkInvokeBuf)
  );

  return new Tokenizer(dic);
}

if (typeof globalThis !== "undefined") {
  globalThis.KuromojiEngine = { createTokenizer };
}
module.exports = { createTokenizer };
