// minute.js: the words of the minute, written from whatever the desk knows right now. No page and no clock of its own, so it can be tested.
//
//   minute(s) gives a list of lines: { plate, who, text, from }
//     plate  which picture goes with it (see film.js)
//     who    Calendar or Calculator. s.last is the newest bell of the past day, if there was one: { when, now, kind, subject, text, facts }
//     text   what's said, or a function that writes it at the moment it's said, for the line that counts blocks as they land
//     from   the readings it rests on, so the page can put the source and the time under the picture
//
// Every line is a fact with a source, or it isn't there. If a reading is missing or late, its line is left out.
// Nothing here says what will happen, or what anybody should do about it.
import { DAY, MIN, duration, novels, number, plural, price } from "./sums.js";

const C = "Calendar", K = "Calculator";
const ok = Number.isFinite;
const way = p => p >= 0 ? "up" : "down";
export const percent = p => { const a = Math.abs(p); return `${a >= 9.95 ? a.toFixed(0) : a.toFixed(1)}%`; };
export const cost = usd => usd === 0 ? "nothing" : usd < 0.995 ? `${+(usd * 100).toFixed(usd < 0.0995 ? 1 : 0)} cents` : `$${Number.isInteger(+usd.toFixed(2)) ? number(usd) : usd.toFixed(2)}`;
const wholes = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const count = n => wholes[n] ?? number(n);
const Cap = s => s.charAt(0).toUpperCase() + s.slice(1);

// The coins that are meant to move. Dollar coins, gold coins and other coins in a wrapper are built to stand still or to follow another.
export function movers(coins, pegged = []) {
  const still = new Set(pegged);
  return (coins || []).filter(c => ok(c?.d1) && ok(c.price) && !still.has(c.id) && !/^(W|ST|WST|CB|WB)(ETH|BTC)$/.test(c.sym) && !/^(XAUT|PAXG)$/.test(c.sym)
    && !(Math.abs(c.d1) < 0.2 && Math.abs(c.d7 ?? 9) < 0.7 && Math.abs(c.d30 ?? 9) < 1.3));
}

// The newest thing from each board, from somebody whose name means something out loud, and not too old to be called new.
const KNOWN = /federal reserve|new york fed|^bank for international|^sec$|cftc|ethereum foundation|vitalik|coin metrics|glassnode|chainalysis|a16z|optech|nomadic|openai|deepmind|google research|microsoft|mistral|hugging face|epoch|metr|berkeley|mit news|cset|import ai/i;
export function pick(items, now, days = 10) {
  const fresh = (items || []).filter(i => i?.title && i.from && ok(i.t) && i.t <= now + DAY && now - i.t < days * DAY && i.title.length <= 110);
  return fresh.find(i => KNOWN.test(i.from)) || fresh[0] || null;
}
export const tidy = t => t.replace(/\s+/g, " ").replace(/[\s.:;,–-]+$/, "").trim();

export function clockWords(h, m) { return m === 0 ? `${h % 12 || 12} o’clock` : `${h % 12 || 12}:${String(m).padStart(2, "0")}`; }
// "2:09 this afternoon", "10:41 last night", "9 o’clock yesterday morning"
export function rangAt(then, today) { const p = partOfDay(then.hour), same = then.day === today.day; return `${clockWords(then.hour, then.minute)} ${same ? p === "night" ? (then.hour < 5 ? "this morning" : "tonight") : `this ${p}` : p === "night" ? "last night" : `yesterday ${p}`}`; }
export const partOfDay = h => h < 5 ? "night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";

