import { desk, soft } from "./data.js";
import { watch } from "./watch.js";
import { list as andList,
  FOUR, HOUR, MIN, SENTENCE, SENTENCE_TOKENS, arrow, exactly, dailyMoves,
  duration, edge, expense, move, novels, number, price, rate, unusual
} from "./sums.js";
import { partOfDay } from "./minute.js";
import * as furniture from "./furniture.js";

const {
  el, external, sourceLine, missing, modelPair, coinQuote,
  published, reading, readSetting, timeLabel, writeSetting, bulletinSnapshot, age, pacificParts
} = furniture;
const $ = id => document.getElementById(id);
const finite = Number.isFinite;
const array = value => Array.isArray(value) ? value : [];
const boards = ["blockchain", "intelligence"];
const firstLook = "Taking a first look.";
const art = $("desk-art"), headline = $("headline"), receipt = $("desk-receipt");
const [chain, intelligence] = boards.map(board => $(board + "-entrance"));
const [chainMini, intelligenceMini] = boards.map(board => $(board + "-mini"));
const writer = $("receipt-writer");

function text(node, value) {
  const copy = soft(value);
  if (node.textContent !== copy) node.textContent = copy;
}

function field(node, name, value) {
  text(node.querySelector(`[data-field="${name}"]`), value);
}

function showSource(node, r, label) {
  const signature = [r?.at, r?.source, r?.url, r?.state, r?.trouble].join("\n");
  if (node.dataset.sourceSignature !== signature && !node.contains(document.activeElement)) {
    node.dataset.sourceSignature = signature;
    node.replaceChildren(sourceLine(r, label));
  }
}

const value = () => el("span", { class: "desk-value" }, "Awaiting first quote");
const row = (...children) => el("div", { class: "desk-row" }, children);

function section(mount, heading, ...children) {
  mount.append(el("section", { class: "desk-instrument" }, el("h2", {}, heading), children));
}

const quoteList = el("ul", { class: "desk-prices" });
const blockList = el("ul", { class: "desk-blocks" });
const coinRows = FOUR.map(coin => {
  const figure = value(), source = el("div"), detail = el("p", { class: "desk-price-sentence" });
  const quote = el("li", { class: "desk-quote" }, row(coin.name, figure), source);
  if (coin.id === "bitcoin") quote.append(detail);
  quoteList.append(quote);
  const blockFigure = value(), blockSource = el("div");
  const trace = el("div", { class: "desk-block-trace", "aria-hidden": "true" });
  blockList.append(el("li", { class: "desk-block" }, row(coin.name, blockFigure), trace, blockSource));
  return { coin, quote, figure, source, detail, blockFigure, trace, blockSource };
});
const quoteSource = el("div");
const blockSource = el("p", { class: "tb-source" }, "Source · mempool.space, PublicNode and TzKT · as they land");
section(chainMini, "Blockchain prices", quoteList, quoteSource);
section(chainMini, "Block clocks", blockList, blockSource);

const modelList = el("ul", { class: "desk-models" });
const modelNote = el("p", { class: "desk-meta" }, "Dollars to read, then write, a million tokens.");
const modelSource = el("div");
section(intelligenceMini, "Intelligence prices", modelNote, modelList, modelSource);
const serviceList = el("ul", { class: "desk-services" });
const serviceSource = el("div");
section(intelligenceMini, "Service lights", serviceList, serviceSource);

const wireSlots = [chainMini, intelligenceMini, $("mobile-wire")].map((mount, i) => {
  const list = el("ol", { class: "desk-wire" }), source = el("div");
  section(mount, i === 2 ? "What made the news?" : "The wire", list, source);
  return { list, source };
});

