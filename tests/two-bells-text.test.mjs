// Two Bells in plain text: what /api/two-bells says, and what it does when the readings can't be reached.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { twoBellsText } from "../functions/_lib/two-bells-text.js";
import { onRequestGet } from "../functions/api/two-bells.js";

const read = async (f) => JSON.parse(await readFile(new URL(`../public/two-bells/data/${f}.json`, import.meta.url), "utf8"));
const [desk, wire] = [await read("desk"), await read("wire")];

test("every part says where it's from and when it was read, and nothing is broken in the words", () => {
  const text = twoBellsText(desk, wire);
  const parts = text.split(/^## /m).slice(1);
  assert.ok(parts.length >= 5, `${parts.length} parts`);
  for (const part of parts.slice(0, -1)) assert.match(part, /\nSource: .+\. Read \d{4}-\d\d-\d\d \d\d:\d\d UTC\.\n/);
  assert.doesNotMatch(text, /undefined|NaN|null|Infinity|\[object/);
  assert.match(text, /Bitcoin \(BTC\): \$/);
  assert.match(text, /to read, \$[\d.]+ to write, score \d/);
});

test("a reading that isn't there is left out, not made up", () => {
  const text = twoBellsText({ at: desk.at });
  assert.match(text, /^# Two Bells, in plain text/);
  assert.doesNotMatch(text, /undefined|NaN|null|## Coin|## AI models/);
});

test("it never tells anybody what to do", () => {
  const ours = twoBellsText(desk, null);
  assert.doesNotMatch(ours, /\b(buy|sell|should|will rise|will fall)\b/i);
});

test("the address answers in plain text, and says so when the readings can't be reached", async () => {
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async (url) => Response.json(String(url).includes("wire") ? wire : desk);
    const good = await onRequestGet();
    assert.equal(good.status, 200);
    assert.match(good.headers.get("Content-Type"), /^text\/plain/);
    assert.match(await good.text(), /## AI models/);
    globalThis.fetch = async () => new Response("no", { status: 500 });
    const bad = await onRequestGet();
    assert.equal(bad.status, 503);
    assert.match(await bad.text(), /can't be reached right now/);
  } finally {
    globalThis.fetch = real;
  }
});

test("source lines follow desk.json and models with missing write price are skipped", () => {
  const text = twoBellsText(desk, null);
  assert.match(text, new RegExp(`## Coin prices, in US dollars\\n\\nSource: ${desk.coins.source}, ${desk.coins.url}\\.`));
  assert.match(text, new RegExp(`## Dollar coins\\n\\nSource: ${desk.pegs.source}, ${desk.pegs.url}\\.`));

  const swapped = {
    ...desk,
    coins: { ...desk.coins, source: "CoinGecko", url: "https://www.coingecko.com" },
    pegs: { ...desk.pegs, source: "CoinPaprika", url: "https://coinpaprika.com" },
    models: { ...desk.models, list: [{ short: "Broken", maker: "Test", in: 1, score: 99 }, ...desk.models.list] },
  };
  const swappedText = twoBellsText(swapped, null);
  assert.match(swappedText, /## Coin prices, in US dollars\n\nSource: CoinGecko, https:\/\/www\.coingecko\.com\./);
  assert.match(swappedText, /## Dollar coins\n\nSource: CoinPaprika, https:\/\/coinpaprika\.com\./);
  assert.doesNotMatch(swappedText, /Broken|undefined/);
});