export function minute(s) {
  const L = [], add = (plate, who, text, from = []) => L.push({ plate, who, text, from });

  const when = `It’s ${clockWords(s.hour, s.minute)} on ${s.weekday} ${partOfDay(s.hour)} in El Segundo.`;
  add("clock", C, s.last?.now ? `${when} One of the bells has rung.` : s.quiet ? `${when} Both bells are quiet.` : `${when} This is Two Bells.`);
  if (s.last) { const x = s.last, f = x.facts; add("bell", K, `${x.now ? "It" : "The last bell"} rang at ${x.when}. ${x.kind === "rate" && ok(f?.from) && ok(f?.to) ? `${x.subject} went from ${cost(f.from)} to ${cost(f.to)} to ${f.side === "in" ? "read" : "write"} a million tokens.` : x.text}`, ["history"]); }

  const b = s.btc;
  if (b && ok(b.price)) {
    add("week", K, !ok(b.d1) ? `Bitcoin is ${price(b.price)}.` : Math.abs(b.d1) < 0.05 ? `Bitcoin is ${price(b.price)}, right where it was this time yesterday.` : `Bitcoin is ${price(b.price)}, ${way(b.d1)} ${percent(b.d1)} since this time yesterday.`, ["live", "coins"]);
    const u = s.odds;
    if (u && u.of >= 300) add("year", C, u.larger === 0 ? `It hasn’t moved that far on any of the last ${u.of} days. That one’s news.`
      : u.larger < 0.05 * u.of ? `It’s moved further than that on only ${number(u.larger)} of the last ${u.of} days. That one’s news.`
      : u.larger <= 0.25 * u.of ? `It’s moved further than that on ${number(u.larger)} of the last ${u.of} days. Busier than most.`
      : `It’s moved further than that on ${number(u.larger)} of the last ${u.of} days. So, an ordinary day.`, ["year"]);
  }

  const M = movers(s.coins, s.pegged);
  if (M.length >= 12) {
    const up = M.filter(c => c.d1 > 0).length, down = M.filter(c => c.d1 < 0).length, far = [...M].sort((x, y) => Math.abs(y.d1) - Math.abs(x.d1))[0];
    const more = up >= down, n = more ? up : down, split = n === M.length ? `every one is ${more ? "up" : "down"}` : `${count(n)} are ${more ? "up" : "down"}`;
    add("board", K, `Of the ${number(M.length)} biggest coins that are meant to move, ${split}. ${far.name} went furthest, ${way(far.d1)} ${percent(far.d1)}.`, ["coins"]);
  }

  if (s.blocks) add("lanes", C, () => {
    const n = s.blocks(), made = [["Solana", n.solana], ["Tezos", n.tezos], ["Ethereum", n.ethereum]].filter(([, x]) => x > 0).map(([name, x], i) => `${i ? "" : `${name} has made `}${i ? `${name} ` : ""}${x > 20 ? `about ${Math.round(x / 10) * 10}` : count(x)}${i ? "" : ` ${x === 1 ? "block" : "blocks"}`}`);
    const lead = made.length ? `Since we started talking, ${made.length > 1 ? `${made.slice(0, -1).join(", ")} and ${made.at(-1)}` : made[0]}.` : "Blocks are on their way.";
    const age = n.bitcoinAge;
    return n.bitcoin > 0 ? `${lead} Bitcoin has made one too, and those take ten minutes on average.` : ok(age) && age > -30 * MIN && age < 6 * 60 * MIN ? `${lead} Bitcoin’s last one was ${age < 1.5 * MIN ? "a minute" : duration(age)} ago.` : lead;
  }, ["blocks"]);

  if (s.best && s.cheap && s.best.in > 0 && s.cheap.in > 0) {
    const n = m => { const v = novels(m); return v < 0.95 ? "less than one novel" : v < 1.5 ? "about one novel" : v < 10 ? `about ${count(Math.round(v))} novels` : `about ${number(Math.round(v))}`; };
    add("shelf", K, `On to AI. A dollar gets ${n(s.best)} read by ${s.best.short}, and ${n(s.cheap)} by ${s.cheap.short}.`, ["models"]);
  }

  const news = s.arrivals || [];
  if (news.length) {
    const m = news[0], week = news.filter(x => s.now - x.listed < 7 * DAY).length;
    add("arrivals", C, `${week > 1 ? `${Cap(count(week))} AI models went on sale in the past week. The newest is` : week === 1 ? "One AI model went on sale in the past week:" : "The newest AI model on the shelf is"} ${m.short}, from ${m.maker}, at ${cost(m.in)} to read a million tokens.`, ["models"]);
  }

  const L7 = (s.lights || []).filter(l => l.state != null);
  if (L7.length >= 4) {
    const bad = L7.filter(l => l.state !== "none"), rest = L7.length - bad.length;
    add("lamps", K, !bad.length ? `All ${count(L7.length)} AI services we watch say they’re working.`
      : bad.length === 1 ? `${bad[0].name} says: ${tidy(bad[0].words || "something’s wrong")}. The other ${count(rest)} AI services say they’re working.`
      : `${bad.slice(0, -1).map(l => l.name).join(", ")} and ${bad.at(-1).name} are reporting trouble. ${rest ? `The other ${count(rest)} say they’re working.` : ""}`.trim(), ["lights"]);
  }

  const w = [pick(s.wire?.blockchain, s.now), pick(s.wire?.intelligence, s.now)].filter(Boolean);
  if (w.length) add("wire", C, w.map((i, k) => `${k ? "And from" : "New to read, from"} ${i.from}: ${tidy(i.title)}.`).join(" ").replace(/([?!])\./g, "$1"), ["wire"]);
  L.at(-1).items = w.length ? w : undefined;

  add("close", K, "That’s the minute. If anything happens, we’ll ring.");
  L.forEach((l, i) => { l.who = i % 2 ? K : C; });                   // they take turns, whatever's been left out
  return L;
}

// About how long a line takes to say, or to read if nobody's saying it.
export const seconds = copy => 0.9 + copy.split(/\s+/).length * 0.34 + (copy.match(/\$[\d,.]+|\d+(\.\d+)?%/g) || []).length * 0.6;