const costs = [...receipt.querySelectorAll(".desk-costs dd")];
const balance = $("receipt-balance"), balanceLabel = $("receipt-balance-label");
const exact = $("receipt-exact"), posting = $("receipt-posting"), verdict = $("receipt-verdict");
const estimate = $("receipt-estimate"), methods = $("receipt-methods");
const feeSource = $("receipt-fees"), writerSource = $("receipt-writer-source");
text($("receipt-sentence"), SENTENCE);
// The receipt is worked out again whenever a price moves, so its dateline moves too.
const dateline = () => text($("receipt-when"), `${new Date().toLocaleDateString("en-US", { weekday: "long", timeZone: "America/Los_Angeles" })} ${partOfDay(pacificParts().hour)} in El Segundo`);
dateline(); setInterval(dateline, MIN);
text($("receipt-token-count"), `Estimated at ${number(SENTENCE_TOKENS)} output tokens, excluding the prompt.`);

function bitcoinComparison(quote) {
  const year = reading("year");
  if (quote.state === "late" || !finite(quote.d1) || year?.state === "late" ||
      !Array.isArray(year?.value?.BTC)) return null;
  return unusual(quote.d1, dailyMoves(year.value.BTC).filter(day => finite(day.pct)));
}

function renderPrices() {
  const bitcoin = coinQuote("bitcoin");
  for (const item of coinRows) {
    const q = item.coin.id === "bitcoin" ? bitcoin : coinQuote(item.coin.id);
    item.quote.classList.toggle("is-late", q.state === "late" && finite(q.price));
    text(item.figure, finite(q.price)
      ? `${price(q.price)}  ${finite(q.d1) ? `${arrow(q.d1)} ${move(q.d1)}` : "Move unavailable"}`
      : "Quote unavailable");
    item.source.hidden = !q.trouble && q.state !== "late";
    showSource(item.source, q);
  }
  showSource(quoteSource, bitcoin);
  field(chain, "figure", coinRows[0].figure.textContent);
  chain.title = ["Bitcoin", coinRows[0].figure.textContent, bitcoin.trouble].filter(Boolean).join(" · ");
  chain.classList.toggle("is-late", bitcoin.state === "late" && finite(bitcoin.price));
  const comparison = bitcoinComparison(bitcoin);
  text(coinRows[0].detail, comparison?.sentence || reading("year")?.trouble || bitcoin.trouble || "Year comparison unavailable.");
}

function renderBlocks() {
  const now = Date.now(), r = reading("blocks");
  for (const item of coinRows) {
    const b = r?.value?.[item.coin.id];
    const elapsed = finite(b?.at) ? Math.max(0, (now - b.at) / 1000) : null;
    text(item.blockFigure, finite(b?.height)
      ? `${number(b.height)} · ${elapsed === null ? "Wait unavailable" :
        elapsed < 60 ? `${number(Math.floor(elapsed))} s` : duration(Math.floor(elapsed / 60) * MIN)}`
      : "Block unavailable");
    item.blockFigure.classList.toggle("is-late", r?.state === "late");
    const cuts = array(b?.seen).filter(t => t > now - MIN && t <= now);
    item.trace.replaceChildren(...cuts.map(t => {
      const cut = el("i");
      cut.style.left = `${100 * (1 - (now - t) / MIN)}%`;
      return cut;
    }));
    item.blockSource.hidden = !r?.trouble && r?.state !== "late";
    showSource(item.blockSource, { ...r, at: b?.at, source: b?.from || r?.source, value: b?.height });
  }
}

const hasRate = r => finite(r) && r >= 0;
const opus = models => models.find(m => m?.short && /\bOpus\s+5\.6\b/i.test(m.short) &&
  hasRate(m.in) && hasRate(m.out));

