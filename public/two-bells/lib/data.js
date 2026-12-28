// data.js: where every number on Two Bells comes from. Everything here is public, free and without a key,
// and it is read by the visitor's own browser. Each reading keeps the name of its source and the time it was seen.
//
//   import { desk } from "./lib/data.js";
//   desk.on("coins", r => ...)      called now if we have something, and again whenever it changes
//   desk.get("coins")               the last reading, or null
//   desk.start(["coins", "live"])   begin watching these
//
// A reading: { value, at, source, url, every, state, trouble }
//   at      when the source said it (milliseconds)
//   every   how often we ask (milliseconds)
//   state   "fresh", or "late" after three missed answers. A late reading keeps its last value.
//   trouble what went wrong last time, in plain words, or null

import { FOUR, MIN, HOUR, DAY, CLOCKS, median, uniqueNames } from "./sums.js";

const HERE = new URL("../data/", import.meta.url).href;
const KEPT = ["https://raw.githubusercontent.com/mhoydich/nouns5.4/two-bells-data/", "https://cdn.jsdelivr.net/gh/mhoydich/nouns5.4@two-bells-data/"];

const readings = new Map(), hears = new Map(), running = new Map();
const tell = key => { for (const f of hears.get(key) || []) try { f(readings.get(key)); } catch (e) { console.error(e); } };
function put(key, value, o) {
  const was = readings.get(key);
  if (was && o.at < was.at) return;                          // never go backwards in time
  readings.set(key, { value, at: o.at ?? Date.now(), source: o.source, url: o.url, every: o.every ?? was?.every ?? 5 * MIN, state: "fresh", trouble: null });
  tell(key);
}
function miss(key, why, every) {
  const r = readings.get(key);
  if (!r) { readings.set(key, { value: null, at: 0, source: null, url: null, every, state: "late", trouble: why }); return tell(key); }
  r.trouble = why; if (Date.now() - r.at > 3 * (every || r.every)) r.state = "late"; tell(key);
}
const many = who => / sources$| and /.test(who);
const reason = (who, e) => e?.message === "429" ? `${who} ${many(who) ? "are" : "is"} asking us to slow down.` : `${who} ${many(who) ? "aren't" : "isn't"} answering.`;

// For the first few seconds nothing has failed. It just hasn't arrived. Until then the pages say "…" where they'd say "unavailable".
let early = true;
export const waiting = () => early;
export const soft = copy => early && /unavailable/i.test(copy) ? "…" : copy;
setTimeout(() => { early = false; for (const key of readings.keys()) tell(key); }, 6000);

async function ask(url, o = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(o.ms || 12000), cache: "no-store", ...(o.body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o.body) } : {}) });
  if (!r.ok) throw new Error(String(r.status));
  return o.text ? r.text() : r.json();
}
const rpc = (url, method, params = []) => ask(url, { body: { jsonrpc: "2.0", id: 1, method, params } }).then(j => { if (j.error || j.result == null) throw new Error("no answer"); return j.result; });

