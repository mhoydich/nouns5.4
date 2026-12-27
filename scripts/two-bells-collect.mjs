#!/usr/bin/env node
// two-bells-collect.mjs FOLDER
// The half-hour job behind industrynext.xyz/two-bells. It reads public pages that a browser can't read for itself,
// keeps a dated record of what changed, and writes four small files. No keys, no accounts, nothing private.
//
//   desk.json     coins, AI models and status pages as they stood at this collection, so a page can open at once
//   wire.json     new research and official papers: title, publisher, time, link. Titles and links only
//   year.json     a year of daily closes, for "is today unusual?"
//   history.json  what the desk has seen: price changes, arrivals, outages, and every time a bell would have rung
//
// If a source fails, its last good answer stays, with its own time on it. history.json is only ever added to.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { FOUR, DAY, HOUR, MIN, dailyMoves, unusual, edge, step, headline, uniqueNames, WATCHES } from "../public/two-bells/lib/sums.js";

const dir = process.argv[2]; if (!dir) { console.error("which folder?"); process.exit(2); }
await mkdir(dir, { recursive: true });
const now = Date.now(), notes = [];
const old = async f => { try { return JSON.parse(await readFile(join(dir, f), "utf8")); } catch { return null; } };
const save = (f, d) => writeFile(join(dir, f), JSON.stringify(d) + "\n");
const wait = ms => new Promise(r => setTimeout(r, ms));
const UA = "Mozilla/5.0 (compatible; TwoBells/1.0; +https://www.industrynext.xyz/two-bells/)";
async function get(url, { as = "json", tries = 2, ms = 20000, ...o } = {}) {
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: as === "json" ? "application/json" : "*/*", ...(o.body ? { "content-type": "application/json" } : {}) }, signal: AbortSignal.timeout(ms), redirect: "follow", ...o });
      if (!r.ok) throw new Error(String(r.status));
      return as === "json" ? await r.json() : await r.text();
    } catch (e) { if (i >= tries) throw e; await wait(1500 * i); }
  }
}
const tryTo = async (name, f) => { try { return await f(); } catch (e) { notes.push(`${name}: ${String(e.message || e).slice(0, 90)}`); return null; } };

const was = { desk: await old("desk.json"), wire: await old("wire.json"), year: await old("year.json"), history: await old("history.json") };

// ------------------------------------------------------------------ coins
const shape = c => ({ id: c.id, sym: c.symbol.toUpperCase(), name: c.name, price: c.current_price, cap: c.market_cap, volume: c.total_volume,
  h1: c.price_change_percentage_1h_in_currency ?? null, d1: c.price_change_percentage_24h_in_currency ?? null, d7: c.price_change_percentage_7d_in_currency ?? null, d30: c.price_change_percentage_30d_in_currency ?? null, y1: c.price_change_percentage_1y_in_currency ?? null,
  week: (c.sparkline_in_7d?.price || []).map(x => +x.toPrecision(5)) });
