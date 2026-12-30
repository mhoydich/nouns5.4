// two-bells-text.js: the desk's readings as plain words, for a reader that doesn't run the page's scripts.
// Every line is a reading with its source and time. A reading that isn't there is left out.
import { price } from "../../public/two-bells/lib/sums.js";

const ok = Number.isFinite;
const list = section => Array.isArray(section?.list) ? section.list : [];
const stamp = t => ok(t) ? `${new Date(t).toISOString().slice(0, 16).replace("T", " ")} UTC` : "time not given";
const day = t => new Date(t).toISOString().slice(0, 10);
const moved = p => !ok(p) ? "" : Math.abs(p) < 0.05 ? ", about where it was 24 hours ago" : `, ${p > 0 ? "up" : "down"} ${Math.abs(p).toFixed(1)}% in 24 hours`;
const from = (s, fb) => s?.source ? (s.url ? `${s.source}, ${s.url}` : s.source) : fb;
const modelSource = s => `${from(s, "OpenRouter, https://openrouter.ai/models")}. Scores are the ${s?.scores || "Artificial Analysis Intelligence Index, by way of OpenRouter"}`;
const part = (title, source, at, lines) => lines.length ? ["", `## ${title}`, "", `Source: ${source}. Read ${stamp(at)}.`, "", ...lines] : [];

export function twoBellsText(desk, wire = null) {
  const coins = list(desk.coins).filter(c => ok(c.price)).slice(0, 10);
  const pegs = list(desk.pegs).filter(c => ok(c.price)).slice(0, 5);
  const models = list(desk.models).filter(m => ok(m.score) && ok(m.in) && m.in > 0 && ok(m.out)).sort((a, b) => b.score - a.score).slice(0, 12);
  const lights = list(desk.lights).filter(l => l.words);
  const news = ["blockchain", "intelligence"].flatMap(board => (Array.isArray(wire?.[board]) ? wire[board] : []).filter(i => i?.title && /^https:/.test(i.url) && ok(i.t)).slice(0, 5));
  return [
    "# Two Bells, in plain text",
    "",
    `The readings behind https://www.industrynext.xyz/two-bells/ as of ${stamp(desk.at)}. Facts with a time and a source. Not advice, and nothing here says what will happen.`,
    ...part("Coin prices, in US dollars", from(desk.coins, "CoinGecko, https://www.coingecko.com"), desk.coins?.at, coins.map(c => `- ${c.name} (${c.sym}): ${price(c.price)}${moved(c.d1)}`)),
    ...part("Dollar coins", from(desk.pegs, "CoinGecko, https://www.coingecko.com/en/categories/stablecoins"), desk.pegs?.at, pegs.map(c => `- ${c.name} (${c.sym}): $${c.price.toFixed(4)}`)),
    ...part("AI models: dollars to read, then write, a million tokens", modelSource(desk.models), desk.models?.at, models.map(m => `- ${m.short} (${m.maker}): $${m.in} to read, $${m.out} to write, score ${m.score}`)),
    ...part("What AI services say about themselves", "each service's own status page", desk.lights?.at, lights.map(l => `- ${l.name}: ${l.words} (${l.page})`)),
    ...part("New to read", "each publisher's own feed", wire?.at, news.map(i => `- ${day(i.t)}, ${i.from}: ${i.title} ${i.url}`)),
    "",
    "## Everything, as JSON",
    "",
    "- https://raw.githubusercontent.com/mhoydich/nouns5.4/two-bells-data/desk.json (prices, models and status)",
    "- https://raw.githubusercontent.com/mhoydich/nouns5.4/two-bells-data/wire.json (headlines and papers)",
    "",
  ].join("\n");
}