// Ask now and then every so often. Half as often while nobody is looking, straight away when they come back.
function repeat(key, every, job) {
  let timer = 0, busy = false, last = 0, stopped = false, fails = 0;
  const go = async () => {
    clearTimeout(timer); if (stopped || busy) return; busy = true; last = Date.now();
    try { await job(); fails = 0; } catch (e) { fails++; miss(key, reason(job.who || "The source", e), every); }
    busy = false; if (!stopped) timer = setTimeout(go, every * (document.hidden ? 2 : 1) * Math.min(4, 1 + fails * 0.5));
  };
  const back = () => { if (!document.hidden && Date.now() - last > every) go(); };
  document.addEventListener("visibilitychange", back); go();
  return () => { stopped = true; clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
}

// ------------------------------------------------------------------ what our own check kept for us

const OURS = 2 * HOUR;                                       // GitHub starts it when it has room, about every four hours, so it isn't late until six
const kept = {};
export function keptFile(name) {                              // newest copy first, the one shipped with the page last
  return kept[name] ??= (async () => {
    for (const base of [...KEPT, HERE]) try { return await ask(base + name + (base === HERE ? "" : "?t=" + Math.floor(Date.now() / (10 * MIN))), { ms: 6000 }); } catch {}
    kept[name] = null; throw new Error("nothing kept");
  })();
}
const again = name => { kept[name] = null; return keptFile(name); };

// ------------------------------------------------------------------ the sources

const sources = {
  // The thirty biggest coins and Tezos, with a week of hourly points. First from the kept file, then live every minute.
  coins() {
    const every = 75e3;
    const before = keptFile("desk.json").then(d => { if (d.coins) put("coins", d.coins.list, { ...d.coins, every }); return d.coins?.list || []; }).catch(() => []);
    const shape = c => ({ id: c.id, sym: c.symbol.toUpperCase(), name: c.name, price: c.current_price, cap: c.market_cap, volume: c.total_volume, h1: c.price_change_percentage_1h_in_currency ?? null, d1: c.price_change_percentage_24h_in_currency ?? null, d7: c.price_change_percentage_7d_in_currency ?? null, d30: c.price_change_percentage_30d_in_currency ?? null, y1: c.price_change_percentage_1y_in_currency ?? null, week: c.sparkline_in_7d?.price || [] });
    const traded = c => c.d1 != null || c.id === "tezos";          // a loan pool with a price tag has a size but no day's trading
    const job = async () => {
      const base = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&sparkline=true&price_change_percentage=1h,24h,7d,30d,1y";
      const have = readings.get("coins")?.value;
      const list = (await ask(base + "&order=market_cap_desc&per_page=30&page=1")).map(shape).filter(traded);
      if (!list.some(c => c.id === "tezos")) { const t = have?.find(c => c.sym === "XTZ"); if (!t || Date.now() - (job.tez || 0) > 4 * MIN) { list.push(...(await ask(base + "&ids=tezos")).map(shape)); job.tez = Date.now(); } else list.push(t); }
      put("coins", list, { at: Date.now(), source: "CoinGecko", url: "https://www.coingecko.com", every });
    };
    // CoinGecko says no to busy addresses (a school, an office). CoinPaprika then, keeping the week's line we already have.
    const either = async () => { try { await job(); } catch (e) {
      const had = new Map([...await before, ...(readings.get("coins")?.value || []).filter(c => c.week?.length)].map(c => [c.sym, c])), d = await ask("https://api.coinpaprika.com/v1/tickers?limit=60"), xtz = await ask("https://api.coinpaprika.com/v1/tickers/xtz-tezos").catch(() => null);
      const top = d.filter(c => c.rank > 0 && !/wrapped|staked|bridged|restaked|peg /i.test(c.name) && !/^s(USD|DAI)/.test(c.symbol)).slice(0, 30); if (xtz && !top.some(c => c.symbol === "XTZ")) top.push(xtz);
      if (top.length < 20) throw e;
      put("coins", top.map(c => { const q = c.quotes.USD, h = had.get(c.symbol); return { id: h?.id || c.id.split("-").slice(1).join("-"), sym: c.symbol, name: h?.name || (c.name.toUpperCase() === c.symbol ? c.symbol : c.name), price: q.price, cap: q.market_cap, volume: q.volume_24h, h1: q.percent_change_1h, d1: q.percent_change_24h, d7: q.percent_change_7d, d30: q.percent_change_30d, y1: q.percent_change_1y, week: h?.week || [] }; }), { at: Date.now(), source: "CoinPaprika", url: "https://coinpaprika.com", every });
    } };
    either.who = "CoinGecko"; return repeat("coins", every, either);
  },

  // The four we always show, trade by trade: { bitcoin: { price, d1, at }, ... }. Kraken first, Coinbase if Kraken goes quiet.
  live() {
    const now = {}, sym = { "BTC/USD": "bitcoin", "ETH/USD": "ethereum", "SOL/USD": "solana", "XTZ/USD": "tezos", "BTC-USD": "bitcoin", "ETH-USD": "ethereum", "SOL-USD": "solana", "XTZ-USD": "tezos" };
    const lines = { Kraken: { url: "wss://ws.kraken.com/v2", page: "https://www.kraken.com/prices", hi: { method: "subscribe", params: { channel: "ticker", symbol: ["BTC/USD", "ETH/USD", "SOL/USD", "XTZ/USD"] } },
        read: m => m.channel === "ticker" ? m.data.map(d => [sym[d.symbol], d.last, d.change_pct]) : [] },
      Coinbase: { url: "wss://ws-feed.exchange.coinbase.com", page: "https://exchange.coinbase.com", hi: { type: "subscribe", product_ids: ["BTC-USD", "ETH-USD", "SOL-USD", "XTZ-USD"], channels: ["ticker_batch"] },
        read: m => m.type === "ticker" ? [[sym[m.product_id], +m.price, (m.price / m.open_24h - 1) * 100]] : [] } };
    let who = "Kraken", ws, stopped = false, tries = 0, last = Date.now(), push = 0;
    const open = () => {
      if (stopped) return; const L = lines[who]; ws = new WebSocket(L.url);
      ws.onopen = () => ws.send(JSON.stringify(L.hi));
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; }
        for (const [id, price, d1] of L.read(m)) if (id && price > 0) { now[id] = { price, d1, at: Date.now(), from: who }; last = Date.now(); tries = 0;
          if (!push) push = setTimeout(() => { push = 0; put("live", { ...now }, { at: last, source: who, url: L.page, every: MIN }); }, 400); } };
      ws.onclose = () => { if (stopped) return; tries++; if (tries > 1) who = who === "Kraken" ? "Coinbase" : "Kraken"; if (tries > 2) miss("live", `${who} isn't answering.`, MIN); setTimeout(open, Math.min(30e3, 1500 * tries)); };
    };
    open(); const dog = setInterval(() => { if (Date.now() - last > 90e3) { last = Date.now(); try { ws.close(); } catch {} } }, 15e3);
    return () => { stopped = true; clearInterval(dog); try { ws.close(); } catch {} };
  },

  // A year of daily closes: { BTC: [["2025-12-26", 87800.1], ...], ... }
  year() { const job = async () => { const y = await again("year.json"); put("year", y.closes, { at: y.at, source: y.source, url: y.url, every: 6 * HOUR }); }; job.who = "Our own record"; return repeat("year", 6 * HOUR, job); },

  // Blocks as they land: { bitcoin: { height, at, seen: [times], gaps: [seconds, newest first], median, second }, ... }
  // `seen` holds the last two minutes of arrivals (Bitcoin: the last fifteen). `at` is when the newest one landed.
  blocks() {
    const B = Object.fromEntries(FOUR.map(c => [c.id, { height: null, at: null, seen: [], gaps: [], median: null, second: null, from: null }])), stops = []; let push = 0, told = 0, stopped = false;
    const say = () => { if (!push) push = setTimeout(() => { push = 0; put("blocks", B, { at: Date.now(), source: "Public nodes", url: null, every: 20e3 }); }, 120); };
    const land = (id, height, at, from) => { const b = B[id]; if (b.height != null && height <= b.height) return; const n = b.height == null ? 1 : height - b.height; if (b.at && id !== "solana" && n === 1) b.gaps.unshift(Math.max(0, (at - b.at) / 1000));
      if (id !== "bitcoin" && b.at && at - b.at < CLOCKS[id].late) for (let i = 1, m = Math.min(n, Math.round((at - b.at) / 1000 / CLOCKS[id].every)); i < m; i++) b.seen.push(b.at + (at - b.at) * i / m);   // the numbering says some got past us, so they're spaced evenly, and never more than there was time for
      b.height = height; b.at = at; b.from = from; b.seen.push(at);
      const keep = id === "bitcoin" ? 15 : Math.ceil(130 / CLOCKS[id].every); if (b.seen.length > keep) b.seen.splice(0, b.seen.length - keep); b.gaps.length = Math.min(b.gaps.length, 60);
      if (id === "solana") { if (b.seen.length > 20) b.median = (b.seen.at(-1) - b.seen[0]) / 1000 / (b.seen.length - 1); } else if (b.gaps.length) b.median = median(b.gaps); say(); };
    const line = (id, url, hi, read, quiet) => { let ws, tries = 0, last = Date.now(); const open = () => { if (stopped) return; ws = new WebSocket(url); ws.onopen = () => ws.send(JSON.stringify(hi)); ws.onmessage = e => { try { last = Date.now(); tries = 0; read(JSON.parse(e.data)); } catch {} }; ws.onclose = () => { if (!stopped) setTimeout(open, Math.min(30e3, 1500 * ++tries)); }; }; open();
      const dog = setInterval(() => { if (Date.now() - last > quiet) { last = Date.now(); try { ws.close(); } catch {} } }, Math.min(10e3, quiet / 2)); stops.push(() => { clearInterval(dog); try { ws.close(); } catch {} }); };
    line("bitcoin", "wss://mempool.space/api/v1/ws", { action: "want", data: ["blocks"] }, m => { const L = m.blocks || (m.block ? [m.block] : []); for (const b of L) land("bitcoin", b.height, b.timestamp * 1000, "mempool.space"); }, 10 * MIN);
    ask("https://mempool.space/api/v1/blocks").then(L => { const b = B.bitcoin, s = [...L].sort((x, y) => x.height - y.height); b.gaps = s.slice(1).map((x, i) => Math.max(0, x.timestamp - s[i].timestamp)).reverse(); b.seen = s.map(x => x.timestamp * 1000); b.height = s.at(-1).height; b.at = s.at(-1).timestamp * 1000; b.median = median(b.gaps); b.from = "mempool.space"; say(); }).catch(() => {});
    line("ethereum", "wss://ethereum-rpc.publicnode.com", { jsonrpc: "2.0", id: 1, method: "eth_subscribe", params: ["newHeads"] }, m => { const r = m.params?.result; if (r) land("ethereum", parseInt(r.number, 16), Date.now(), "PublicNode"); }, 60e3);
    rpc("https://ethereum-rpc.publicnode.com", "eth_getBlockByNumber", ["latest", false]).then(b => land("ethereum", parseInt(b.number, 16), parseInt(b.timestamp, 16) * 1000, "PublicNode")).catch(() => {});   // the one that's already there, so nobody waits for the next
    line("solana", "wss://solana-rpc.publicnode.com", { jsonrpc: "2.0", id: 1, method: "slotSubscribe" }, m => { const r = m.params?.result; if (r) { if (r.slot > B.solana.height) told++; land("solana", r.slot, Date.now(), "PublicNode"); } }, 8e3);
    // That feed can fall behind, or stop without hanging up. When it's told us less than it should have, we ask for the number.
    pulse = async () => { try { land("solana", await rpc("https://solana-rpc.publicnode.com", "getSlot", [{ commitment: "processed" }]), Date.now(), "PublicNode"); } catch {} };
    const chase = setInterval(() => { const enough = told >= 9; told = 0; if (!enough && !document.hidden) pulse(); }, 3e3); stops.push(() => clearInterval(chase));
    const head = async () => { if (document.hidden && Math.random() < 0.6) return; try { const h = await ask("https://api.tzkt.io/v1/head", { ms: 5000 }); land("tezos", h.level, Date.parse(h.timestamp), "TzKT"); } catch {} };
    const tez = setInterval(head, 3500); head(); stops.push(() => clearInterval(tez));
    return () => { stopped = true; stops.forEach(f => f()); };
  },

  // Tonight's fees: { satPerVb, ethGasWei, ethDataGas, xtzFee, solLamports }
  fees() {
    const hex = "0x" + [...new TextEncoder().encode("At eleven twenty-eight on a Saturday night in El Segundo, a Calendar and a Calculator sat down at a desk, put a dollar between them, and agreed to find out how much of it they would have left after asking a machine to write this sentence and four separate networks to remember it.")].map(b => b.toString(16).padStart(2, "0")).join("");
    const E = "https://ethereum-rpc.publicnode.com", was = { solLamports: 5000, ethDataGas: 32200 };
    const job = async () => {
      const got = await Promise.allSettled([ask("https://mempool.space/api/v1/fees/recommended"), rpc(E, "eth_gasPrice"),
        rpc(E, "eth_estimateGas", [{ from: "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045", to: "0x000000000000000000000000000000000000dEaD", data: hex }]),
        ask("https://api.tzkt.io/v1/operations/transactions?parameter.null=true&status=applied&amount.gt=0&initiator.null=true&limit=300&sort.desc=id&select=bakerFee")]);
      const [btc, gas, data, xtz] = got.map(g => g.status === "fulfilled" ? g.value : null);
      if (btc) was.satPerVb = btc.halfHourFee; if (gas) was.ethGasWei = parseInt(gas, 16); if (data) was.ethDataGas = parseInt(data, 16); if (xtz?.length) { const paid = xtz.map(Number).filter(x => x > 0); if (paid.length > 20) was.xtzFee = median(paid) / 1e6; }
      if (!btc && !gas && !xtz) throw new Error("no fees");
      put("fees", { ...was }, { at: Date.now(), source: "mempool.space, PublicNode and TzKT", url: "https://mempool.space", every: 90e3 });
    };
    job.who = "The fee sources"; return repeat("fees", 90e3, job);
  },

  // Vital signs, every few hours: { bitcoin: { perSecond, apps, dollars, swaps, appFees, hash (EH/s), hashChange (%, week on week), nextChange (%), nextAt }, ethereum: { ..., gwei, full (%) }, solana: {...}, tezos: { ..., cycle } }
  // perSecond: payments and calls a second. apps: dollars held in apps on the chain. dollars: dollar coins living there. swaps and appFees: the last 24 hours, in dollars. Any of them can be null.
  vitals() { const every = 15 * MIN, job = async () => { const d = await again("desk.json"); if (d.vitals) put("vitals", d.vitals.rows, { ...d.vitals, every: OURS }); }; job.who = "Our own record"; return repeat("vitals", every, job); },

  // Coins that promise to be a dollar: [{ id, sym, name, size, backing, price, second }]
  pegs() {
    const every = 5 * MIN; let list = null;
    keptFile("desk.json").then(d => { if (d.pegs) { list = d.pegs.list; put("pegs", list, { ...d.pegs, every }); } }).catch(() => {});
    const job = async () => {
      if (!list) list = (await keptFile("desk.json")).pegs.list;
      const p = await ask("https://api.coingecko.com/api/v3/simple/price?precision=full&vs_currencies=usd&ids=" + list.map(c => c.id).join(","));
      list = list.map(c => ({ ...c, price: p[c.id]?.usd ?? c.price }));
      put("pegs", list, { at: Date.now(), source: "CoinGecko", url: "https://www.coingecko.com/en/categories/stablecoins", every });
    };
    job.who = "CoinGecko"; return repeat("pegs", every, job);
  },

  // Every AI model you can rent by the token: [{ id, maker, short, in, out, context, listed, open, score }], dollars per million tokens.
  models() {
    const every = 15 * MIN; let names = null;
    keptFile("desk.json").then(d => { if (d.models) { names = d.models.list; put("models", names, { ...d.models, every }); } }).catch(() => {});
    const shorten = n => n.replace(/^[^:]+:\s*/, "").replace(/\s*\((?!free).*?\)\s*$/, "").replace(/^(DeepSeek V[\d.]+ \w+) \d{4}$/, "$1").trim();
    const job = async () => {
      const d = (await ask("https://openrouter.ai/api/v1/models", { ms: 20000 })).data;
      const list = d.filter(m => !/^~|:(batch|tee|free|extended|online|nitro|floor|thinking)$/.test(m.id) && m.architecture?.output_modalities?.includes("text") && !/^openrouter\//.test(m.id))
        .map(m => ({ id: m.id, maker: m.name.includes(":") ? m.name.split(":")[0].trim() : m.id.split("/")[0], short: shorten(m.name), in: +(m.pricing.prompt * 1e6).toFixed(6), out: +(m.pricing.completion * 1e6).toFixed(6), context: m.context_length || m.top_provider?.context_length || 0, listed: m.created * 1000, open: !!(m.is_open_weight || m.hugging_face_id), score: m.benchmarks?.artificial_analysis?.intelligence_index ?? null })).filter(m => m.in >= 0 && m.out >= 0);
      if (list.length > 100) put("models", uniqueNames(list), { at: Date.now(), source: "OpenRouter", url: "https://openrouter.ai/models", every });
    };
    job.who = "OpenRouter"; return repeat("models", every, job);
  },

  // Service lights: [{ id, name, page, at, state: "none|minor|major|critical", words }]
  lights() {
    const every = 90e3; let list = null;
    keptFile("desk.json").then(d => { if (d.lights) { list = d.lights.list; put("lights", list, { at: d.lights.at, source: "Their own status pages", url: null, every }); } }).catch(() => {});
    const open = { openai: "https://status.openai.com", anthropic: "https://status.claude.com", cohere: "https://status.cohere.com", groq: "https://groqstatus.com", perplexity: "https://status.perplexity.com" };
    const job = async () => {
      list ??= (await keptFile("desk.json").catch(() => null))?.lights?.list ?? null;
      const got = await Promise.allSettled(Object.entries(open).map(async ([id, u]) => [id, (await ask(u + "/api/v2/status.json", { ms: 8000 })).status]));
      const now = Object.fromEntries(got.filter(g => g.status === "fulfilled").map(g => g.value)); if (!Object.keys(now).length) throw new Error("none");
      list = (list || []).map(l => now[l.id] ? { ...l, at: Date.now(), state: now[l.id].indicator, words: now[l.id].description } : l);
      if (list.length) put("lights", list, { at: Date.now(), source: "Their own status pages", url: null, every });
    };
    job.who = "The status pages"; return repeat("lights", every, job);
  },

  // New reports: { blockchain: [{ title, url, t, from }], intelligence: [...], papers: [{ title, url, t, votes, from }], sources: [...] }
  wire() { const every = 15 * MIN, job = async () => { const w = await again("wire.json"); put("wire", w, { at: w.at, source: `${w.sources.filter(s => s.ok).length} publishers checked`, url: null, every: OURS }); }; job.who = "Our own record"; return repeat("wire", every, job); },

  // What the desk has seen since it opened: { since, rates, arrivals, incidents: { id: { name, page, since, list } }, strikes }
  history() { const every = 15 * MIN, job = async () => { const h = await again("history.json"); put("history", h, { at: h.at, source: "Checked every few hours", url: "https://github.com/mhoydich/nouns5.4/tree/two-bells-data", every: OURS }); }; job.who = "Our own record"; return repeat("history", every, job); }
};

