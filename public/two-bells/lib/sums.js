// sums.js: every sum and every sentence on Two Bells, with nothing about the page in it.
// The same file runs in the visitor's browser and in the half-hourly collector (scripts/two-bells-collect.mjs),
// so the two can never disagree about what counts as unusual.

export const MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;

export const FOUR = [
  { id: "bitcoin", sym: "BTC", name: "Bitcoin" },
  { id: "ethereum", sym: "ETH", name: "Ethereum" },
  { id: "solana", sym: "SOL", name: "Solana" },
  { id: "tezos", sym: "XTZ", name: "Tezos" }
];

// The specimen. 280 characters, 280 bytes. It is priced every day and never changes.
export const SENTENCE = "At eleven twenty-eight on a Saturday night in El Segundo, a Calendar and a Calculator sat down at a desk, put a dollar between them, and agreed to find out how much of it they would have left after asking a machine to write this sentence and four separate networks to remember it.";
export const SENTENCE_TOKENS = 70;                 // about four characters to a token
export const TOKENS_PER_NOVEL = 80000 / 0.75;      // 80,000 English words, about three words to four tokens

// ---------------------------------------------------------------- numbers as words

const group = (n, d) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
export const number = (n, d = 0) => n == null || !isFinite(n) ? "–" : group(n, d);

// A price in dollars. Four figures that matter below a dollar, cents up to a thousand, whole dollars above.
export function price(n) {
  if (n == null || !isFinite(n)) return "–";
  if (n === 0) return "$0";
  const a = Math.abs(n);
  if (a >= 1000) return "$" + group(n, 0);
  if (a >= 1) return "$" + group(n, 2);
  const d = Math.min(8, Math.max(2, 3 - Math.floor(Math.log10(a))));
  return "$" + group(n, d);
}

// An AI price per million tokens: $4, $0.30, $0.021
export function rate(n) {
  if (n == null || !isFinite(n)) return "–";
  if (n === 0) return "free";
  if (Number.isInteger(n)) return "$" + n;
  if (n >= 0.1) return "$" + group(n, 2);
  return "$" + String(+n.toPrecision(2));
}

// A small amount of money, in cents: 20¢, 0.34¢, 0.0003¢. A dollar or more goes back to dollars.
export function cents(usd) {
  if (usd == null || !isFinite(usd)) return "–";
  const c = usd * 100;
  if (c === 0) return "0¢";
  if (c >= 99.5) return "$" + group(usd, 2);
  if (c >= 10) return group(c, 0) + "¢";
  if (c >= 1) return String(+c.toFixed(1)) + "¢";
  if (c < 0.000005) return "less than 0.00001¢";
  return String(+c.toPrecision(2)).replace(/e-(\d+)/, (m, k) => m) + "¢";
}

// The same, to the hundredth of a cent once it passes a cent. For a receipt somebody will add up: 20.17¢.
export const exactly = usd => { const c = usd * 100; return isFinite(c) && usd != null && c >= 1 && c < 99.995 ? c.toFixed(2) + "¢" : cents(usd); };

export const arrow = pct => pct == null ? "" : pct > 0 ? "↑" : pct < 0 ? "↓" : "→";
export const move = (pct, d = 2) => { if (pct == null || !isFinite(pct)) return "–"; const n = Math.abs(pct).toFixed(d); return (+n === 0 ? "" : pct > 0 ? "+" : "−") + n + "%"; };

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = "  twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
// Whole numbers as a person says them, for captions and for speech.
export function say(n) {
  n = Math.round(n);
  if (n < 0) return "minus " + say(-n);
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "");
  if (n < 1000) return ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " and " + say(n % 100) : "");
  if (n < 1e6) return say(Math.floor(n / 1000)) + " thousand" + (n % 1000 ? (n % 1000 < 100 ? " and " : " ") + say(n % 1000) : "");
  return group(n, 0);
}
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// 1.03 -> "one point zero three"
export function sayPoint(n, d = 2) {
  const [a, b] = Math.abs(n).toFixed(d).split(".");
  return say(+a) + (b && +b ? " point " + [...b.replace(/0+$/, "")].map(k => ONES[+k]).join(" ") : "");
}
export const plural = (n, one, many = one + "s") => `${number(n)} ${n === 1 ? one : many}`;
export const list = a => a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1);

