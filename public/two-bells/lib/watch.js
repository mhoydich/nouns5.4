// watch.js: the two bells. It reads the desk, runs the six tests in sums.js, and remembers what this browser saw.
// It only ever claims what it watched. Time with the page closed, or with evidence missing, is a gap and says so.
//
//   import { watch } from "./lib/watch.js";
//   watch.start();
//   watch.on(f)                 f() whenever anything below changes
//   watch.bell("blockchain")    { state: "quiet" | "rung" | "over" | "partial", text, strike, nearest, since, missing }
//        rung    a bell rang in the last hour          over   it rang earlier and the reason is still true
//        partial we can't see everything we need       nearest { title, text, near } the closest any test is to ringing, near is 0 to 1
//   watch.hour("blockchain")    { from, to, watched: [[a, b], ...], strikes: [strike, ...] }  the last sixty minutes, for the strip
//   watch.book("blockchain")    every strike we know of, newest first, from this browser and from the half-hour job
//   watch.today()               { minutes, strikes }  what this browser has seen since midnight
//   watch.onStrike(f)           f(strike) at the moment a bell rings
//   strike: { t, board, kind, subject, text, facts, by: "this browser" | "collector", ended }

import { desk, secondOpinion } from "./data.js";
import { FOUR, MIN, HOUR, DAY, CLOCKS, WATCHES, dailyMoves, unusual, step, headline, move, duration } from "./sums.js";

const KEY = "two-bells:v1", BOARDS = ["blockchain", "intelligence"];
let mem; try { mem = JSON.parse(localStorage.getItem(KEY)); } catch {}
mem = { memory: {}, strikes: [], watched: { blockchain: [], intelligence: [] }, ...(mem || {}) };
let saving = 0; const keep = () => { clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch {} }, 800); };
const hears = new Set(), rings = new Set(), near = { blockchain: {}, intelligence: {} }, missing = { blockchain: new Set(), intelligence: new Set() };
const say = () => { for (const f of hears) try { f(); } catch (e) { console.error(e); } };

function ring(kind, subject, text, facts) {
  const s = { t: Date.now(), board: WATCHES[kind].board, kind, subject, text, facts, by: "this browser", ended: null };
  mem.strikes.unshift(s); mem.strikes = mem.strikes.filter(x => Date.now() - x.t < 30 * DAY).slice(0, 200); keep();
  for (const f of rings) try { f(s); } catch (e) { console.error(e); }
}
// One look at one test. `calm` says when the event is over.
function look(kind, subject, over, calm, make) {
  const k = kind + ":" + subject, r = step(kind, mem.memory[k], { over, calm, t: Date.now() }), was = mem.memory[k];
  mem.memory[k] = r.s; if (r.say === "strike") make();
  if (was?.struck && !r.s.struck) { const s = mem.strikes.find(x => x.kind === kind && x.subject === subject && !x.ended); if (s) s.ended = Date.now(); }
  if (JSON.stringify(was) !== JSON.stringify(r.s)) keep();
}
const seen = (board, kind, subject, n, title, text) => { near[board][kind + ":" + subject] = { near: Math.max(0, Math.min(1, n)), title, text }; };
const need = (board, what, ok) => { ok ? missing[board].delete(what) : missing[board].add(what); };

