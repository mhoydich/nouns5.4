// minute-page.js: the set. It takes the readings, writes the minute, and plays it: words, picture and voice together.
import { desk } from "./data.js";
import { watch } from "./watch.js";
import { DAY, FOUR, HOUR, arrow, dailyMoves, move, price, unusual } from "./sums.js";
import { age, array, bellSound, coinQuote, el, external, freshValue, modelPair, pacificParts, reading, readSetting, timeLabel, writeSetting } from "./furniture.js";
import { minute, movers, pick, rangAt, seconds, tidy } from "./minute.js";
import { screen } from "./film.js";
import { speaker } from "./voices.js";

const $ = id => document.getElementById(id), body = document.body, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const film = screen($("screen"), { calm }), bell = bellSound(), voice = speaker(), PT = "America/Los_Angeles", BOARDS = ["blockchain", "intelligence"];
const says = (o, t = Date.now()) => new Intl.DateTimeFormat("en-US", { timeZone: PT, ...o }).format(t);
let speaking = readSetting("minute-voices", true), state = "ready", wall = false, lines = [], at = 0, from = 0, first = {}, began = 0, lasts = 0, timer = 0, facts = null, lock = null, ends = 0;

for (const [who, day] of [["Calendar", 11], ["Calculator", 12]]) if (typeof OfficeNoun !== "undefined") $("desk").querySelector(`[data-speaker="${who}"]`).innerHTML = OfficeNoun.svg(OfficeNoun.forDay(day)).replace(/<rect\b(?=[^>]*\bwidth\s*=\s*["']100%["'])[^>]*>/i, "");

// ------------------------------------------------------------------ what the desk knows right now
// Blocks since the minute began. Null if we weren't listening then, or the line's gone quiet since. Solana goes by its own numbering, because at five a second a few get past us.
const QUIET = { solana: 8e3, tezos: 40e3, ethereum: 40e3, bitcoin: Infinity };
const landed = id => { const b = desk.get("blocks")?.value?.[id]; const now = Date.now(); return !first[id] || !b?.height || now - b.at > QUIET[id] ? null : id === "solana" ? b.height - first[id] : array(b.seen).filter(t => t >= from && t <= now).length; };
const begin = () => { const B = desk.get("blocks")?.value; from = Date.now(); first = Object.fromEntries(FOUR.map(c => [c.id, B?.[c.id]?.height || 0])); const mine = first; desk.pulse().then(() => { const h = desk.get("blocks")?.value?.solana?.height; if (h && Date.now() - from < 2500) mine.solana = h; }); };
setInterval(() => { if (state === "playing" && [at, at + 1].some(i => lines[i]?.plate === "lanes")) desk.pulse(); }, 1500);      // so the count's fresh when they get to it
function gather() {
  const now = Date.now(), p = pacificParts(now), q = coinQuote("bitcoin"), closes = freshValue("year")?.BTC, days = array(closes).length ? dailyMoves(closes) : [];
  const btc = q.state !== "late" && Number.isFinite(q.value) ? { price: q.value, d1: q.d1 } : null, coins = freshValue("coins"), models = array(freshValue("models")).filter(m => m?.in > 0);
  const states = BOARDS.map(b => watch.bell(b).state), rang = BOARDS.flatMap(b => watch.book(b)).filter(x => x.by !== "practice" && x.t <= now && now - x.t < DAY).sort((a, b) => b.t - a.t || (a.facts?.side === "in" ? -1 : 1))[0];
  const last = rang ? { ...rang, now: now - rang.t < HOUR, when: rangAt({ ...pacificParts(rang.t), day: says({ dateStyle: "short" }, rang.t) }, { day: says({ dateStyle: "short" }, now) }) } : null;
  return {
    now, hour: p.hour, minute: p.minute, weekday: says({ weekday: "long" }), last, quiet: states.every(x => x === "quiet"), states,
    btc, odds: btc && days.length ? unusual(btc.d1, days) : null, days, week: array(coins).find(c => c.sym === "BTC")?.week || [],
    coins, pegged: array(desk.get("pegs")?.value).map(c => c.id),
    blocks: desk.get("blocks")?.value ? () => ({ solana: landed("solana"), tezos: landed("tezos"), ethereum: landed("ethereum"), bitcoin: landed("bitcoin"), bitcoinAge: Date.now() - (desk.get("blocks").value.bitcoin?.at || NaN) }) : null,
    ...modelPair(models), arrivals: [...models].filter(m => m.listed <= now).sort((a, b) => b.listed - a.listed), lights: freshValue("lights"), wire: desk.get("wire")?.value || null
  };
}
const picture = (plate, s) => ({
  clock: () => ({ title: "The minute", lines: [says({ weekday: "long" }, s.now), says({ month: "long", day: "numeric" }, s.now), "El Segundo"], time: pacificParts, from: state === "playing" ? from : 0 }),
  bell: () => ({ last: s.last }),
  week: () => ({ points: s.week.length ? [...s.week.slice(0, -1), s.btc.price] : [], price: s.btc.price, d1: s.btc.d1, weekday: new Date(new Date(s.now).toLocaleString("en-US", { timeZone: PT })).getDay() }),
  year: () => ({ days: s.days, now: s.btc.d1 }),
  board: () => ({ coins: movers(s.coins, s.pegged) }),
  lanes: () => ({ from, landed, blocks: () => desk.get("blocks")?.value }),
  shelf: () => ({ best: s.best, cheap: s.cheap }),
  arrivals: () => { const fresh = s.arrivals.filter(m => s.now - m.listed < 7 * DAY); return { models: (fresh.length >= 3 ? fresh : s.arrivals).slice(0, 6), fresh: fresh.length }; },
  lamps: () => ({ lights: s.lights }),
  wire: () => ({ items: [pick(s.wire?.blockchain, s.now), pick(s.wire?.intelligence, s.now)].filter(Boolean) }),
  close: () => ({ title: "That’s it", lines: [`${Math.round((Date.now() - from) / 1000)} seconds`], time: pacificParts, from, until: Date.now() })
})[plate]?.() || {};
const ALT = { clock: "A clock, showing the time in El Segundo", bell: "What the last bell was for", week: "Bitcoin’s price over the past week, as a line", year: "A year of days, with the ones that moved further than now lit up", board: "Coins spread out by how far each one has moved in a day", lanes: "Blocks landing on four chains", shelf: "How many novels a dollar reads, as two shelves of books", arrivals: "A list of the newest AI models with their prices", lamps: "Seven lamps, one for each AI service", wire: "Two headlines being typed", close: "A clock, with the minute that went by marked around it" };

// ------------------------------------------------------------------ playing it
const words = l => typeof l.text === "function" ? l.text() : l.text;
function credit(keys) {
  const r = keys.map(k => reading(k)).find(r => r?.source); if (!r) return $("credit").replaceChildren();
  $("credit").replaceChildren(external(r.url, r.source), ` · ${age(r.at)}`);
}
function beats() {
  $("beats").replaceChildren(...lines.map((l, i) => { const b = el("button", { type: "button", "aria-label": `Line ${i + 1} of ${lines.length}: ${ALT[l.plate]}` }, el("i")); b.addEventListener("click", () => { if (wall) return; if (!from || state === "ready" || state === "over") begin(); state = "playing"; label(); go(i); }); return b; }));
}
function mark() { [...$("beats").children].forEach((b, i) => b.firstChild.style.setProperty("--done", i < at ? 1 : i > at || state === "ready" ? 0 : state === "over" ? 1 : Math.min(1, (Date.now() - began) / (lasts * 1000)))); }
function say(who, copy) { $("who").textContent = who; $("words").textContent = copy; for (const n of $("desk").querySelectorAll("[data-speaker]")) n.classList.toggle("speaking", state === "playing" && n.dataset.speaker === who); }

function write() {
  facts = gather(); lines = minute(facts); beats();
  $("lines").replaceChildren(...lines.map(l => { const r = l.from.map(k => reading(k)).find(r => r?.source), links = array(l.items).map(i => external(i.url, tidy(i.title))); return el("li", {}, el("small", { class: "tb-meta" }, l.who), l.plate === "lanes" ? "Then they count the blocks that landed while they were talking." : words(l), links.length ? el("small", { class: "tb-meta" }, links.flatMap((a, i) => i ? [" · ", a] : [a])) : r ? el("small", { class: "tb-meta" }, external(r.url, r.source), ` · ${age(r.at)}`) : null); }));
}
function halt() { clearTimeout(timer); voice?.stop(); }
function go(i) {
  halt(); if (i >= lines.length) return finish();
  at = i; const l = lines[i], copy = words(l), next = () => { if (state === "playing" && at === i) go(i + 1); };
  began = Date.now(); lasts = seconds(copy) * (wall ? 1.15 : 1);
  film.show(l.plate, picture(l.plate, facts)); $("screen").setAttribute("aria-label", ALT[l.plate]); say(l.who, copy); credit(l.from); mark();
  if (l.plate === "clock" && !wall && speaking) { bell.strike("blockchain", 0.05); setTimeout(() => { if (state === "playing" && at === i) bell.strike("intelligence", 0.05); }, 700); }
  if (l.plate === "close" && !wall && speaking) bell.strike("intelligence", 0.03);
  if (speaking && !wall && voice) {
    const wait = l.plate === "clock" ? 1300 : 120;
    timer = setTimeout(() => voice.say(l.who, copy, lasts, ok => { if (state !== "playing" || at !== i) return; if (ok) timer = setTimeout(next, 260); else timer = setTimeout(next, Math.max(400, lasts * 1000 - (Date.now() - began))); }), wait); lasts += wait / 1000 + 0.3;
  } else timer = setTimeout(next, lasts * 1000);
}
function start() { begin(); state = "playing"; write(); label(); go(0); awake(true); }
function finish() {
  if (wall) { begin(); write(); return go(0); }
  state = "over"; mark(); label(); say("Calculator", words(lines.at(-1))); awake(false); $("play").focus({ preventScroll: true });
}
function pause() { halt(); state = "paused"; label(); say($("who").textContent, $("words").textContent); awake(false); }
function resume() { state = "playing"; label(); go(at); awake(true); }
function label() {
  $("desk").classList.toggle("lamp-on", state === "playing");
  $("play").textContent = state === "playing" ? "Pause" : state === "paused" ? "Carry on" : state === "over" ? "Again, with new numbers" : "Play the minute";
  $("voice").textContent = !voice ? "No voices here" : speaking ? "Voices on" : "Voices off"; $("voice").disabled = !voice; $("voice").setAttribute("aria-pressed", String(!!(speaking && voice)));
}
async function awake(on) { try { if (on && !lock) { lock = await navigator.wakeLock?.request("screen"); lock?.addEventListener("release", () => { lock = null; }); } else if (!on) { await lock?.release(); lock = null; } } catch { lock = null; } }

$("play").addEventListener("click", () => { void bell.resume(); if (speaking && state !== "playing") voice?.unlock(); if (state === "playing") pause(); else if (state === "paused") resume(); else start(); });
$("voice").addEventListener("click", () => { speaking = !speaking; if (speaking) { void bell.resume(); voice?.unlock(); } writeSetting("minute-voices", speaking); label(); if (state === "playing") go(at); });
function hang(on) {
  if (wall === on) return; wall = on; body.toggleAttribute("data-wall", on); halt();
  if (on) { scrollTo(0, 0); document.documentElement.requestFullscreen?.().catch(() => {}); ends = Date.now(); start(); }
  else { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); state = "ready"; label(); ready(); awake(false); $("wall").focus({ preventScroll: true }); }
}
$("wall").addEventListener("click", e => { e.stopPropagation(); hang(true); });
document.addEventListener("click", () => { if (wall && Date.now() - ends > 600) hang(false); });
document.addEventListener("fullscreenchange", () => { if (wall && !document.fullscreenElement && Date.now() - ends > 1500) hang(false); });
document.addEventListener("keydown", e => {
  if (e.target.closest("input, select, textarea, summary, a") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape" && wall) hang(false);
  else if (e.key === " " && !e.target.closest("button")) { e.preventDefault(); if (!wall) $("play").click(); }
  else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && lines.length && !wall && state !== "ready") { state = "playing"; label(); go(Math.max(0, Math.min(lines.length - 1, at + (e.key === "ArrowRight" ? 1 : -1)))); }
});
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (state === "playing" && !wall) pause(); } else { bell.returnToPage(); if (wall) awake(true); } });
$("send").addEventListener("click", async () => {
  const url = "https://www.industrynext.xyz/two-bells/minute/", copy = "Blockchains and AI in about a minute, read out by a Calendar and a Calculator.";
  try { if (navigator.share) await navigator.share({ title: "The minute", text: copy, url }); else { await navigator.clipboard.writeText(url); $("live").textContent = $("send").textContent = "Link copied"; setTimeout(() => { $("send").textContent = "Send the minute"; }, 2000); } } catch {}
});