// ---------------------------------------------------------------- is today unusual?

// closes: [["2025-12-26", 87800.1], ...], UTC days, oldest first. Gives the last `n` daily moves.
// `before` leaves out any day that hadn't finished by then, so today's 24 hours are never compared with a piece of themselves.
export function dailyMoves(closes, before = Date.now() - DAY, n = 365) {
  const out = [];
  for (let i = 1; i < closes.length; i++) {
    const [day, close] = closes[i], prev = closes[i - 1][1], end = Date.parse(day) + DAY;
    if (prev > 0 && close > 0 && !(end > before)) out.push({ day, pct: (close / prev - 1) * 100, close, prev });
  }
  return out.slice(-n);
}

// now: the rolling 24-hour move in percent. moves: from dailyMoves.
// `limit` is the size of move that only 5 days in 100 beat. `past` is true when today beats it.
export function unusual(now, moves) {
  const of = moves.length;
  if (now == null || !of) return null;
  const size = moves.map(m => Math.abs(m.pct)).sort((a, b) => a - b), a = Math.abs(now);
  const larger = size.filter(x => x > a).length, smaller = size.filter(x => x < a).length;
  const at = share => size[Math.min(of - 1, Math.ceil(share * of) - 1)];
  const full = of >= 350;
  return {
    now, of, larger, smaller, full, limit: at(0.95), calm: at(0.9), median: at(0.5),
    past: full && smaller >= Math.ceil(0.95 * of), near: Math.min(1, a / at(0.95)),
    word: larger >= 0.9 * of ? "A very quiet day." : larger > 0.25 * of ? "An ordinary day." : larger > 0.05 * of ? "A busier day than most." : "An unusual day.",
    sentence: larger === 0 ? `No day in the last ${of} moved further.`
      : larger === of ? "Every day we measured moved further."
      : larger < 0.05 * of ? `Only ${plural(larger, "day")} in the last ${of} moved further.`
      : `On ${larger} of the last ${of} days it moved further, up or down.`
  };
}

// ---------------------------------------------------------------- blocks