function renderModels() {
  const r = reading("models"), models = array(r?.value);
  const featured = opus(models);
  const scored = models.filter(m => m?.short && finite(m.score) && hasRate(m.in) && hasRate(m.out));
  text(modelNote, scored.length ? `Dollars to read, then write, a million tokens. Of ${number(scored.length)} tested models, nothing beats these for less.`
    : "Dollars to read, then write, a million tokens.");
  const rows = edge(scored).reverse().slice(0, 7).map(({ m }) => {
    const count = novels(m);
    return el("li", {}, row(m.short, el("span", { class: "desk-value" }, `${rate(m.in)} / ${rate(m.out)}`)),
      el("p", { class: "desk-meta" }, `Scores ${number(m.score)}. A dollar reads ${number(count, count < 10 ? 1 : 0)} novels.`));
  });
  modelList.replaceChildren(...(rows.length ? rows : [el("li", {}, missing(r, "Scored models unavailable"))]));
  modelList.classList.toggle("is-late", r?.state === "late");
  intelligence.classList.toggle("is-late", r?.state === "late");
  field(intelligence, "figure", featured ? `${rate(featured.in)} / ${rate(featured.out)}` : "Prices unavailable");
  intelligence.title = [featured?.short || "Opus 5.6 prices unavailable", r?.trouble].filter(Boolean).join(" · ");
  showSource(modelSource, r);

  const options = models.filter(m => m?.id && m.short && hasRate(m.out));
  const signature = JSON.stringify(options.map(m => [m.id, m.short]));
  if (writer.dataset.options !== signature && document.activeElement !== writer) {
    writer.dataset.options = signature;
    writer.replaceChildren(el("option", { value: "" }, "Desk selection"),
      ...options.map(m => el("option", { value: m.id }, m.short)));
    const saved = readSetting("writer", "");
    if (options.some(m => m.id === saved)) writer.value = saved;
  }
}

function estimates() {
  const modelR = reading("models"), feeR = reading("fees"), models = array(modelR?.value);
  const selected = models.find(m => m?.id === writer.value && hasRate(m.out)) ||
    opus(models) || modelPair(models).best;
  const fees = Object.fromEntries(["satPerVb", "ethGasWei", "ethDataGas", "solLamports"]
    .filter(key => hasRate(feeR?.value?.[key])).map(key => [key, feeR.value[key]]));
  const quotes = FOUR.map(coin => [coin.id, coinQuote(coin.id)]);
  const prices = {}, fresh = {};
  for (const [id, q] of quotes) {
    if (!hasRate(q.price)) continue;
    prices[id] = q.price;
    if (q.state !== "late" && feeR?.state !== "late") fresh[id] = q.price;
  }
  return {
    shown: expense(selected, fees, prices),
    usable: expense(modelR?.state === "late" ? null : selected, fees, fresh),
    modelR, feeR, quotes
  };
}

const chargeFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

function charge(usd) {
  const c = usd * 100;
  if (c > 0 && c < 0.000001) return "less than 0.000001¢";
  return `${chargeFormat.format(c)}¢`;
}

function renderReceipt() {
  const { shown, usable, modelR, feeR, quotes } = estimates();
  const reliable = [usable.write, ...usable.rows.map(r => r.usd)];
  [shown.write, ...shown.rows.map(r => r.usd)].forEach((v, i) => {
    text(costs[i], finite(v) ? exactly(v) : "Unavailable");
    costs[i].classList.toggle("is-late", finite(v) && !finite(reliable[i]));
  });

  const complete = finite(usable.change);
  const amount = Math.abs(usable.change) * 100;
  text(balance, !complete ? "Balance unavailable" : usable.owing
    ? (amount >= 100 ? `$${number(amount / 100, 2)}` : charge(amount / 100))
    : `${number(Math.round(amount))}¢`);
  text(balanceLabel, !complete ? "" : usable.owing ? "still owed after $1" : "left from $1");
  balance.classList.toggle("is-missing", !complete);
  const trouble = [...new Set([modelR?.trouble, feeR?.trouble, ...quotes.map(([, q]) => q.trouble)].filter(Boolean))];
  text(exact, complete
    ? ""
    : trouble.join(" ") || "The balance needs all five charges.");
  text(posting, usable.posting || (usable.write === 0
    ? "The writer charges nothing for this sentence." : "The Bitcoin posting comparison is unavailable."));
  text(verdict, usable.sentence);

  const times = [feeR?.at, modelR?.at, ...quotes.map(([, q]) => q.at)].filter(t => finite(t) && t > 0);
  text(estimate, complete && times.length
    ? `Estimated at ${timeLabel(Math.min(...times), { date: true })} · Industry Next`
    : "Complete estimate time unavailable · Industry Next");

  const details = shown.rows.map(r => `${r.name}. ${r.why}`);
  if (methods.dataset.copy !== details.join("\n")) {
    methods.dataset.copy = details.join("\n");
    methods.replaceChildren(...details.map(line => el("li", {}, line)));
  }
  showSource(feeSource, feeR, "Fees");
  showSource(writerSource, modelR, "Writer rates");
}