let asking = {};
async function round() {
  const now = Date.now(), fresh = (k, ms) => { const r = desk.get(k); return r?.value && now - r.at < ms ? r.value : null; };
  // price
  const year = desk.get("year")?.value; let prices = 0;
  for (const c of FOUR) {
    const p = desk.price(c.id), u = p && year?.[c.sym] && now - p.at < 6 * MIN ? unusual(p.d1, dailyMoves(year[c.sym])) : null; if (!u) continue; prices++;
    look("price", c.name, u.past, Math.abs(u.now) < u.calm, () => ring("price", c.name, headline.price(c.name, u), { move: u.now, limit: u.limit, larger: u.larger, of: u.of, price: p.price, from: p.from }));
    seen("blockchain", "price", c.name, Math.abs(u.now) / u.limit, c.name, `${c.name} has moved ${move(u.now).replace(/^[+]/, "")} in a day. The bell rings past ${u.limit.toFixed(2)}%.`);
  }
  need("blockchain", "prices", prices === 4);
  // dollar coins
  const pegs = fresh("pegs", 45 * MIN); need("blockchain", "dollar coins", !!pegs);
  for (const p of (pegs || []).slice(0, 10)) {
    const off = x => x != null && Math.abs(x - 1) >= 0.005;
    look("dollar", p.name, off(p.price) && off(p.second), Math.abs(p.price - 1) <= 0.0025, () => ring("dollar", p.name, headline.dollar(p.name, p.price), { price: p.price, second: p.second }));
    seen("blockchain", "dollar", p.name, Math.abs(p.price - 1) / 0.005, p.name, `${p.name} is ${(Math.abs(p.price - 1) * 100).toFixed(2)} cents ${p.price < 1 ? "below" : "above"} a dollar. The bell rings at half a cent.`);
  }
  // blocks
  const B = desk.get("blocks")?.value; let chains = 0;
  for (const c of FOUR) {
    const b = B?.[c.id]; if (!b?.at) continue; chains++; const age = now - b.at, late = CLOCKS[c.id].late, k = "block:" + c.name;
    if (age > late && !mem.memory[k]?.struck && !asking[c.id]) { asking[c.id] = true; const other = await secondOpinion(c.id); setTimeout(() => { asking[c.id] = false; }, 20e3); if (other != null && other > late) look("block", c.name, true, false, () => ring("block", c.name, headline.block(c.name, age), { waited: age, limit: late, height: b.height, from: b.from })); }
    else if (age < late) look("block", c.name, false, true, () => {});
    if (c.id === "bitcoin") seen("blockchain", "block", c.name, age / late, "Bitcoin's next block", `${duration(Math.floor(Math.max(age, MIN) / MIN) * MIN)} since the last Bitcoin block. The bell rings at 70 minutes.`);
  }
  need("blockchain", "blocks", chains === 4);
  // services
  const L = desk.get("lights")?.value; let lit = 0;
  for (const l of L || []) {
    if (!l.at || now - l.at > 45 * MIN || l.state == null) continue; lit++;
    const bad = ["major", "critical"].includes(l.state);
    look("service", l.name, bad, !bad, () => ring("service", l.name, headline.service(l.name), { state: l.state, words: l.words, page: l.page }));
    seen("intelligence", "service", l.name, l.state === "none" ? 0.05 : l.state === "minor" ? 0.5 : 1, l.name, l.state === "none" ? `${l.name} says everything's working.` : `${l.name} says: ${l.words}.`);
  }
  need("intelligence", "status pages", lit >= 4);
  need("intelligence", "model prices", !!fresh("models", 50 * MIN));
  // how long we have been watching
  for (const b of BOARDS) if (!missing[b].size) { const W = mem.watched[b], last = W.at(-1); if (last && now - last[1] < 100e3) last[1] = now; else W.push([now, now]); while (W.length && now - W[0][1] > 30 * DAY) W.shift(); keep(); }
  say();
}

const book = board => { const far = (desk.get("history")?.value?.strikes || []).filter(s => s.board === board), mine = mem.strikes.filter(s => s.board === board);
  return [...mine, ...far.filter(f => !mine.some(m => m.kind === f.kind && m.subject === f.subject && Math.abs(m.t - f.t) < 45 * MIN))].sort((a, b) => b.t - a.t); };

let timer = 0, begun = 0;
export const watch = {
  start() { if (timer) return; begun = Date.now(); desk.start(["coins", "live", "year", "blocks", "pegs", "models", "lights", "history"]); timer = setInterval(round, 20e3); for (const ms of [1500, 2800, 4500, 7000, 11000, 15000]) setTimeout(round, ms); },
  on(f) { hears.add(f); return () => hears.delete(f); },
  onStrike(f) { rings.add(f); return () => rings.delete(f); },
  bell(board) {
    const now = Date.now(), all = book(board), hour = all.find(s => now - s.t < HOUR), on = all.find(s => s.by === "this browser" && !s.ended && mem.memory[s.kind + ":" + s.subject]?.struck), miss = [...missing[board]];
    const nearest = Object.values(near[board]).sort((a, b) => b.near - a.near)[0] || null, W = mem.watched[board].at(-1);
    const strike = hour || on || null, state = hour ? "rung" : on ? "over" : miss.length || !W ? "partial" : "quiet";
    return { state, strike, nearest, since: W && now - W[1] < 100e3 ? W[0] : begun || now, missing: miss,
      text: strike ? strike.text : state === "partial" ? (now - begun < 30e3 ? "Taking a first look." : `Still waiting for ${miss.join(" and ") || "the first readings"}.`) : "Quiet." };
  },
  hour(board) { const to = Date.now(), from = to - HOUR; return { from, to, watched: mem.watched[board].filter(w => w[1] > from).map(w => [Math.max(from, w[0]), w[1]]), strikes: book(board).filter(s => s.t > from) }; },
  book,
  today() { const d = new Date(); d.setHours(0, 0, 0, 0); const a = +d; return { minutes: Math.round(Math.max(...BOARDS.map(b => mem.watched[b].reduce((s, w) => s + Math.max(0, w[1] - Math.max(a, w[0])), 0))) / MIN), strikes: mem.strikes.filter(s => s.t >= a) }; },
  // For trying things out: watch.pretend({ board, kind, subject, text }) shows what a strike looks like. Marked as practice, never written down.
  pretend(s) { const x = { t: Date.now(), board: "blockchain", kind: "price", subject: "Practice", text: "This is what a bell sounds like. Nothing has happened.", facts: null, by: "practice", ended: Date.now(), ...s }; for (const f of rings) f(x); return x; }
};