// ------------------------------------------------------------------ the strip along the bottom
function crawl() {
  const coins = movers(freshValue("coins"), array(desk.get("pegs")?.value).map(c => c.id)).slice(0, 18), models = array(freshValue("models")).filter(m => m.score != null).sort((a, b) => b.score - a.score).slice(0, 8), news = desk.get("wire")?.value;
  const bits = [], bit = (board, name, copy) => bits.push(el("span", { "data-board": board }, el("b", {}, name), ` ${copy}`));
  coins.forEach(c => bit("blockchain", c.sym, `${price(c.price)} ${arrow(c.d1)} ${move(Math.abs(c.d1), 1).replace("+", "")}`));
  array(news?.blockchain).slice(0, 3).forEach(i => bit("blockchain", i.from, tidy(i.title)));
  models.forEach(m => bit("intelligence", m.short, `$${+m.in.toFixed(2)} in, $${+m.out.toFixed(2)} out`));
  array(news?.intelligence).slice(0, 3).forEach(i => bit("intelligence", i.from, tidy(i.title)));
  if (!bits.length) return; const track = $("crawl").firstElementChild; track.replaceChildren(...bits, ...bits.map(b => b.cloneNode(true)));
  track.style.setProperty("--crawl", `${Math.max(30, track.scrollWidth / 2 / 58)}s`);
}