function renderLights() {
  if (serviceList.contains(document.activeElement)) return;
  const r = reading("lights");
  serviceList.replaceChildren(...array(r?.value).filter(Boolean).map(light => {
    const old = finite(light.at) && Date.now() - light.at > 10 * MIN;
    const state = light.state === "none" ? "Working" : light.words || "No answer";
    return el("li", { class: "desk-service" },
      row(external(light.page, light.name || "Service"),
        el("span", { class: "desk-light", "data-state": light.state || "missing" }, state, old ? el("small", {}, ` ${age(light.at)}`) : "")));
  }));
  if (!serviceList.children.length) serviceList.append(el("li", {}, missing(r, "Service reports unavailable")));
  showSource(serviceSource, r);
}
serviceList.addEventListener("focusout", () => setTimeout(renderLights, 0));

function renderWire() {
  const r = reading("wire"), seen = new Set(), counts = [0, 0];
  const items = boards.flatMap((board, i) => array(r?.value?.[board]).map(item => ({ ...item, i })))
    .filter(item => item.title).sort((a, b) => (b.t || 0) - (a.t || 0)).filter(item => {
      let key = `${item.from}\n${item.title}`;
      try {
        const url = new URL(item.url);
        if (url.protocol === "https:" || url.protocol === "http:") {
          url.hash = "";
          for (const param of [...url.searchParams.keys()]) {
            if (param.startsWith("utm_")) url.searchParams.delete(param);
          }
          key = url.href;
        }
      } catch {}
      if (seen.has(key) || counts[item.i] >= 3) return false;
      seen.add(key);
      counts[item.i]++;
      return true;
    });
  wireSlots.forEach(({ list, source }, i) => {
    if (list.contains(document.activeElement)) return;
    list.replaceChildren(...items.filter(item => i === 2 || i === item.i).map(item =>
      el("li", {}, external(item.url, item.title), el("p", { class: "desk-meta" },
        `${item.from || "Publisher unavailable"} · ${published(item.t)}`))));
    if (!list.children.length) list.append(el("li", {}, missing(r, "Headlines unavailable")));
    showSource(source, r);
  });
}
for (const { list } of wireSlots) list.addEventListener("focusout", () => setTimeout(renderWire, 0));

const states = () => boards.map(board => ({ board, ...watch.bell(board) }));
const currentStrike = (bells = states()) => bells.filter(b => b.strike && b.strike.by !== "practice" && finite(b.strike.t))
  .sort((a, b) => b.strike.t - a.strike.t)[0];

function renderWatch() {
  const bells = states(), finding = currentStrike(bells);
  const unavailable = [...new Set(bells.flatMap(b => b.missing || []))];
  const incomplete = unavailable.length || bells.some(b => b.state === "partial");
  const copy = finding ? finding.text || "A bell rang." : incomplete
    ? bells.some(b => b.text === firstLook) ? firstLook : `Still waiting for ${andList(unavailable)}.`
    : "Both bells quiet.";
  text(headline, copy);
  headline.title = [copy, unavailable.length ? `Waiting for ${unavailable.join(", ")}.` : ""].filter(Boolean).join(" ");
}

const highlightTargets = {
  btc: [chain, coinRows[0].quote], novels: [intelligence, modelList],
  receipt: [receipt], strike: [headline], bells: [art]
};
function highlight(ref, speaker) {
  for (const [key, targets] of Object.entries(highlightTargets)) {
    for (const node of targets) node.classList.toggle("is-highlighted", key === ref);
  }
  for (const slot of art.querySelectorAll("[data-speaker]")) {
    slot.classList.toggle("speaking", slot.dataset.speaker === speaker);
  }
}