export const CLOCKS = {
  bitcoin: { every: 600, late: 70 * MIN, say: "about every ten minutes, and never on time" },
  ethereum: { every: 12, late: 60e3, say: "every 12 seconds" },
  tezos: { every: 6, late: 60e3, say: "every 6 seconds" },
  solana: { every: 0.4, late: 20e3, say: "more than twice a second" }
};
export function median(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// The chance of waiting at least this long for a Bitcoin block, if blocks arrive at a steady average of one in ten minutes.
export const chanceOfWait = seconds => Math.exp(-seconds / 600);
export function waitSentence(seconds) {
  const p = chanceOfWait(seconds), m = Math.round(seconds / 60);
  const odds = p > 0.5 ? "Most waits are at least this long." : p > 0.02 ? `About ${Math.round(p * 100)} waits in 100 are at least this long.` : `About ${Math.max(1, Math.round(p * 1000))} waits in 1,000 are at least this long.`;
  return `${m < 1 ? "Less than a minute" : plural(m, "minute")} since the last block. ${odds} The next one isn't due. It never is.`;
}

// ---------------------------------------------------------------- dollars that promise to be dollars

export const offBy = p => (p - 1) * 1e4;           // hundredths of a cent
export function pegs(coins) {
  const good = coins.filter(c => c.price > 0);
  const within = good.filter(c => Math.abs(c.price - 1) < 0.005).length;
  const worst = [...good].sort((a, b) => Math.abs(b.price - 1) - Math.abs(a.price - 1))[0];
  return {
    of: good.length, within, worst,
    sentence: !good.length ? "" : within === good.length ? `All ${good.length} we checked are within half a cent of a dollar.`
      : `Of ${good.length} we checked, ${within} are within half a cent of a dollar.`
  };
}

// ---------------------------------------------------------------- what things cost

// fees: { satPerVb, ethGasWei, xtzFee (tez), solLamports }, prices: { bitcoin, ethereum, solana, tezos } in dollars
export function sendCosts(fees, prices) {
  const f = fees || {}, p = prices || {}, x = (a, b) => a == null || b == null ? null : a * b;
  return [
    { id: "bitcoin", name: "Bitcoin", native: x(f.satPerVb, 141 * 1e-8), unit: "BTC", why: "One payment in, two out: 141 virtual bytes at the going rate for the next few blocks." },
    { id: "ethereum", name: "Ethereum", native: x(f.ethGasWei, 21000 * 1e-18), unit: "ETH", why: "21,000 units of gas at the current gas price." },
    { id: "solana", name: "Solana", native: x(f.solLamports ?? 5000, 1e-9), unit: "SOL", why: "The base fee for one signature. No tip." },
    { id: "tezos", name: "Tezos", native: f.xtzFee ?? null, unit: "tez", why: "The middle fee of the last few hundred plain transfers." }
  ].map(r => ({ ...r, usd: x(r.native, p[r.id]) }));
}
export function sendSentence(rows) {
  const known = rows.filter(r => r.usd != null), under = known.filter(r => r.usd < 0.01).length;
  if (known.length < 4) return "We can't see every fee right now.";
  return under === 4 ? "Sending $20 costs less than a penny on all four." : under === 0 ? "Sending $20 costs a penny or more on all four."
    : `Sending $20 costs less than a penny on ${say(under)} of these four networks.`;
}

export const writeCost = (model, tokens = SENTENCE_TOKENS) => model ? model.out * tokens / 1e6 : null;

// What it costs to put the 280 bytes inside an ordinary transaction on each network. Nothing is ever sent.
export function publishCosts(fees, prices) {
  const f = fees || {}, p = prices || {}, x = (a, b) => a == null || b == null ? null : a * b;
  return [
    { id: "bitcoin", name: "Bitcoin", native: x(f.satPerVb, 405 * 1e-8), unit: "BTC", why: "An OP_RETURN output holding 280 bytes, one input and change: 405 virtual bytes." },
    { id: "ethereum", name: "Ethereum", native: x(f.ethGasWei, (f.ethDataGas ?? 32200) * 1e-18), unit: "ETH", why: `A plain transaction carrying 280 bytes: ${number(f.ethDataGas ?? 32200)} units of gas.` },
    { id: "tezos", name: "Tezos", native: 0.00065, unit: "tez", why: "A call carrying 280 bytes: a tenth of a thousandth of a tez, plus a millionth for each byte, plus a little gas." },
    { id: "solana", name: "Solana", native: x(f.solLamports ?? 5000, 1e-9), unit: "SOL", why: "A memo of 280 bytes. The base fee for one signature." }
  ].map(r => ({ ...r, usd: x(r.native, p[r.id]) }));
}

// The standing expense report: one sentence written once and published four times, out of a dollar.
export function expense(model, fees, prices) {
  const write = writeCost(model), rows = publishCosts(fees, prices);
  const missing = rows.filter(r => r.usd == null).map(r => r.name).concat(write == null ? ["the writer"] : []);
  const total = missing.length ? null : write + rows.reduce((s, r) => s + r.usd, 0);
  const more = write == null ? [] : rows.filter(r => r.usd != null && r.usd > write);
  const who = model ? model.short : "the model";
  return {
    write, rows, total, missing, change: total == null ? null : 1 - total, owing: total != null && total > 1,
    // The observation worth taking home: how many sentences the writer would write for one Bitcoin posting.
    posting: write > 0 && rows[0].usd != null ? (r => r >= 1.5 ? `One Bitcoin posting costs about as much as having ${who} write ${number(r)} sentences.`
      : r > 0.67 ? `Posting it on Bitcoin costs about what ${who} charges to write it.`
      : `One sentence from ${who} costs more than posting it on Bitcoin.`)(rows[0].usd / write) : "",
    sentence: missing.length ? `We can't total this until we hear from ${list(missing)}.`
      : more.length === 4 ? `All four networks charge more to publish a sentence than ${who} charges to write it.`
      : more.length === 0 ? `Tonight ${who} charges more to write a sentence than any of these networks charges to publish it.`
      : `${cap(say(more.length))} ${more.length === 1 ? "network charges" : "networks charge"} more to publish a sentence than ${who} charges to write it. ${cap(say(4 - more.length))} ${more.length === 3 ? "charges" : "charge"} less.`
  };
}

// ---------------------------------------------------------------- the shelf

// Two releases of one model can share a name. The newest keeps it, the older ones say when they came out.
export function uniqueNames(list) {
  const by = new Map(); for (const m of list) by.set(m.short, [...(by.get(m.short) || []), m]);
  for (const same of by.values()) if (same.length > 1) same.sort((a, b) => b.listed - a.listed).slice(1).forEach((m, i) => {
    const d = new Date(m.listed), name = `${m.short}, ${"Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[d.getUTCMonth()]} ${d.getUTCDate()}`;
    m.short = list.some(o => o !== m && o.short === name) ? `${name} (${i + 2})` : name; });
  return list;
}

export const bill = (m, inTokens, outTokens) => (m.in * inTokens + m.out * outTokens) / 1e6;
export const novels = m => m.in > 0 ? 1e6 / m.in / TOKENS_PER_NOVEL : Infinity;
// How to draw a dollar's worth of reading as books on shelves, 25 to a shelf. Past 500 novels one book stands for ten, or a hundred, and says so.
export function library(m) {
  if (!m || !(m.in >= 0)) return null;
  const n = novels(m); if (!isFinite(n)) return { novels: Infinity, books: 0, each: 1, label: "As many as you like. Reading is free." };
  const each = n <= 500 ? 1 : n <= 5000 ? 10 : 100, books = Math.floor(n / each);
  return { novels: n, books, part: n / each - books, each, label: n < 1 ? `${Math.round(n * 100)}% of one novel` : `${number(n, n < 10 && Math.abs(n - Math.round(n)) > 0.05 ? 1 : 0)} ${Math.round(n) === 1 ? "novel" : "novels"}` };
}
export const installments = m => m.in > 0 && m.context > 0 ? Math.ceil(1e6 / m.in / m.context) : null;

// The models nothing else beats on both counts: at least as clever, at least as cheap, and better at one of them.
export function edge(models, inTokens = 1e6, outTokens = 1e5) {
  const known = models.filter(m => m.score != null && m.in > 0).map(m => ({ m, cost: bill(m, inTokens, outTokens) }));
  known.sort((a, b) => a.cost - b.cost || b.m.score - a.m.score);
  const out = []; let best = -Infinity;
  for (const x of known) if (x.m.score > best) { out.push(x); best = x.m.score; }
  return out;
}
// The most useful true sentence about the shelf at this workload: the best model, and the cheapest one within two points of it.
export function shelfSentence(models, inTokens = 1e6, outTokens = 1e5) {
  const known = models.filter(m => m.score != null && m.in > 0); if (known.length < 3) return "";
  const cost = m => bill(m, inTokens, outTokens), top = [...known].sort((a, b) => b.score - a.score || cost(a) - cost(b))[0];
  const rival = known.filter(m => m !== top && m.score >= top.score - 6 && cost(m) < cost(top) * 0.8).sort((a, b) => b.score - a.score || cost(a) - cost(b))[0];
  const money = n => n >= 1 ? "$" + group(n, 2) : cents(n);
  if (!rival) return `At this workload ${top.short} scores highest, at ${money(cost(top))} a month.`;
  return `${top.short} scores ${top.score} and would cost ${money(cost(top))}. ${rival.short} scores ${rival.score} and would cost ${money(cost(rival))}.`;
}

// Two models on one workload: "Your month costs $6.00 with Claude Opus 5.6 or 3¢ with DeepSeek V4.1 Flash. Claude Opus 5.6 scores 25 points higher."
export function compareSentence(a, b, inTokens = 1e6, outTokens = 1e5) {
  if (!a || !b) return ""; const money = n => n >= 0.995 ? "$" + group(n, 2) : cents(n);
  const first = `Your month costs ${money(bill(a, inTokens, outTokens))} with ${a.short} or ${money(bill(b, inTokens, outTokens))} with ${b.short}.`;
  if (a.score == null || b.score == null) return `${first} ${[a, b].filter(m => m.score == null).map(m => m.short).join(" and ")} ${a.score == null && b.score == null ? "haven't" : "hasn't"} been scored.`;
  const d = a.score - b.score; return `${first} ${d === 0 ? "They score the same." : `${(d > 0 ? a : b).short} scores ${plural(Math.abs(d), "point")} higher.`}`;
}

// ---------------------------------------------------------------- service lights

// incidents: [{ from, to (or null while it is going on), impact, name }]. Overlaps count once. "none" and maintenance don't count.
export function trouble(incidents, now, days = 30, knownSince = null) {
  const start = now - days * DAY;
  const spans = incidents.filter(i => i.impact && !["none", "maintenance"].includes(i.impact))
    .map(i => [Math.max(start, i.from), Math.min(now, i.to ?? now), i]).filter(s => s[1] > s[0]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [a, b] of spans) { const last = merged.at(-1); if (last && a <= last[1]) last[1] = Math.max(last[1], b); else merged.push([a, b]); }
  const ms = merged.reduce((s, [a, b]) => s + b - a, 0);
  const partial = knownSince != null && knownSince > start;
  return { ms, spans: merged, count: spans.length, partial, since: partial ? knownSince : start };
}
export function duration(ms) {
  const m = Math.round(ms / MIN), h = Math.floor(m / 60);
  if (m < 1) return "none"; if (h < 1) return plural(m, "minute"); if (h >= 48) return plural(Math.round(h), "hour");
  return plural(h, "hour") + (m % 60 ? " " + plural(m % 60, "minute") : "");
}

// ---------------------------------------------------------------- the two bells
// One continuing event earns one strike. A watch strikes when its test is past the limit for long enough,
// and will not strike again until things have been calm for long enough.

export const WATCHES = {
  price: { board: "blockchain", title: "Price", rule: "One of the four coins we always show moves further in 24 hours than it did on 95 days in 100 over the last year, at two checks five minutes apart.", hold: 5 * MIN, rest: 24 * HOUR },
  dollar: { board: "blockchain", title: "Dollar", rule: "One of the ten biggest dollar coins sits half a cent or more away from a dollar for five minutes, and two price sources agree.", hold: 5 * MIN, rest: 15 * MIN },
  block: { board: "blockchain", title: "Block", rule: "No new block for 70 minutes on Bitcoin, a minute on Ethereum or Tezos, or 20 seconds on Solana, and a second node says the same.", hold: 0, rest: 0 },
  service: { board: "intelligence", title: "Service", rule: "An AI company's own status page reports a major outage.", hold: 0, rest: 30 * MIN },
  rate: { board: "intelligence", title: "Model price", rule: "The price of a top-ten model, or of one that nothing beats for less, changes by a tenth or more.", hold: 0, rest: 0 },
  arrival: { board: "intelligence", title: "Arrival", rule: "A new model turns up within five points of the best one, within a week of being listed.", hold: 0, rest: 0 }
};

// A little memory for one watch. step(over, calm, t) gives "strike", "over" or "quiet".
// Everything it needs to remember is in `s`, so it can be written down and picked up again.
export function step(kind, s, { over, calm, t }) {
  const w = WATCHES[kind]; s = { since: null, struck: null, calmSince: null, ...s };
  if (s.struck != null) {                          // already rung for this one: wait for calm
    if (calm) { s.calmSince ??= t; if (t - s.calmSince >= (kind === "price" ? 0 : w.rest) && t - s.struck >= (kind === "price" ? w.rest : 0)) s = { since: null, struck: null, calmSince: null }; }
    else s.calmSince = null;
    return { s, say: s.struck != null ? "over" : "quiet" };
  }
  if (!over) { s.since = null; return { s, say: "quiet" }; }
  s.since ??= t;
  if (t - s.since >= w.hold) { s.struck = t; s.calmSince = null; return { s, say: "strike" }; }
  return { s, say: "quiet" };
}

// What the watch book writes down when a bell rings.
export const headline = {
  price: (name, u) => u.larger === 0 ? `${name} moved further than on any of the last ${u.of} days.` : `${name} moved further than on ${u.of - u.larger} of the last ${u.of} days.`,
  dollar: (name, p) => `${name} is ${(Math.abs(p - 1) * 100).toFixed(2)} cents ${p < 1 ? "below" : "above"} a dollar.`,
  block: (name, ms) => `${name} hasn't made a block for ${duration(Math.max(ms, MIN))}.`,
  service: (name, what) => `${name} reports a major outage${what ? `: ${what}` : ""}.`,
  rate: (name, a, b, side) => `${name} now charges ${rate(b)} to ${side === "in" ? "read" : "write"} a million tokens. It was ${rate(a)}.`,
  arrival: (name, score, top) => `${name} arrived with a score of ${score}. The best is ${top}.`
};

// ---------------------------------------------------------------- the bulletin
// s: { time: "eleven twenty-eight", place, btc: unusual(), coins: [{name, pct}], cheap, best, expense, strike (or null), lights }
// Calendar does the dates. Calculator does the small change. 95 to 110 words, and it always ends on something ordinary.
export function bulletin(s) {
  const L = [], C = "Calendar", K = "Calculator", up = p => p >= 0 ? "up" : "down";
  const add = (who, text, ref) => L.push({ who, text, ref });
  const b = s.btc, e = s.expense;
  if (s.strike) {
    add(C, `It's ${s.time} in El Segundo, and one of the bells has rung. ${s.strike.text}`, "strike");
    add(K, "We checked it twice. That's why you're hearing about it.", "strike");
  } else {
    add(C, `It's ${s.time} in El Segundo. Neither bell has rung.${b ? ` Bitcoin is ${up(b.now)} ${sayPoint(b.now)} percent. We'll come back to whether that's news.` : ""}`, "btc");
  }
  if (s.best && s.cheap) {
    const n = m => { const v = novels(m); return v < 1 ? "less than one novel's" : v < 1.5 ? "about one novel's" : `about ${say(v)} novels'`; };
    add(K, `A dollar buys ${n(s.best)} worth of reading from ${s.best.spoken || s.best.short}. From ${s.cheap.spoken || s.cheap.short}, ${n(s.cheap).replace(/ novels'$/, "")}. Reading only. No book report.`, "novels");
  }
  if (e && e.total != null) {
    const c = usd => { const v = usd * 100; return v >= 9.5 ? `${say(v)} cents` : v >= 1 ? `${sayPoint(v, 1)} cents` : v >= 0.095 ? `${say(v * 100)} hundredths of a cent` : v >= 0.0095 ? `${say(v * 100)} ${Math.round(v * 100) === 1 ? "hundredth" : "hundredths"} of a cent` : "next to nothing"; };
    add(C, `Tonight's expense report is one sentence. ${cap(c(e.write))} to write. ${cap(c(e.rows[0].usd))} to publish on Bitcoin.`, "receipt");
    add(K, e.owing ? "Add the other three networks, and a dollar doesn't cover it." : `Add Ethereum, Tezos and Solana, and you'd still have about ${say(e.change * 100)} cents left from a dollar.`, "receipt");
  }
  if (b) {
    const n = b.larger;
    add(C, n === 0 ? "As for Bitcoin, no day in the past year moved further. That one's news." : n < 0.05 * b.of ? `As for Bitcoin, only ${say(n)} ${n === 1 ? "day" : "days"} in the past year moved further. That one's news.`
      : `As for Bitcoin, ${say(n)} days in the past year saw a bigger move. ${n > 0.25 * b.of ? "An ordinary day for Bitcoin." : "Busier than most, and nothing to get up for."}`, "btc");
  }
  add(K, "That's the desk. We'll ring if anything happens.", "bells");
  return L;
}
// 23:28 -> "eleven twenty-eight"
export function sayTime(h, m) {
  const H = say(h % 12 || 12);
  return m === 0 ? (h === 0 ? "midnight" : h === 12 ? "noon" : H + " o'clock") : `${H} ${m < 10 ? "oh " + say(m) : say(m)}`;
}
