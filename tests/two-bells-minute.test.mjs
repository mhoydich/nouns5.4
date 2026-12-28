// Two Bells, the minute: what gets said, and who says it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { cost, minute, movers, percent, pick, rangAt, seconds } from "../public/two-bells/lib/minute.js";
import { choose, speaker } from "../public/two-bells/lib/voices.js";
import { dailyMoves, unusual } from "../public/two-bells/lib/sums.js";

const read = async f => JSON.parse(await readFile(new URL(`../public/two-bells/data/${f}.json`, import.meta.url), "utf8"));
const [D, W, Y] = [await read("desk"), await read("wire"), await read("year")], now = D.coins.at, days = dailyMoves(Y.closes.BTC, now - 864e5);
const by = [...D.models.list].filter(m => m.score != null), best = [...by].sort((a, b) => b.score - a.score)[0], cheap = by.filter(m => m !== best && m.in > 0).sort((a, b) => a.in - b.in)[0];
const full = over => ({ now, hour: 19, minute: 5, weekday: "Sunday", quiet: true, last: null, btc: { price: 48491.2, d1: -1.6 }, odds: unusual(-1.6, days), coins: D.coins.list, pegged: D.pegs.list.map(p => p.id), blocks: () => ({ solana: 71, tezos: 4, ethereum: 2, bitcoin: 0, bitcoinAge: 11 * 60e3 }), best, cheap, arrivals: [...D.models.list].sort((a, b) => b.listed - a.listed), lights: D.lights.list, wire: W, ...over });
const words = l => typeof l.text === "function" ? l.text() : l.text;