for (const [speaker, day] of [["Calendar", 11], ["Calculator", 12]]) {
  const slot = art.querySelector(`[data-speaker="${speaker}"]`);
  if (typeof OfficeNoun === "undefined") continue;
  const supplied = OfficeNoun.svg(OfficeNoun.forDay(day));
  const free = supplied.replace(/<rect\b(?=[^>]*\bwidth\s*=\s*["']100%["'])[^>]*>/i, "");
  const image = new DOMParser().parseFromString(free, "image/svg+xml").documentElement;
  if (image.localName === "svg") slot.append(document.importNode(image, true));
}

const controls = furniture.mount({
  board: "desk",
  snapshot: () => bulletinSnapshot({
    expense: estimates().usable, btc: bitcoinComparison(coinQuote("bitcoin")),
    strike: currentStrike()?.strike || null
  }),
  highlight, bulletinButton: $("bulletin"), soundButton: $("sound"), bulletinPanel: $("bulletin-panel")
});
for (const button of art.querySelectorAll("button[data-bell]")) {
  button.addEventListener("click", () => controls.evidence(button.dataset.bell, { preview: true }));
}
headline.addEventListener("click", () => {
  const finding = currentStrike();
  if (finding) controls.evidence(finding.board);
  else controls.book();
});
$("watch-book").addEventListener("click", () => controls.book());
for (const id of ["bell-methods", "lead-methods"]) $(id).addEventListener("click", controls.methods);

// The receipt, as a message: a dated one that still makes sense when the prices have moved.
const send = $("receipt-send");
let sendLabel;
send.addEventListener("click", async () => {
  const names = [...receipt.querySelectorAll(".desk-costs dt")].map(node => node.textContent);
  const url = new URL(".", location.href).href;
  const message = ["Two Bells · El Segundo", timeLabel(Date.now(), { date: true }), "One sentence, four blockchains, one dollar.", "",
    ...names.map((name, i) => `${name}: ${costs[i].textContent}`), `${balance.textContent} ${balanceLabel.textContent}`].join("\n");
  const say = words => { text(send, words); clearTimeout(sendLabel); sendLabel = setTimeout(() => text(send, "Send the receipt"), 4000); };
  try {
    if (navigator.share) { await navigator.share({ title: "Two Bells", text: message, url }); return; }
    await navigator.clipboard.writeText(`${message}\n\n${url}`);
    say("Copied. Paste it anywhere.");
  } catch (e) {
    if (e?.name !== "AbortError") say("That didn't work here. Try a screenshot.");
  }
});
writer.addEventListener("change", () => {
  writeSetting("writer", writer.value);
  renderReceipt();
});
writer.addEventListener("blur", renderModels);

function renderQuotesAndReceipt() {
  renderPrices();
  renderReceipt();
}

for (const key of ["coins", "live", "year", "fees"]) desk.on(key, renderQuotesAndReceipt);
desk.on("models", () => { renderModels(); renderReceipt(); });
desk.on("lights", renderLights);
desk.on("wire", renderWire);
desk.on("history", renderWatch);
watch.on(renderWatch);

const wall = matchMedia("(min-width: 1201px)");
let lampTimer;
watch.onStrike(strike => {
  if (strike.by !== "practice") renderWatch();
  if (document.hidden) return;
  const picture = art.getBoundingClientRect();
  const centre = art.parentElement.getBoundingClientRect();
  const commands = $("commands").getBoundingClientRect();
  const bottom = Math.min(commands.top, window.visualViewport?.height ?? window.innerHeight,
    wall.matches ? centre.bottom : Infinity);
  const top = wall.matches ? Math.max(0, centre.top) : 0;
  if (picture.width <= 0 || picture.bottom <= top || picture.top >= bottom) return;
  art.classList.add("lamp-on");
  clearTimeout(lampTimer);
  lampTimer = setTimeout(() => art.classList.remove("lamp-on"), strike.by === "practice" ? 5000 : HOUR);
});

renderModels();
renderQuotesAndReceipt();
renderBlocks();
renderLights();
renderWire();
renderWatch();

setInterval(() => {
  if (document.hidden) return;
  renderBlocks();
  renderWatch();
}, 1000);
setInterval(() => {
  if (document.hidden) return;
  renderModels();
  renderQuotesAndReceipt();
}, 15_000);

window.__B__ = { desk, watch, furniture };