const CG = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&sparkline=true&price_change_percentage=1h,24h,7d,30d,1y";
let coins = await tryTo("coins", async () => {
  const top = (await get(CG + "&order=market_cap_desc&per_page=30&page=1")).map(shape).filter(c => c.d1 != null);   // a loan pool with a price tag has a size but no day's trading
  if (!top.some(c => c.id === "tezos")) { await wait(2500); top.push(...(await get(CG + "&ids=tezos")).map(shape)); }
  if (top.length < 25) throw new Error("too few");
  return { at: now, source: "CoinGecko", url: "https://www.coingecko.com", list: top };
});
// CoinGecko turns away busy addresses, and GitHub's are busy. CoinPaprika answers instead, with the week drawn from Kraken.
const PAIRS = { BTC: "XBTUSD", ETH: "ETHUSD", SOL: "SOLUSD", XTZ: "XTZUSD", XRP: "XRPUSD", BNB: "BNBUSD", TRX: "TRXUSD", HYPE: "HYPEUSD", ZEC: "ZECUSD", DOGE: "XDGUSD", XMR: "XMRUSD", LINK: "LINKUSD", ADA: "ADAUSD", XLM: "XLMUSD", BCH: "BCHUSD", CC: "CCUSD", LTC: "LTCUSD", NEAR: "NEARUSD", UNI: "UNIUSD", AVAX: "AVAXUSD", SUI: "SUIUSD", HBAR: "HBARUSD", TON: "TONUSD", SHIB: "SHIBUSD", DOT: "DOTUSD", TAO: "TAOUSD", AAVE: "AAVEUSD" };
const kraken = async (sym, interval) => { const j = await get(`https://api.kraken.com/0/public/OHLC?pair=${PAIRS[sym]}&interval=${interval}`); if (j.error?.length) throw new Error(j.error[0]); await wait(700); return Object.entries(j.result).find(([k]) => k !== "last")[1]; };
const NAMES = { xrp: "ripple", "xrp-xrp": "ripple", "bnb-binance-coin": "binancecoin", "avax-avalanche": "avalanche-2", "xlm-stellar": "stellar", "hype-hyperliquid": "hyperliquid" };
let paprika = null; const tickers = async () => paprika ??= await get("https://api.coinpaprika.com/v1/tickers?limit=250");
if (!coins) coins = await tryTo("coins, second source", async () => {
  const d = await tickers(), xtz = d.find(c => c.symbol === "XTZ") || await get("https://api.coinpaprika.com/v1/tickers/xtz-tezos");
  const top = d.filter(c => c.rank > 0 && !/wrapped|staked|bridged|restaked|peg /i.test(c.name) && !/^s(USD|DAI)/.test(c.symbol)).sort((x, y) => x.rank - y.rank).slice(0, 30); if (!top.some(c => c.symbol === "XTZ")) top.push(xtz);
  const list = [];
  for (const c of top) {
    const q = c.quotes.USD, week = PAIRS[c.symbol] ? await tryTo("week " + c.symbol, async () => (await kraken(c.symbol, 60)).slice(-168).map(k => +(+k[4]).toPrecision(5))) : null;
    list.push({ id: NAMES[c.id] || c.id.split("-").slice(1).join("-"), sym: c.symbol, name: c.name.toUpperCase() === c.symbol ? c.symbol : c.name, price: q.price, cap: Math.round(q.market_cap), volume: Math.round(q.volume_24h), h1: q.percent_change_1h, d1: q.percent_change_24h, d7: q.percent_change_7d, d30: q.percent_change_30d, y1: q.percent_change_1y, week: week || [] });
  }
  if (list.length < 25) throw new Error("too few");
  return { at: now, source: "CoinPaprika", url: "https://coinpaprika.com", list };
}) || was.desk?.coins || null;

// ------------------------------------------------------------------ dollar coins, two sources
const pegs = await tryTo("dollar coins", async () => {
  const all = (await get("https://stablecoins.llama.fi/stablecoins?includePrices=true")).peggedAssets
    .filter(p => p.pegType === "peggedUSD" && p.gecko_id && !p.yieldBearing && (p.circulating?.peggedUSD || 0) > 1e8)
    .sort((a, b) => b.circulating.peggedUSD - a.circulating.peggedUSD).slice(0, 40);
  await wait(2500);
  let source = "CoinGecko", url = "https://www.coingecko.com/en/categories/stablecoins", quote;
  const cg = await tryTo("dollar coins, CoinGecko", () => get("https://api.coingecko.com/api/v3/simple/price?precision=full&vs_currencies=usd&ids=" + all.map(p => p.gecko_id).join(","), { tries: 2 }));
  if (cg) quote = p => cg[p.gecko_id]?.usd ?? null;
  else { source = "CoinPaprika"; url = "https://coinpaprika.com"; const d = await tickers(), by = new Map(); for (const c of d) if (!by.has(c.symbol) && c.quotes.USD.price > 0.5 && c.quotes.USD.price < 1.5) by.set(c.symbol, c.quotes.USD.price); quote = p => by.get(p.symbol.toUpperCase()) ?? null; }
  const list = all.map(p => ({ id: p.gecko_id, sym: p.symbol, name: p.name, size: Math.round(p.circulating.peggedUSD), backing: p.pegMechanism, price: quote(p), second: typeof p.price === "number" ? p.price : null }))
    .filter(p => p.price > 0.5 && p.price < 1.5);
  if (list.length < 8) throw new Error("too few");
  return { at: now, source, url, second: "DefiLlama", list };
}) || was.desk?.pegs || null;