// A second opinion before a block bell rings: how old is the newest block according to somebody else? Milliseconds, or null if nobody else will say.
export async function secondOpinion(id) {
  try {
    if (id === "bitcoin") { const b = (await ask("https://blockstream.info/api/blocks"))[0]; return Date.now() - b.timestamp * 1000; }
    if (id === "ethereum") { const b = await rpc("https://eth.drpc.org", "eth_getBlockByNumber", ["latest", false]); return Date.now() - parseInt(b.timestamp, 16) * 1000; }
    if (id === "tezos") { const b = await ask("https://mainnet.smartpy.io/chains/main/blocks/head/header"); return Date.now() - Date.parse(b.timestamp); }
  } catch {}
  return null;                                               // nobody independent offers Solana for free, so Solana's bell stays quiet
}

let pulse = async () => {};
export const desk = {
  pulse: () => pulse(),                                      // ask Solana for its number right now
  on(key, f) { if (!hears.has(key)) hears.set(key, new Set()); hears.get(key).add(f); const r = readings.get(key); if (r) f(r); return () => hears.get(key).delete(f); },
  get: key => readings.get(key) || null,
  start(keys) { for (const k of keys) if (!running.has(k) && sources[k]) running.set(k, sources[k]()); },
  stop(keys = [...running.keys()]) { for (const k of keys) { running.get(k)?.(); running.delete(k); } },
  // The best price we have for a coin right now: the live one if it is under two minutes old, else the minute table.
  price(id) { const l = readings.get("live")?.value?.[id]; if (l && Date.now() - l.at < 2 * MIN) return { ...l, live: true }; const r = readings.get("coins"), c = r?.value?.find(c => c.id === id || (id === "tezos" && c.sym === "XTZ")); return c ? { price: c.price, d1: c.d1, at: r.at, from: r.source, live: false } : null; },
  prices() { const o = {}; for (const c of FOUR) { const p = this.price(c.id); if (p) o[c.id] = p.price; } return o; }
};