// ------------------------------------------------------------------ before anybody presses play
let settled = false;
function ready() {
  if (state !== "ready" || wall) return; facts = gather(); const enough = facts.btc && facts.odds && facts.coins && facts.lights;
  film.show("clock", picture("clock", facts));
  if (enough || settled) { write(); say("Calendar", "Blockchains and AI, in about a minute. We write it when you press play."); mark(); }
}
watch.start(); desk.start(["coins", "live", "year", "blocks", "pegs", "models", "lights", "wire", "history"]);
for (const k of ["coins", "year", "lights", "models", "wire", "history"]) desk.on(k, () => { if (state === "ready") ready(); if (k === "coins" || k === "wire") queueMicrotask(crawlSoon); });
let crawled = 0; function crawlSoon() { if (Date.now() - crawled > 5 * 60e3 || !$("crawl").firstElementChild.children.length) { crawled = Date.now(); crawl(); } }
setTimeout(() => { settled = true; if (state === "ready") ready(); crawled = 0; crawlSoon(); }, 6500);
setInterval(() => { $("clock").textContent = timeLabel(Date.now(), { seconds: true }); if (state === "playing") mark(); }, 200);
label(); ready();
if (new URLSearchParams(location.search).has("on")) { const go = () => { if (facts?.btc) hang(true); else setTimeout(go, 500); }; go(); }
window.__minute = { film, gather, get lines() { return lines; }, get state() { return state; }, go, words, voice, pause };