// ------------------------------------------------------------------ a year of closes (once a day is plenty)
const today = new Date(now).toISOString().slice(0, 10);
let year = was.year;
if (!year || year.day !== today || !FOUR.every(c => year.closes[c.sym]?.length > 366)) year = await tryTo("year", async () => {
  const closes = {};
  for (const sym of Object.keys(PAIRS)) {
    const r = await tryTo("year " + sym, () => kraken(sym, 1440));
    if (r) closes[sym] = r.map(k => [new Date(k[0] * 1000).toISOString().slice(0, 10), +k[4]]).filter(k => k[0] < today).slice(-372);
  }
  if (!FOUR.every(c => closes[c.sym]?.length > 300)) throw new Error("the four aren't all there");
  return { at: now, day: today, source: "Kraken", url: "https://www.kraken.com/prices", closes };
}) || was.year;

// ------------------------------------------------------------------ AI models
const shorten = n => n.replace(/^[^:]+:\s*/, "").replace(/^Claude\s+(Opus|Sonnet|Haiku|Fable|Mythos)/, "Claude $1").replace(/\s*\((?!free).*?\)\s*$/, "").replace(/^(DeepSeek V[\d.]+ \w+) \d{4}$/, "$1").trim();
const models = await tryTo("models", async () => {
  const d = (await get("https://openrouter.ai/api/v1/models")).data;
  const list = d.filter(m => !/^~|:(batch|tee|free|extended|online|nitro|floor|thinking)$/.test(m.id) && m.architecture?.output_modalities?.includes("text") && !/^openrouter\//.test(m.id))
    .map(m => ({ id: m.id, maker: m.name.includes(":") ? m.name.split(":")[0].trim() : m.id.split("/")[0], short: shorten(m.name), in: +(m.pricing.prompt * 1e6).toFixed(6), out: +(m.pricing.completion * 1e6).toFixed(6), context: m.context_length || m.top_provider?.context_length || 0, listed: m.created * 1000, open: !!(m.is_open_weight || m.hugging_face_id), score: m.benchmarks?.artificial_analysis?.intelligence_index ?? null }))
    .filter(m => m.in >= 0 && m.out >= 0);
  if (list.length < 150) throw new Error("too few");
  return { at: now, source: "OpenRouter", url: "https://openrouter.ai/models", scores: "Artificial Analysis Intelligence Index, by way of OpenRouter", list: uniqueNames(list) };
}) || was.desk?.models || null;

// ------------------------------------------------------------------ vital signs of the four chains
const rpc = (url, method, params = []) => get(url, { method: "POST", body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then(j => { if (j.result == null) throw new Error("no answer"); return j.result; });
const vitals = await tryTo("vital signs", async () => {
  const LL = { bitcoin: "Bitcoin", ethereum: "Ethereum", solana: "Solana", tezos: "Tezos" }, rows = {}, lite = "?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true";
  const apps = await tryTo("money in apps", () => get("https://api.llama.fi/v2/chains")), dollars = await tryTo("dollar coins by chain", () => get("https://stablecoins.llama.fi/stablecoinchains"));
  for (const [id, name] of Object.entries(LL)) {
    const swaps = await tryTo(name + " swaps", () => get(`https://api.llama.fi/overview/dexs/${name}${lite}`)), fees = await tryTo(name + " fees", () => get(`https://api.llama.fi/overview/fees/${name}${lite}&dataType=dailyFees`));
    rows[id] = { apps: apps?.find(c => c.name === name)?.tvl ?? null, dollars: dollars?.find(c => c.name === name)?.totalCirculatingUSD?.peggedUSD ?? null, swaps: swaps?.total24h ?? null, appFees: fees?.total24h ?? null, perSecond: null };
  }
  await tryTo("Bitcoin's pace", async () => {
    const b = await get("https://mempool.space/api/v1/blocks"), h = await get("https://mempool.space/api/v1/mining/hashrate/1m"), d = await get("https://mempool.space/api/v1/difficulty-adjustment"), a = h.hashrates.map(x => x.avgHashrate), mean = x => x.reduce((s, y) => s + y, 0) / x.length;
    Object.assign(rows.bitcoin, { perSecond: b.slice(0, -1).reduce((s, x) => s + x.tx_count, 0) / (b[0].timestamp - b.at(-1).timestamp), hash: mean(a.slice(-7)) / 1e18, hashChange: (mean(a.slice(-7)) / mean(a.slice(-14, -7)) - 1) * 100, nextChange: d.difficultyChange, nextAt: d.estimatedRetargetDate, blockFees: b[0].extras?.totalFees ?? null });
  });
  await tryTo("Ethereum's pace", async () => {
    const E = "https://ethereum-rpc.publicnode.com", tip = parseInt(await rpc(E, "eth_blockNumber"), 16), blocks = []; for (let i = 0; i < 12; i++) blocks.push(await rpc(E, "eth_getBlockByNumber", ["0x" + (tip - i).toString(16), false]));
    const t = b => parseInt(b.timestamp, 16); Object.assign(rows.ethereum, { perSecond: blocks.slice(0, -1).reduce((s, b) => s + b.transactions.length, 0) / (t(blocks[0]) - t(blocks.at(-1))), gwei: parseInt(blocks[0].baseFeePerGas, 16) / 1e9, full: blocks.reduce((s, b) => s + parseInt(b.gasUsed, 16) / parseInt(b.gasLimit, 16), 0) / blocks.length * 100 });
  });
  await tryTo("Solana's pace", async () => { const s = await rpc("https://solana-rpc.publicnode.com", "getRecentPerformanceSamples", [30]); rows.solana.perSecond = s.reduce((a, x) => a + (x.numNonVoteTransactions ?? x.numTransactions), 0) / s.reduce((a, x) => a + x.samplePeriodSecs, 0); });
  await tryTo("Tezos's pace", async () => { const from = new Date(now - HOUR).toISOString(), n = await get(`https://api.tzkt.io/v1/operations/transactions/count?timestamp.ge=${from}`), h = await get("https://api.tzkt.io/v1/head"); Object.assign(rows.tezos, { perSecond: n / 3600, cycle: h.cycle }); });
  return { at: now, source: "DefiLlama, mempool.space, PublicNode and TzKT", url: "https://defillama.com/chains", rows };
}) || was.desk?.vitals || null;

// ------------------------------------------------------------------ status pages
const time = s => s ? Date.parse(s) : null;
const PAGES = [
  { id: "openai", name: "OpenAI", page: "https://status.openai.com" }, { id: "anthropic", name: "Anthropic", page: "https://status.claude.com" },
  { id: "mistral", name: "Mistral", page: "https://status.mistral.ai" }, { id: "cohere", name: "Cohere", page: "https://status.cohere.com" },
  { id: "groq", name: "Groq", page: "https://groqstatus.com" }, { id: "perplexity", name: "Perplexity", page: "https://status.perplexity.com" }
];
const lights = [];
for (const p of PAGES) {
  const got = await tryTo(p.name + " status", async () => {
    const [s, i] = [await get(p.page + "/api/v2/status.json"), await get(p.page + "/api/v2/incidents.json").catch(() => null)];
    return { ...p, at: now, state: s.status.indicator, words: s.status.description, listed: i ? i.incidents.map(x => ({ id: x.id, name: x.name, impact: x.impact, from: time(x.started_at || x.created_at), to: time(x.resolved_at), url: x.shortlink || p.page })) : [] };
  });
  lights.push(got || was.desk?.lights?.list.find(x => x.id === p.id) || { ...p, at: null, state: null, words: null, listed: [] });
}
const google = await tryTo("Google Cloud status", async () => {
  const j = await get("https://status.cloud.google.com/incidents.json");
  const ai = j.filter(x => (x.affected_products || []).some(a => /vertex|gemini|agent platform|generative/i.test(a.title)) || /vertex|gemini/i.test(x.external_desc || ""));
  const listed = ai.map(x => ({ id: x.id, name: (x.external_desc || "").split("\n")[0].slice(0, 140), impact: { high: "major", medium: "minor", low: "minor" }[x.severity] || "minor", from: time(x.begin), to: time(x.end), url: "https://status.cloud.google.com/" + (x.uri || "") }));
  const on = listed.filter(x => !x.to);
  return { id: "google", name: "Google Cloud AI", page: "https://status.cloud.google.com", at: now, state: on.some(x => x.impact === "major") ? "major" : on.length ? "minor" : "none", words: on.length ? on[0].name : "No AI incidents reported", listed };
});
lights.splice(2, 0, google || was.desk?.lights?.list.find(x => x.id === "google") || { id: "google", name: "Google Cloud AI", page: "https://status.cloud.google.com", at: null, state: null, words: null, listed: [] });

// ------------------------------------------------------------------ the wire
const clean = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(apos|rsquo|lsquo);/g, "’").replace(/&(ldquo|rdquo);/g, '"').replace(/&(nbsp|#160);/g, " ").replace(/&(ndash|mdash);/g, "–").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const pick = (x, tag) => { const m = x.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i")); return m ? clean(m[1]) : ""; };
function read(xml) {
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/g)].map(([x]) => {
    const href = (x.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i) || x.match(/<link[^>]*href="([^"]+)"/i) || [])[1];
    const link = pick(x, "link") || href || pick(x, "guid");
    return { title: pick(x, "title"), url: clean(link || ""), t: Date.parse(pick(x, "pubDate") || pick(x, "published") || pick(x, "dc:date") || pick(x, "updated") || pick(x, "date")) || null };
  }).filter(i => i.title && /^https?:\/\//.test(i.url));
}
const MONEY = /digital (asset|curren|money|euro|dollar|pound)|stablecoin|crypto|bitcoin|blockchain|token|cbdc|defi|distributed ledger|on-?chain|tokeni[sz]|payment|ledger/i;
const FEEDS = {
  blockchain: [
    ["Coin Metrics", "https://coinmetrics.substack.com/feed"], ["Glassnode", "https://insights.glassnode.com/rss/"], ["a16z crypto", "https://a16zcrypto.com/feed/"], ["Chainalysis", "https://www.chainalysis.com/blog/feed/"],
    ["Ethereum Foundation", "https://blog.ethereum.org/feed.xml"], ["Nomadic Labs, Tezos", "https://research-development.nomadic-labs.com/feeds/all.atom.xml"], ["Tezos Commons", "https://news.tezoscommons.org/feed"], ["Bitcoin Optech", "https://bitcoinops.org/feed.xml"],
    ["Vitalik Buterin", "https://vitalik.eth.limo/feed.xml"], ["Ethereum Research", "https://ethresear.ch/latest.rss", { cap: 3 }], ["Delving Bitcoin", "https://delvingbitcoin.org/latest.rss", { cap: 3 }], ["Tezos Agora", "https://forum.tezosagora.org/latest.rss", { cap: 3 }],
    ["Cryptology ePrint", "https://eprint.iacr.org/rss/rss.xml", { cap: 3 }], ["Bank for International Settlements", "https://www.bis.org/doclist/wppubls.rss", { only: MONEY }], ["Federal Reserve", "https://www.federalreserve.gov/feeds/feds_notes.xml", { only: MONEY }], ["Federal Reserve", "https://www.federalreserve.gov/feeds/feds.xml", { only: MONEY }],
    ["New York Fed", "https://libertystreeteconomics.newyorkfed.org/feed/", { only: MONEY }], ["SEC", "https://www.sec.gov/news/pressreleases.rss", { only: MONEY }], ["CFTC", "https://www.cftc.gov/RSS/RSSGP/rssgp.xml", { only: MONEY }]
  ],
  intelligence: [
    ["OpenAI", "https://openai.com/news/rss.xml"], ["Google DeepMind", "https://deepmind.google/blog/rss.xml"], ["Google Research", "https://research.google/blog/rss/"], ["Microsoft Research", "https://www.microsoft.com/en-us/research/feed/"],
    ["Mistral", "https://mistral.ai/rss.xml"], ["Hugging Face", "https://huggingface.co/blog/feed.xml"], ["Epoch AI", "https://epochai.substack.com/feed"], ["METR", "https://metr.org/feed.xml"], ["Berkeley AI Research", "https://bair.berkeley.edu/blog/feed.xml"],
    ["MIT News", "https://news.mit.edu/rss/topic/artificial-intelligence2", { cap: 3, only: /\bAI\b|artificial|machine.learning|neural|language model|algorithm|robot|\bagents?\b|chatbot/i }], ["Georgetown CSET", "https://cset.georgetown.edu/feed/"], ["Import AI", "https://importai.substack.com/feed"]
  ]
};
const wire = { at: now, blockchain: [], intelligence: [], papers: [], sources: [] };
await Promise.all(Object.entries(FEEDS).flatMap(([board, feeds]) => feeds.map(async ([from, url, o = {}]) => {
  const got = await tryTo(from, async () => { const x = read(await get(url, { as: "text", ms: 30000 })); if (!x.length) throw new Error("no entries"); return x; });
  const kept = was.wire?.[board]?.filter(i => i.feed === url) || [];
  const seen = new Map(kept.map(i => [i.url, i.t]));
  let rows = got ? got.filter(i => !o.only || o.only.test(i.title)).map(i => ({ ...i, t: i.t ?? seen.get(i.url) ?? now, from, feed: url })).filter(i => i.t <= now + DAY && now - i.t < 75 * DAY).sort((a, b) => b.t - a.t).slice(0, o.cap || 5) : kept;
  wire[board].push(...rows);
  wire.sources.push({ from, feed: url, board, ok: !!got, at: got ? now : was.wire?.sources?.find(s => s.feed === url)?.at ?? null });
})));
const canon = u => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/$/, "").toLowerCase();
for (const b of ["blockchain", "intelligence"]) { const seen = new Set(); wire[b] = wire[b].sort((a, c) => c.t - a.t).filter(i => { const k = canon(i.url), t = i.title.toLowerCase(); if (seen.has(k) || seen.has(t)) return false; seen.add(k); seen.add(t); return true; }).slice(0, 60); }
wire.papers = await tryTo("papers", async () => (await get("https://huggingface.co/api/daily_papers?limit=100")).map(p => ({ title: clean(p.title), url: `https://arxiv.org/abs/${p.paper.id}`, t: Date.parse(p.publishedAt), votes: p.paper.upvotes, from: "arXiv" })).filter(p => now - p.t < 8 * DAY).sort((a, b) => b.votes - a.votes).slice(0, 20)) || was.wire?.papers || [];

// ------------------------------------------------------------------ what changed, and whether a bell would have rung
const h = was.history || { since: now, rates: [], arrivals: [], incidents: {}, strikes: [], watches: {}, runs: 0 };
h.at = now; h.runs = (h.runs || 0) + 1;
const strike = (kind, subject, text, facts) => { h.strikes.push({ t: now, board: WATCHES[kind].board, kind, subject, text, facts, by: "collector" }); notes.push("RANG: " + text); };
const watch = (kind, subject, over, calm, ring) => { const k = kind + ":" + subject, r = step(kind, h.watches[k], { over, calm, t: now }); h.watches[k] = r.s; if (r.say === "strike") ring(); };
if (coins?.at === now && year) for (const c of FOUR) {
  const live = coins.list.find(x => x.id === c.id), u = live && year.closes[c.sym] ? unusual(live.d1, dailyMoves(year.closes[c.sym])) : null;
  if (u) watch("price", c.name, u.past, Math.abs(u.now) < u.calm, () => strike("price", c.name, headline.price(c.name, u), { move: u.now, limit: u.limit, larger: u.larger, of: u.of, price: live.price }));
}
if (pegs?.at === now) for (const p of pegs.list.slice(0, 10)) {
  const off = x => x != null && Math.abs(x - 1) >= 0.005;
  watch("dollar", p.name, off(p.price) && off(p.second), Math.abs(p.price - 1) <= 0.0025, () => strike("dollar", p.name, headline.dollar(p.name, p.price), { price: p.price, second: p.second }));
}
if (models?.at === now) {
  const before = was.desk?.models?.list, top = [...models.list].filter(m => m.score != null).sort((a, b) => b.score - a.score), best = top[0]?.score ?? 0;
  if (before) {
    const was10 = new Set([...before].filter(m => m.score != null).sort((a, b) => b.score - a.score).slice(0, 10).map(m => m.id).concat(edge(before).map(e => e.m.id)));
    const prev = new Map(before.map(m => [m.id, m]));
    for (const m of models.list) {
      const p = prev.get(m.id);
      if (!p) { h.arrivals.push({ t: now, id: m.id, short: m.short, maker: m.maker, score: m.score, in: m.in, out: m.out }); }
      else for (const side of ["in", "out"]) if (p[side] !== m[side]) {
        h.rates.push({ t: now, id: m.id, short: m.short, maker: m.maker, side, from: p[side], to: m[side] });
        if (was10.has(m.id) && p[side] > 0 && Math.abs(m[side] / p[side] - 1) >= 0.1) strike("rate", m.short, headline.rate(m.short, p[side], m[side], side), { id: m.id, side, from: p[side], to: m[side] });
      }
      if (m.score != null && m.score >= best - 5 && now - m.listed < 7 * DAY && !h.strikes.some(s => s.kind === "arrival" && s.facts?.id === m.id) && (!p || p.score == null)) strike("arrival", m.short, headline.arrival(m.short, m.score, best), { id: m.id, score: m.score, best });
    }
  }
}
for (const l of lights) {
  const mine = h.incidents[l.id] ??= { name: l.name, page: l.page, since: null, list: [] }, by = new Map(mine.list.map(i => [i.id, i]));
  for (const i of l.listed) by.set(i.id, i);
  mine.list = [...by.values()].filter(i => (i.to ?? now) > now - 95 * DAY).sort((a, b) => b.from - a.from);
  const first = Math.min(...l.listed.map(i => i.from), Infinity);
  // A status page lists only its latest incidents. We know the whole story only back to the oldest one it shows, or since we began.
  mine.since = Math.min(mine.since ?? Infinity, isFinite(first) ? first : now);
  if (l.at === now) watch("service", l.name, ["major", "critical"].includes(l.state), l.state === "none" || l.state === "minor", () => strike("service", l.name, headline.service(l.name, l.listed.find(i => !i.to)?.name), { state: l.state, page: l.page }));
  delete l.listed;
}
h.rates = h.rates.slice(-600); h.arrivals = h.arrivals.slice(-400); h.strikes = h.strikes.slice(-300);

await save("desk.json", { at: now, coins, pegs, models, vitals, lights: { at: now, list: lights } });
await save("wire.json", wire); if (year) await save("year.json", year); await save("history.json", h);
console.log(new Date(now).toISOString(), `coins ${coins?.list.length} (${coins?.at === now ? "new" : "kept"}), dollar coins ${pegs?.list.length}, models ${models?.list.length}, wire ${wire.blockchain.length} + ${wire.intelligence.length} + ${wire.papers.length} papers, year ${Object.keys(year?.closes || {}).length} coins, strikes so far ${h.strikes.length}`);
for (const n of notes) console.log(" -", n);