test("everything there: ten lines, about a minute, nothing broken in the words", () => {
  const L = minute(full()); assert.deepEqual(L.map(l => l.plate), ["clock", "week", "year", "board", "lanes", "shelf", "arrivals", "lamps", "wire", "close"]);
  const all = L.map(words).join(" "); assert.doesNotMatch(all, /undefined|NaN|null|Infinity|\[object/); assert.doesNotMatch(all, /—/);
  const long = L.reduce((s, l) => s + seconds(words(l)), 0); assert.ok(long > 45 && long < 75, `${long} seconds`);
  assert.equal(words(L[0]), "It’s 7:05 on Sunday evening in El Segundo. Both bells are quiet."); assert.equal(words(L[1]), "Bitcoin is $48,491, down 1.6% since this time yesterday.");
  assert.match(words(L[4]), /^Since we started talking, Solana has made about 70 blocks, Tezos four and Ethereum two\. Bitcoin’s last one was 11 minutes ago\.$/);
  assert.ok(L.every((l, i) => !i || l.who !== L[i - 1].who), "they take turns");
});
test("nothing there: it still opens and closes, and makes nothing up", () => {
  const L = minute({ now, hour: 0, minute: 0, weekday: "Monday" }); assert.deepEqual(L.map(l => l.plate), ["clock", "close"]); assert.equal(words(L[0]), "It’s 12 o’clock on Monday night in El Segundo. This is Two Bells.");
});
test("it never tells anybody what to do, or what comes next", () => {
  for (const d1 of [-22, -1.6, 0.01, 3, 19]) for (const l of minute(full({ btc: { price: 5e4, d1 }, odds: unusual(d1, days) }))) if (l.plate !== "wire") assert.doesNotMatch(words(l), /\b(buy|sell|should|will (rise|fall|go)|soon|moon|bull|bear|opportunit|invest)\b/i);
});
test("a big day is called news, and an ordinary one isn't", () => {
  const line = d1 => words(minute(full({ btc: { price: 5e4, d1 }, odds: unusual(d1, days) })).find(l => l.plate === "year"));
  assert.match(line(40), /on any of the last 365 days\. That one’s news/); assert.match(line(-0.4), /So, an ordinary day/);
});
test("a bell that rang comes first, and trouble is named", () => {
  const now = minute(full({ last: { now: true, when: "7:01 this evening", kind: "service", subject: "OpenAI", text: "OpenAI reports a major outage." } }));
  assert.match(words(now[0]), /One of the bells has rung\.$/); assert.equal(now[1].plate, "bell"); assert.equal(words(now[1]), "It rang at 7:01 this evening. OpenAI reports a major outage.");
  const before = minute(full({ last: { now: false, when: "2:09 this afternoon", kind: "rate", subject: "DeepSeek V4.1 Flash", text: "…", facts: { side: "in", from: 0.15, to: 0.02 } } }));
  assert.match(words(before[0]), /Both bells are quiet\.$/); assert.equal(words(before[1]), "The last bell rang at 2:09 this afternoon. DeepSeek V4.1 Flash went from 15 cents to 2 cents to read a million tokens.");
  const lights = D.lights.list.map((l, i) => i === 1 ? { ...l, state: "minor", words: "Partially Degraded Service" } : l), lamp = words(minute(full({ lights })).find(l => l.plate === "lamps"));
  assert.equal(lamp, `${lights[1].name} says: Partially Degraded Service. The other six AI services say they’re working.`);
});
test("coins that are built to stand still are left out", () => {
  const syms = movers(D.coins.list, D.pegs.list.map(p => p.id)).map(c => c.sym); for (const s of ["USDT", "USDC", "DAI", "WETH", "XAUT"]) assert.ok(!syms.includes(s), s); for (const s of ["BTC", "ETH", "SOL", "XTZ"]) assert.ok(syms.includes(s), s);
});
test("the wire takes the newest thing from a name you'd know", () => {
  const items = [{ from: "Somebody’s blog", title: "A", t: now }, { from: "Federal Reserve", title: "B", t: now - 2 * 864e5 }, { from: "SEC", title: "C", t: now - 30 * 864e5 }]; assert.equal(pick(items, now).title, "B"); assert.equal(pick(items.slice(2), now), null);
});
test("when a bell rang, the way you'd say it", () => {
  const at = (hour, minute, day) => ({ hour, minute, day }), today = { day: "b" };
  assert.equal(rangAt(at(14, 9, "b"), today), "2:09 this afternoon"); assert.equal(rangAt(at(10, 0, "b"), today), "10 o’clock this morning"); assert.equal(rangAt(at(22, 5, "b"), today), "10:05 tonight");
  assert.equal(rangAt(at(2, 30, "b"), today), "2:30 this morning"); assert.equal(rangAt(at(23, 41, "a"), today), "11:41 last night"); assert.equal(rangAt(at(9, 15, "a"), today), "9:15 yesterday morning");
});
test("money and moves in words", () => { assert.equal(cost(0.3), "30 cents"); assert.equal(cost(0.035), "3.5 cents"); assert.equal(cost(4), "$4"); assert.equal(cost(1.2), "$1.20"); assert.equal(percent(-1.56), "1.6%"); assert.equal(percent(12.4), "12%"); });

const v = (name, lang = "en-US", localService = true, voiceURI = name) => ({ name, lang, localService, voiceURI });
const cast = list => { const c = choose(list); return [c.Calendar.voice?.name, c.Calculator.voice?.name, c.Calendar.pitch === c.Calculator.pitch]; };
test("a Mac's joke voices don't read the news", () => {
  assert.deepEqual(cast([v("Albert"), v("Alice", "it-IT"), v("Bad News"), v("Bahh"), v("Bells"), v("Daniel", "en-GB"), v("Eddy (English (US))"), v("Fred"), v("Grandma (English (US))"), v("Karen", "en-AU"), v("Moira", "en-IE"), v("Rishi", "en-IN"), v("Samantha"), v("Zarvox")]), ["Samantha", "Daniel", true]);
});
test("better recordings win, and other machines work too", () => {
  assert.deepEqual(cast([v("Samantha"), v("Ava (Premium)"), v("Evan (Enhanced)"), v("Daniel", "en-GB")]), ["Ava (Premium)", "Evan (Enhanced)", true]);
  assert.deepEqual(cast([v("Microsoft David - English (United States)"), v("Microsoft Mark - English (United States)"), v("Microsoft Zira - English (United States)")]), ["Microsoft Zira - English (United States)", "Microsoft Mark - English (United States)", true]);
  assert.deepEqual(cast([v("English United States", "en_US", true, "en-us-x"), v("Deutsch", "de_DE")]), ["English United States", "English United States", false]);
  assert.deepEqual(cast([]), [undefined, undefined, false]);
});
test("a voice that never finishes, or never starts, doesn't stop the show", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] }); globalThis.SpeechSynthesisUtterance = class { constructor(x) { this.text = x; } }; let said = [], cancelled = 0;
  const s = speaker({ getVoices: () => [], speak: u => said.push(u), cancel: () => cancelled++ }), got = [];
  s.say("Calendar", "one", 3, ok => got.push(ok)); t.mock.timers.tick(4000); assert.deepEqual(got, [false]);                         // never started
  s.say("Calendar", "two", 3, ok => got.push(ok)); said.at(-1).onstart(); t.mock.timers.tick(7400); assert.deepEqual(got, [false, true]);   // started, never said it had finished
  s.say("Calendar", "three", 3, ok => got.push(ok)); said.at(-1).onstart(); said.at(-1).onend(); said.at(-1).onend(); assert.deepEqual(got, [false, true, true]);
  s.say("Calendar", "four", 3, ok => got.push(ok)); s.stop(); said.at(-1).onend(); t.mock.timers.tick(9e4); assert.equal(got.length, 3); delete globalThis.SpeechSynthesisUtterance;
});
