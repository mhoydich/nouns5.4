/**
 * mount(options) installs the furniture in #masthead, #tape and #commands.
 * #hour-strips is optional on boards. Options include board, root, snapshot(),
 * highlight(ref, who), bulletinButton, soundButton and bulletinPanel.
 * Returns evidence(board, {preview}), book({strike}), methods(), bulletin()
 * and setLobby(active). Call sound and speech controls from a user gesture.
 */
import { desk, soft, waiting } from "./data.js";
import { watch } from "./watch.js";
import {
  FOUR, HOUR, MIN, WATCHES, arrow, bulletin, dailyMoves, expense, move,
  number, price, rate, sayTime, unusual
} from "./sums.js";

const BOARDS = ["blockchain", "intelligence"];
const NAME = { blockchain: "Blockchain", intelligence: "Intelligence" };
const INDEX = {
  blockchain: [["Price", "quote"], ["Clocks", "blocks"], ["Fees", "send"], ["Market", "market"]],
  intelligence: [["Dollar", "reading-room"], ["Compare", "shelf"], ["Services", "lights"], ["Models", "models"]]
};
const PT = "America/Los_Angeles";
const SVG = "http://www.w3.org/2000/svg";
const TOKEN = "On one board, a token is something you can send somebody. On the other, it's a small piece of language a computer charges to read or write. A dollar works on both boards.";
const SCORE = [
  [0.56, 0, 1, 1], [0.56, 1, 0.67, 0.9], [0.92, 0, 1, 0.65],
  [0.92, 1.7, 1.8, 0.55], [1.19, 0, 2.67, 0.325], [1.7, 0, 1.67, 0.35],
  [2, 0, 1.46, 0.25], [2.74, 0, 1.33, 0.2], [3, 0, 1.33, 0.15],
  [3.76, 0, 1, 0.1], [4.07, 0, 1.33, 0.075]
];
const REFERENCE = { blockchain: 440, intelligence: 660 };
const DECAY = 4, TAIL = 2 ** -10, STRIKE_GAIN = 0.0135;
const $ = id => document.getElementById(id);
const finite = Number.isFinite;
const validTime = t => finite(t) && t > 0 && t <= 8.64e15;
const array = value => Array.isArray(value) ? value : [];
const real = strike => strike && strike.by !== "practice" && validTime(strike.t);
const measured = s => typeof s === "string" && s.trim() && !/\b(?:NaN|Infinity)\b/.test(s);
const byNewest = (a, b) => b.t - a.t;
const title = key => key.charAt(0).toUpperCase() + key.slice(1);
let nextId = 0;

function text(node, value) {
  const copy = soft(value);
  if (node.textContent !== copy) node.textContent = copy;
}

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value != null && value !== false) node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat(Infinity)) {
    if (child != null) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function webAddress(url) {
  try {
    const parsed = new URL(url);
    return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : "";
  } catch { return ""; }
}

export function external(url, label) {
  const href = webAddress(url);
  return href ? el("a", { href, rel: "noopener" }, label) : el("span", {}, label);
}

export function readSetting(key, fallback = null) {
  if (key !== "v1") {
    try { return JSON.parse(localStorage.getItem(`two-bells:${key}`)) ?? fallback; } catch {}
  }
  return fallback;
}

export function writeSetting(key, value) {
  if (key === "v1") return;
  try { localStorage.setItem(`two-bells:${key}`, JSON.stringify(value)); } catch {}
}

const pacificClock = new Intl.DateTimeFormat("en-US", {
  timeZone: PT, hourCycle: "h23", hour: "numeric", minute: "numeric", second: "numeric"
});
const pacificDate = new Intl.DateTimeFormat("en-US", {
  timeZone: PT, year: "numeric", month: "long", day: "numeric"
});
const utcDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC", year: "numeric", month: "long", day: "numeric"
});
const clocks = [PT, "UTC"].map(timeZone => [false, true].map(seconds =>
  new Intl.DateTimeFormat("en-US", {
    timeZone, hour12: timeZone === PT, hour: "numeric", minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {})
  })
));

export function pacificParts(at = Date.now()) {
  return Object.fromEntries(pacificClock.formatToParts(at).filter(p => p.type !== "literal")
    .map(p => [p.type, Number(p.value)]));
}

export function timeLabel(at = Date.now(), { utc = false, seconds = false, date = false } = {}) {
  if (!validTime(at)) return "Time unavailable";
  const time = clocks[Number(utc)][Number(seconds)].format(at).replace(/\s+/g, " ").toLowerCase();
  return `${time} ${utc ? "UTC" : "PT"}${date ? ` · ${(utc ? utcDate : pacificDate).format(at)}` : ""}`;
}

export function published(at, now = Date.now()) {
  if (!validTime(at)) return "Date unknown";
  const dayOnly = at % (24 * HOUR) === 0;
  if (!dayOnly && pacificDate.format(at) === pacificDate.format(now)) return timeLabel(at).replace(/ PT$/, "");
  return new Intl.DateTimeFormat("en-US", {
    month: "short", day: "numeric", timeZone: dayOnly ? "UTC" : PT
  }).format(at);
}

export function age(at, now = Date.now()) {
  if (!validTime(at)) return "Age unavailable";
  const elapsed = Math.max(0, now - at);
  if (elapsed < MIN) return `${number(Math.floor(elapsed / 1000))} sec ago`;
  if (elapsed < HOUR) return `${number(Math.floor(elapsed / MIN))} min ago`;
  if (elapsed < 24 * HOUR) return `${number(Math.floor(elapsed / HOUR))} hr ago`;
  const days = Math.floor(elapsed / (24 * HOUR));
  return `${number(days)} ${days === 1 ? "day" : "days"} ago`;
}

export function sourceLine(r, label = "Source") {
  if (waiting() && !validTime(r?.at)) return el("p", { class: "tb-source" }, "…");
  const name = r?.source || "Provider unavailable";
  const stamp = validTime(r?.at)
    ? el("time", { datetime: new Date(r.at).toISOString(), title: timeLabel(r.at, { date: true, seconds: true }) }, timeLabel(r.at))
    : "Time unavailable";
  return el("p", { class: `tb-source${r?.state === "late" ? " tb-stale" : ""}` },
    `${label} · `, external(r?.url, name), " · ", stamp, " · ",
    el("span", { "data-tb-age": validTime(r?.at) ? r.at : null }, age(r?.at)),
    r?.state === "late" && r?.value != null ? " · Last available reading" : "",
    r?.trouble ? ` · ${r.trouble}` : "");
}

export function missing(r, label = "Awaiting first quote") {
  return el("span", { class: "tb-missing" }, soft(label), r?.trouble ? ` · ${r.trouble}` : "");
}

export function tooltip(label, copy) {
  const id = `tb-tip-${++nextId}`;
  const trigger = el("button", { type: "button", "aria-expanded": "false", "aria-controls": id }, label);
  const note = el("span", { id, class: "tb-tip-panel", hidden: true }, copy);
  const wrapper = el("span", { class: "tb-tooltip" }, trigger, note);
  function show(visible) {
    note.hidden = !visible;
    trigger.setAttribute("aria-expanded", String(visible));
    if (visible) trigger.setAttribute("aria-describedby", id);
    else trigger.removeAttribute("aria-describedby");
  }
  trigger.addEventListener("click", () => show(note.hidden));
  trigger.addEventListener("blur", () => show(false));
  trigger.addEventListener("keydown", e => {
    if (e.key === "Escape" && !note.hidden) {
      e.preventDefault();
      e.stopPropagation();
      show(false);
    }
  });
  return wrapper;
}

export function reading(key) {
  const r = desk.get(key);
  if (!r || r.state === "late" || !r.every || Date.now() - r.at <= 3 * r.every) return r;
  return { ...r, state: "late" };
}

export function freshValue(key) {
  const r = reading(key);
  return r?.state === "fresh" ? r.value : null;
}

export function coinQuote(id) {
  const p = desk.price(id);
  const r = reading(p?.live ? "live" : "coins");
  if (!finite(p?.price)) return { ...r, value: null, trouble: r?.trouble || reading("live")?.trouble };
  return {
    ...r, ...p, value: p.price, source: p.from || r?.source,
    url: !p.from || p.from === r?.source ? r?.url : null
  };
}

export function modelPair(models) {
  const known = array(models).filter(m => m?.id && m.short && finite(m.in) && m.in >= 0 && finite(m.out) && m.out >= 0);
  const scored = known.filter(m => finite(m.score));
  const best = [...scored].sort((a, b) => b.score - a.score || a.in - b.in)[0] || null;
  const cheap = (scored.length > 1 ? scored : known).filter(m => m !== best && m.in > 0)
    .sort((a, b) => a.in - b.in || a.out - b.out)[0] || null;
  return { best, cheap };
}

export function bulletinSnapshot(overrides = {}) {
  const { hour, minute } = pacificParts();
  const quote = coinQuote("bitcoin");
  const closes = freshValue("year")?.BTC;
  const btc = quote.state !== "late" && finite(quote.d1) && Array.isArray(closes)
    ? unusual(quote.d1, dailyMoves(closes)) : null;
  const { best, cheap } = modelPair(array(freshValue("models")).filter(m => m?.in > 0));
  const fees = freshValue("fees");
  const prices = {};
  if (fees) for (const coin of FOUR) {
    const p = coinQuote(coin.id);
    if (p.state !== "late" && finite(p.price)) prices[coin.id] = p.price;
  }
  const strike = BOARDS.map(b => watch.bell(b).strike).filter(real).sort(byNewest)[0] || null;
  return { time: sayTime(hour, minute), btc, best, cheap, expense: expense(best, fees, prices), strike, ...overrides };
}

function drawing(tag, attrs) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

const scoreHeight = SCORE.reduce((sum, row) => sum + row[2], 0);
const envelope = share => SCORE.reduce((sum, [, , gain, length]) =>
  sum + (share < length ? gain * TAIL ** (share / length) : 0), 0) / scoreHeight;

function drawHour(svg, hour, board) {
  const width = 300, middle = 10;
  const x = t => Math.min(width, Math.max(0, width * (t - hour.from) / (hour.to - hour.from)));
  const lines = [drawing("line", {
    x1: 0, x2: width, y1: middle, y2: middle, stroke: "currentColor", "stroke-dasharray": "1 5", opacity: 0.55
  })];
  lines.push(...array(hour.watched).filter(([a, b]) => b > a).map(([a, b]) =>
    drawing("line", { x1: x(a), x2: x(b), y1: middle, y2: middle, stroke: "currentColor", "stroke-width": 1.6 })));
  for (const strike of array(hour.strikes).filter(real)) {
    const strikeX = x(strike.t);
    const direction = strikeX > width - 24 ? -1 : 1;
    const points = Array.from({ length: 33 }, (_, i) =>
      `${strikeX + direction * i * 0.72},${middle - 8 * envelope(i / 32)}`);
    lines.push(drawing("path", {
      d: `M ${strikeX},${middle} L ${points.join(" ")} Z`, class: "tb-bell-print"
    }));
    lines.push(board === "blockchain"
      ? drawing("rect", { x: strikeX - 1.3, y: middle - 1.3, width: 2.6, height: 2.6, fill: "currentColor" })
      : drawing("circle", { cx: strikeX, cy: middle, r: 1.5, fill: "currentColor" }));
  }
  svg.replaceChildren(...lines);
}

function localIndex(board) {
  const heading = document.querySelector(".board-heading");
  const entries = INDEX[board]?.filter(([, id]) => $(id));
  if (!heading || !entries?.length) return;
  const existing = [...heading.parentElement.querySelectorAll("nav")].find(nav =>
    entries.every(([, id]) => nav.querySelector(`a[href="#${id}"]`)));
  if (existing) {
    existing.classList.add("tb-local-index");
    return;
  }
  heading.after(el("nav", { class: "tb-local-index", "aria-label": "On this board" },
    entries.flatMap(([label, id], i) => [
      i ? el("span", { "aria-hidden": "true" }, "·") : null,
      el("a", { href: `#${id}` }, label)
    ])));
}

// The original board keeps #year as a separate instrument and renders nine market columns.
// A board with the distribution already inside its quote owns that rendering itself.
function mountOriginalBlockchain() {
  const quote = $("quote"), year = $("year"), picker = $("coin-picker");
  const quoteNumber = quote?.querySelector(".board-quote-number");
  const oldFigure = year?.querySelector("#year-chart")?.closest("figure");
  if (!quoteNumber || !picker || !oldFigure || quote.contains(year)) return;

  const graph = drawing("svg", { viewBox: "0 0 512 64", preserveAspectRatio: "none", "aria-hidden": "true" });
  const distribution = drawing("path", { d: "M2 62H510" });
  const today = drawing("path", { class: "tb-distribution-today", d: "" });
  graph.append(distribution, today);
  const caption = el("figcaption", {}, "Daily closes unavailable.");
  const detail = el("details", { class: "tb-distribution-detail" },
    el("summary", {}, "Read individual days"),
    year.querySelector(".tb-meta"), oldFigure, $("year-source"));
  quoteNumber.after(el("figure", { class: "tb-distribution" }, graph, caption), detail);
  year.hidden = true;

  const market = $("market-table"), coinToday = $("coin-today"), verdict = $("coin-verdict");
  const phone = matchMedia("(max-width: 767px)");
  let graphKey;

  function syncMarket() {
    const table = market?.querySelector("table");
    if (!table || table.tHead?.rows[0]?.cells.length !== 9) return;
    market.setAttribute("data-shared-market", "");
    const span = phone.matches ? 4 : 5;
    for (const note of table.querySelectorAll("td.board-pinned-note")) {
      if (note.colSpan !== span) note.colSpan = span;
    }
    for (const row of table.tBodies[0]?.rows || []) {
      const button = row.cells[0]?.querySelector("button");
      const symbol = button?.querySelector("small");
      if (!symbol) continue;
      if (button.firstChild?.nodeType === Node.TEXT_NODE) {
        button.firstChild.replaceWith(el("span", { class: "tb-market-name" }, button.firstChild.textContent));
      }
      const coin = FOUR.find(c => c.sym === symbol.textContent.trim());
      if (!coin) continue;
      const q = coinQuote(coin.id);
      const cell = row.cells[1];
      text(cell, finite(q.price) ? price(q.price) : "–");
      cell.title = [q.source, q.at ? timeLabel(q.at) : "", q.trouble].filter(Boolean).join(" · ") || "Price unavailable";
      cell.classList.toggle("is-late", q.state === "late");
      const daily = row.cells[3].firstElementChild;
      if (daily) {
        text(daily, move(q.d1));
        if (finite(q.d1)) daily.removeAttribute("aria-label");
        else daily.setAttribute("aria-label", "Move unavailable");
      }
    }
  }

  function syncQuote() {
    const symbol = picker.value || "BTC";
    const listed = array(reading("coins")?.value);
    const coin = FOUR.find(c => c.sym === symbol) || listed.find(c => c?.sym === symbol);
    const q = coinQuote(coin?.id);
    const history = reading("year"), closes = history?.value?.[symbol];
    const days = dailyMoves(array(closes).filter(pair => Array.isArray(pair) && pair.length >= 2))
      .filter(day => finite(day.pct));
    const sorted = days.map(day => Math.abs(day.pct)).sort((a, b) => a - b);
    const comparison = q.state !== "late" && history?.state !== "late" && finite(q.d1)
      ? unusual(q.d1, days) : null;

    if (coinToday) {
      text(coinToday, finite(q.d1) ? `${move(q.d1)} in 24 hours` : "Move unavailable");
      coinToday.classList.toggle("is-late", q.state === "late");
    }
    if (verdict) {
      const requested = new URL(location.href).searchParams.get("coin")?.toUpperCase();
      verdict.hidden = !requested || requested === symbol;
    }
    const message = comparison
      ? `${number(comparison.larger)} ${comparison.larger === 1 ? "day" : "days"} moved further.`
      : sorted.length ? "Today's comparison is unavailable." : "Daily closes unavailable.";
    const trouble = [history?.trouble, q.trouble].filter(Boolean);
    text(caption, [message, ...new Set(trouble)].join(" "));

    const key = [symbol, comparison?.now, ...sorted].join("|");
    if (key === graphKey) return;
    graphKey = key;
    const max = Math.max(0.01, Math.abs(comparison?.now ?? 0), sorted.at(-1) ?? 0);
    const x = i => 2 + 508 * i / Math.max(1, sorted.length - 1);
    const y = pct => 62 - 58 * pct / max;
    distribution.setAttribute("d", `M2 62H510${sorted.map((pct, i) =>
      `M${x(i).toFixed(2)} 62V${y(pct).toFixed(2)}`).join("")}`);
    if (comparison) {
      const at = 2 + 508 * comparison.smaller / sorted.length;
      today.setAttribute("d", `M${at} 62V${Math.min(56, y(Math.abs(comparison.now)))}`);
    } else today.setAttribute("d", "");
  }

  // The board repaints when sorting or changing the coin. Keep its controls and focus in place.
  const marketObserver = new MutationObserver(syncMarket);
  if (market) marketObserver.observe(market, { childList: true, subtree: true });
  const coinObserver = new MutationObserver(syncQuote);
  for (const node of [picker, $("coin-name"), coinToday]) {
    if (node) coinObserver.observe(node, { childList: true, subtree: true });
  }
  picker.addEventListener("change", syncQuote);
  phone.addEventListener("change", syncMarket);
  for (const key of ["coins", "live", "year"]) {
    desk.on(key, () => { syncQuote(); syncMarket(); });
  }
  syncQuote();
  syncMarket();
}

function button(label, fn, attrs = {}) {
  const node = el("button", { type: "button", ...attrs }, label);
  node.addEventListener("click", fn);
  return node;
}

function sheet() {
  const id = `tb-sheet-${++nextId}`;
  const heading = el("h2", { id, tabindex: "-1" });
  const body = el("div", { class: "tb-dialog-body" });
  const close = button("Close", () => dialog.close());
  const dialog = el("dialog", { class: "tb-dialog", "aria-labelledby": id },
    el("header", { class: "tb-dialog-head" }, heading, close), body);
  document.body.append(dialog);
  let opener;
  dialog.addEventListener("close", () => {
    if (document.activeElement === document.body && opener?.isConnected) opener.focus();
  });
  return {
    close: () => dialog.close(),
    show(label, ...children) {
      text(heading, label);
      body.replaceChildren(...children);
      if (!dialog.open) {
        opener = document.activeElement;
        dialog.showModal();
      }
      dialog.scrollTop = 0;
      heading.focus({ preventScroll: true });
    }
  };
}

const FACTS = {
  move: "Observed move (%)", limit: "Threshold", larger: "Larger moves",
  of: "Comparison days", price: "Observed price", from: "Provider",
  waited: "Elapsed wait (ms)", second: "Second price", page: "Status page",
  state: "Service state", words: "Official description", height: "Block height",
  at: "Source observation time", confirmedAt: "Confirmation time",
  confirmation: "Confirmation", calculation: "Calculation"
};

function factValue(key, value) {
  if (key === "page" || key === "url") return webAddress(value) ? external(value, "Open source") : "Source unavailable";
  if (["at", "confirmedAt", "sourceAt"].includes(key)) return timeLabel(value, { date: true, seconds: true });
  if (finite(value)) return number(value, Number.isInteger(value) ? 0 : Math.min(8, String(value).split(".")[1]?.length || 2));
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (measured(value)) return value;
  if (Array.isArray(value) && value.length) return value.map(v => factValue("", v)).join(" · ");
  return "Unavailable";
}

const recorder = strike => strike.by === "collector" ? "Our half-hourly check"
  : strike.by === "this browser" ? "This browser" : "Recorder unavailable";

function evidenceFacts(strike) {
  const facts = Object.entries(strike.facts || {});
  const rows = [
    ["Recorded", timeLabel(strike.t, { date: true, seconds: true })],
    ["Recorded by", recorder(strike)],
    ["Resolution", validTime(strike.ended) ? timeLabel(strike.ended, { date: true, seconds: true }) : "Resolution unrecorded"],
    ...facts.map(([key, value]) => [FACTS[key] || title(key.replace(/([A-Z])/g, " $1").toLowerCase()), factValue(key, value)])
  ];
  if (!facts.some(([key]) => key === "at" || key === "sourceAt")) rows.push(["Source observation time", "Unavailable"]);
  if (!facts.some(([key]) => key === "confirmation" || key === "confirmedAt")) rows.push(["Confirmation details", "Unavailable"]);
  return el("dl", { class: "tb-facts" }, rows.flatMap(([label, value]) =>
    [el("dt", {}, label), el("dd", {}, value)]));
}

function closest(bell) {
  const n = bell.nearest;
  if (!n || !measured(n.text)) return missing(null, "No threshold comparison available.");
  return el("section", {},
    el("h3", {}, bell.missing?.length || bell.state === "partial" ? "Last measured comparison" : "Nearest to ringing"),
    el("p", {}, n.text));
}

function audioBell() {
  let context;
  const resume = async () => {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      context ||= new Audio();
      if (context.state !== "running") await context.resume();
      return context.state === "running" ? context : null;
    } catch { return null; }
  };
  return {
    resume,
    returnToPage() { if (context && !document.hidden) void resume(); },
    strike(board, gain) {
      if (context?.state !== "running" || !REFERENCE[board]) return;
      const at = context.currentTime;
      for (const [ratio, hz, loudness, length] of SCORE) {
        const end = at + DECAY * length;
        const oscillator = context.createOscillator(), partial = context.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = REFERENCE[board] * ratio + hz;
        partial.gain.setValueAtTime(gain * loudness, at);
        partial.gain.exponentialRampToValueAtTime(gain * loudness * TAIL, end);
        oscillator.connect(partial);
        partial.connect(context.destination);
        oscillator.start(at);
        oscillator.stop(end);
        oscillator.onended = () => { oscillator.disconnect(); partial.disconnect(); };
      }
    }
  };
}

function makeTape(node, root, token) {
  const primary = el("div", { class: "tb-tape-group" });
  const repeat = el("div", { class: "tb-tape-group", "aria-hidden": "true" });
  const track = el("div", { class: "tb-tape-track" }, primary, repeat);
  const clip = el("div", { class: "tb-tape-clip" }, track);
  node.replaceChildren(clip, token);
  let selection = "";
  let slots = [];
  let rotation = Math.floor(Date.now() / (5 * MIN));
  function speed() {
    const width = primary.getBoundingClientRect().width;
    if (width > 0) track.style.setProperty("--tb-tape-duration", `${width / 28}s`);
  }
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(speed).observe(primary);
  else window.addEventListener("resize", speed);

  clip.addEventListener("pointerdown", () => node.setAttribute("data-touch", ""));
  const release = () => node.removeAttribute("data-touch");
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  clip.addEventListener("focusout", e => {
    if (!clip.contains(e.relatedTarget) && !node.hasAttribute("data-paused")) clip.scrollLeft = 0;
  });

  function paint() {
    const models = array(reading("models")?.value);
    const { best, cheap } = modelPair(models);
    const rest = models.filter(m => m && m !== best && m !== cheap && m.id && m.short && finite(m.in) && finite(m.out));
    const picked = rest.length ? [rest[rotation % rest.length], rest[(rotation + 1) % rest.length]] : [];
    const modelsOnTape = [...new Set([best, cheap, ...picked].filter(Boolean))];
    const chainOrder = [FOUR[0], FOUR[1], FOUR[3], FOUR[2]];
    const entries = chainOrder.flatMap((coin, i) => [
      { coin, board: "blockchain", label: coin.name, href: `${root}blockchain/?coin=${coin.sym}` },
      ...(modelsOnTape[i] ? [{
        model: modelsOnTape[i], board: "intelligence", label: modelsOnTape[i].short,
        href: `${root}intelligence/?model=${encodeURIComponent(modelsOnTape[i].id)}#shelf`
      }] : [])
    ]);
    const key = entries.map(e => `${e.href}\n${e.label}`).join("\n");
    if (key !== selection && !node.contains(document.activeElement)) {
      selection = key;
      slots = [primary, repeat].map((group, copy) => {
        group.replaceChildren();
        return entries.map(entry => {
          const value = el("span", { class: "tb-tape-value" });
          const link = el(copy ? "span" : "a", {
            class: `tb-tape-item${entry.model ? " tb-tape-model" : ""}`,
            href: copy ? null : entry.href, "data-board": entry.board
          }, entry.label, value);
          group.append(link, el("span", { class: "tb-tape-divider", "aria-hidden": "true" }, "·"));
          return { link, value, href: entry.href };
        });
      });
      speed();
    }
    const current = new Map(entries.map(e => [e.href, e]));
    for (const slot of slots.flat()) {
      const e = current.get(slot.href);
      if (!e) continue;
      const r = e.coin ? coinQuote(e.coin.id) : reading("models");
      const copy = e.coin
        ? finite(r.price)
          ? `${price(r.price)}${finite(r.d1) ? ` ${arrow(r.d1)} ${move(r.d1)}` : " · Move unavailable"}`
          : "Awaiting first quote"
        : `${rate(e.model.in)} in / ${rate(e.model.out)} out per million`;
      text(slot.value, copy);
      slot.link.classList.toggle("tb-stale", r?.state === "late");
      slot.link.title = [r?.source || "Provider unavailable", timeLabel(r?.at || 0), age(r?.at), r?.trouble].filter(Boolean).join(" · ");
    }
  }
  for (const key of ["coins", "live", "models"]) desk.on(key, paint);
  setInterval(() => {
    if (document.hidden) return;
    rotation = Math.floor(Date.now() / (5 * MIN));
    paint();
  }, 15_000);
  paint();
  return paused => node.toggleAttribute("data-paused", paused);
}

function captions(copy, width) {
  const lines = [];
  let line = "";
  for (const word of copy.split(/\s+/)) {
    if (line && line.length + word.length + 1 > width) {
      lines.push(line);
      line = word;
    } else line += `${line ? " " : ""}${word}`;
  }
  if (line) lines.push(line);
  return lines.flatMap((part, i) => i % 2 ? [] : [lines.slice(i, i + 2).join(" ")]);
}

function reader(panel, snapshot, highlight) {
  const who = el("strong", { class: "tb-caption-speaker" });
  const copy = el("span", { class: "tb-caption-text" });
  const transcript = el("details", { class: "tb-transcript" }, el("summary", {}, "Full transcript"));
  const transcriptBody = el("div");
  transcript.append(transcriptBody);
  const back = button("Previous line", () => { stopSpeech(); show(Math.max(0, index - 1)); });
  const next = button("Next line", () => { stopSpeech(); show(Math.min(parts.length - 1, index + 1)); });
  const stop = button("Stop bulletin", () => close());
  panel.replaceChildren(el("p", { class: "tb-caption" }, who, copy),
    el("div", { class: "tb-bulletin-actions" }, back, next, stop), transcript);
  panel.hidden = true;
  let parts = [], index = 0, generation = 0, speaking = false;
  let synthesis, voices = [], utterance, origin;

  function show(i) {
    const part = parts[i];
    if (!part) return;
    index = i;
    text(who, part.who);
    text(copy, part.text);
    highlight(part.ref, part.who);
    back.disabled = i === 0;
    next.disabled = i === parts.length - 1;
  }

  function stopSpeech() {
    generation++;
    if (speaking) synthesis?.cancel();
    speaking = false;
    utterance = null;
    text(stop, "Close bulletin");
  }

  function close() {
    if (panel.hidden) return false;
    stopSpeech();
    panel.hidden = true;
    highlight(null, null);
    origin?.focus();
    return true;
  }

  function speak(i, turn) {
    if (turn !== generation) return;
    show(i);
    const part = parts[i];
    utterance = new SpeechSynthesisUtterance(part.text);
    const voice = voices[part.who === "Calendar" ? 0 : 1];
    utterance.lang = "en-US";
    if (voice) utterance.voice = voice;
    utterance.rate = 1.03;
    utterance.onend = () => {
      if (turn !== generation) return;
      if (i + 1 < parts.length) speak(i + 1, turn);
      else stopSpeech();
    };
    utterance.onerror = () => {
      if (turn === generation) {
        stopSpeech();
        transcript.open = true;
      }
    };
    try { synthesis.speak(utterance); }
    catch { stopSpeech(); transcript.open = true; }
  }

  return {
    close,
    open(fallback) {
      const focused = document.activeElement;
      if (!panel.contains(focused)) origin = focused === document.body ? fallback : focused;
      stopSpeech();
      const edition = bulletin(snapshot());
      const availableWidth = panel.parentElement.clientWidth;
      const width = availableWidth >= 420 ? 46 : availableWidth < 310 ? 31 : 36;
      parts = edition.flatMap(line => captions(line.text, width).map(copy => ({ ...line, text: copy })));
      transcriptBody.replaceChildren(...edition.map(line => el("p", {}, el("strong", {}, line.who), " · ", line.text)));
      panel.hidden = false;
      show(0);
      transcript.open = false;
      synthesis = window.speechSynthesis;
      if (synthesis && typeof window.SpeechSynthesisUtterance === "function") {
        const rank = v => (v.localService ? 0 : 2) + (/^en\b/i.test(v.lang) ? 0 : 1);
        const available = [...synthesis.getVoices()].sort((a, b) => rank(a) - rank(b));
        const identity = v => v?.voiceURI || `${v?.name}/${v?.lang}`;
        const first = available[0];
        const distinct = available.find(v => identity(v) !== identity(first));
        voices = [first, distinct || first];
        speaking = true;
        text(stop, "Stop bulletin");
        speak(0, generation);
      } else transcript.open = true;
      stop.focus({ preventScroll: true });
    }
  };
}

export function mount({
  board = "desk", root = board === "desk" ? "./" : "../",
  snapshot = bulletinSnapshot, highlight = () => {},
  bulletinButton = null, soundButton = null, bulletinPanel = null
} = {}) {
  const mast = $("masthead"), tape = $("tape"), hours = $("hour-strips"), commands = $("commands");
  mast.classList.add("tb-masthead");
  tape.classList.add("tb-tape");
  hours?.classList.add("tb-hours");
  commands.classList.add("tb-command", "tb-control");
  commands.setAttribute("aria-label", "Desk commands");
  localIndex(board);
  if (board === "blockchain") mountOriginalBlockchain();

  let utc = Boolean(readSetting("utc", false));
  let enabled = false, lobby = false, wake = null, wakePending = false;
  let tokenSeen = Boolean(readSetting("token-seen", false));
  let tapePaused = Boolean(readSetting("tape-paused", false));
  const audio = audioBell();
  const panels = { evidence: sheet(), record: sheet(), book: sheet(), methods: sheet(), more: sheet(), token: sheet() };
  const live = el("div", { class: "tb-live", "aria-live": "polite", "aria-atomic": "true" });
  const code = el("div", { class: "tb-code", hidden: true, "aria-hidden": "true" });
  const exit = button("Leave lobby", () => setLobby(false), { class: "tb-lobby-exit", hidden: true });
  document.body.append(live, code, exit);

  const clockText = el("span");
  const quietText = el("span", { class: "tb-quiet-copy" }, "Watch starting");
  const marks = drawing("svg", { class: "tb-watch-marks", "aria-hidden": "true", preserveAspectRatio: "none", hidden: "" });
  const quiet = el("a", { class: "tb-quiet", href: "#watch-book", "aria-haspopup": "dialog" }, quietText, marks);
  let quietRecord = null;
  quiet.addEventListener("click", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    book({ strike: quietRecord });
  });
  const clock = button(clockText, () => {
    utc = !utc;
    writeSetting("utc", utc);
    updateClock();
  }, { class: "tb-clock" });
  mast.replaceChildren(
    el("a", { href: "https://www.industrynext.xyz/", class: "tb-brand", rel: "noopener" }, "Industry Next"),
    el("div", { class: "tb-timepiece" }, clock, quiet));

  const token = button("What's a token?", explainToken, { class: "tb-token tb-control", hidden: tokenSeen });
  const pauseTape = makeTape(tape, root, token);
  pauseTape(tapePaused);
  function explainToken() {
    tokenSeen = true;
    writeSetting("token-seen", true);
    panels.token.show("What's a token?", el("p", {}, TOKEN));
    token.hidden = true;
    const dialog = document.activeElement?.closest("dialog");
    dialog?.addEventListener("close", () => {
      if (document.activeElement === document.body) moreControl.focus();
    }, { once: true });
  }

  const readings = hours ? BOARDS.map(name => {
    const svg = drawing("svg", { viewBox: "0 0 300 20", preserveAspectRatio: "none", "aria-hidden": "true" });
    const attrs = { class: "tb-hour", "data-board": name };
    const control = board === "desk"
      ? el("a", { ...attrs, href: `${root}${name}/` })
      : button("", () => evidence(name), { ...attrs, "aria-haspopup": "dialog" });
    control.append(svg, el("span", { class: "tb-hour-name" }, NAME[name]));
    const finding = el("p", { class: "tb-lobby-finding", "data-board": name, hidden: true });
    return { name, svg, control, finding };
  }) : [];
  hours?.replaceChildren(...readings.map(r => r.finding), ...readings.map(r => r.control));

  if (!bulletinPanel) {
    bulletinPanel = el("section", { class: "tb-bulletin-panel", "aria-label": "Desk bulletin" });
    (bulletinButton || commands).after(bulletinPanel);
  }
  const news = reader(bulletinPanel, snapshot, highlight);
  const openNews = () => {
    news.open(bulletinButton || moreControl);
    bulletinButton?.setAttribute("aria-expanded", "true");
  };
  bulletinButton?.addEventListener("click", openNews);
  if (bulletinButton) new MutationObserver(() => {
    bulletinButton.setAttribute("aria-expanded", String(!bulletinPanel.hidden));
  }).observe(bulletinPanel, { attributes: true, attributeFilter: ["hidden"] });

  const soundCopy = () => enabled ? "Sound on" : "Sound off";
  function soundLabel(label = soundCopy()) {
    if (!soundButton) return;
    text(soundButton, label);
    soundButton.setAttribute("aria-pressed", String(enabled));
  }
  async function toggleSound() {
    if (enabled) {
      enabled = false;
      soundLabel();
      return;
    }
    if (soundButton) soundButton.disabled = true;
    enabled = Boolean(await audio.resume());
    if (soundButton) soundButton.disabled = false;
    soundLabel(enabled ? soundCopy() : "Sound unavailable");
  }
  soundButton?.addEventListener("click", toggleSound);
  soundLabel();

  function hear(name) {
    const control = button("Hear this bell", async () => {
      if (await audio.resume()) audio.strike(name, STRIKE_GAIN);
      else text(control, "Sound unavailable");
    });
    control.setAttribute("aria-label", `Hear this bell, ${NAME[name]}`);
    return control;
  }

  function record(strike) {
    const rule = WATCHES[strike.kind];
    panels.record.show(`${NAME[strike.board] || "Bell"} strike`,
      el("p", {}, strike.text || "Finding unavailable."),
      evidenceFacts(strike),
      el("p", { class: "tb-meta" }, rule?.rule || "Watch rule unavailable."),
      hear(strike.board));
  }

  function records(strikes, empty = "No strikes recorded in this period.", selected = null) {
    if (!strikes.length) return el("p", { class: "tb-meta" }, empty);
    return el("ol", { class: "tb-strikes" }, strikes.map(s => {
      const match = selected && s.board === selected.board && s.t === selected.t &&
        s.kind === selected.kind && s.subject === selected.subject;
      return el("li", {}, button([
        s.text || "Finding unavailable.",
        el("small", {}, `${timeLabel(s.t, { date: true })} · ${recorder(s)}`)
      ], () => record(s), match ? { "data-tb-book-focus": "" } : {}));
    }));
  }

  function evidence(name, { preview = false } = {}) {
    if (!BOARDS.includes(name)) return;
    if (preview && enabled) void audio.resume().then(ctx => {
      if (ctx && enabled) audio.strike(name, STRIKE_GAIN * 0.45);
    });
    const bell = watch.bell(name);
    const states = { quiet: "Within limits", rung: "Rang in the last hour", over: "Condition continues", partial: "Watch incomplete" };
    panels.evidence.show(`${NAME[name]} evidence`,
      el("p", {}, el("strong", {}, states[bell.state] || "State unavailable"), " · ", bell.text || "Reading unavailable."),
      ...(bell.missing?.length ? [el("p", { class: "tb-meta" }, `Waiting for ${bell.missing.join(", ")}.`)] : []),
      closest(bell),
      el("h3", {}, "Recent strikes"),
      records(watch.book(name).filter(real).slice(0, 4)),
      el("div", { class: "tb-actions" }, hear(name), el("a", { href: `${root}${name}/`, "data-board": name }, `Open ${NAME[name]} →`)));
  }

  function book({ strike } = {}) {
    const now = Date.now(), day = pacificDate.format(now);
    const chapters = BOARDS.map(name => {
      const bell = watch.bell(name);
      const all = watch.book(name).filter(real);
      const recent = all.filter(s => now - s.t < HOUR);
      const earlier = all.filter(s => now - s.t >= HOUR && pacificDate.format(s.t) === day);
      const older = all.filter(s => now - s.t >= HOUR && pacificDate.format(s.t) !== day);
      return el("section", { "data-board": name }, el("h3", {}, NAME[name]), closest(bell),
        el("p", { class: "tb-meta" }, "In the last hour"), records(recent, undefined, strike),
        ...(earlier.length ? [el("p", { class: "tb-meta" }, "Earlier today"), records(earlier, undefined, strike)] : []),
        ...(older.length ? [el("p", { class: "tb-meta" }, "Previous days"), records(older, undefined, strike)] : []));
    });
    const rules = el("dl", { class: "tb-facts" }, Object.values(WATCHES).flatMap(w =>
      [el("dt", { "data-board": w.board }, w.title), el("dd", {}, w.rule)]));
    panels.book.show("The watch book",
      el("p", {}, "One continuing event earns one strike."),
      el("p", { class: "tb-meta" }, "The hour strips show what this browser watched. A check that runs around the clock keeps its own record. A gap marks time without evidence."),
      ...chapters, el("h3", {}, "The tests"), rules, button("How the bells work", methods));
    if (strike) document.querySelector("dialog[open] [data-tb-book-focus]")?.focus();
  }

  function methods() {
    const score = el("table", { class: "tb-table tb-score" },
      el("thead", {}, el("tr", {}, ["Ratio", "Extra Hz", "Loudness", "Length share"].map(label => el("th", { scope: "col" }, label)))),
      el("tbody", {}, SCORE.map(row => el("tr", {}, row.map(value => el("td", {}, value))))));
    panels.methods.show("How the bells work",
      el("p", {}, "One bell is for blockchains. One is for intelligence. Each rings when one of these things happens, and at no other time."),
      ...BOARDS.map(name => el("section", { "data-board": name, class: "tb-rules" }, el("h3", {}, NAME[name]),
        el("ul", {}, ...Object.values(WATCHES).filter(w => w.board === name).map(w => el("li", {}, w.rule))), hear(name))),
      el("p", {}, "Something that keeps going on rings once. This page catches what happens while it's open, and a check that runs around the clock covers the rest of the day."),
      el("p", {}, "Under each bell, a straight line is time it could see. A gap is time it couldn't."),
      el("details", {}, el("summary", {}, "Where the sound comes from"),
        el("p", {}, "It's the bell Jean-Claude Risset made out of plain tones at Bell Labs in 1969, for ",
          external("https://archive.org/details/an-introductory-catalogue-of-computer-synthesized-sounds", "his catalogue of computer sounds"),
          ". The numbers are the ones reprinted in Dodge and Jerse's Computer Music."),
        el("p", {}, `Eleven sine waves start together. Each fades to 1/1,024 of its starting loudness over its share of four seconds. For each one, take ${REFERENCE.blockchain}\u00a0Hz for Blockchain or ${REFERENCE.intelligence}\u00a0Hz for Intelligence, multiply by the ratio and add the extra hertz.`),
        score));
  }

  const routes = {
    XTZ: `${root}blockchain/?coin=XTZ`, SEND: `${root}blockchain/#send`, PEG: `${root}blockchain/#pegs`,
    SHELF: `${root}intelligence/#shelf`, LIGHTS: `${root}intelligence/#lights`,
    WIRE: `${root}${board === "intelligence" ? "intelligence" : "blockchain"}/#wire`
  };

  function more() {
    const tapeControl = button(tapePaused ? "Move tape" : "Pause tape", () => {
      tapePaused = !tapePaused;
      pauseTape(tapePaused);
      writeSetting("tape-paused", tapePaused);
      text(tapeControl, tapePaused ? "Move tape" : "Pause tape");
    });
    const sound = button(soundCopy(), async () => {
      sound.disabled = true;
      await toggleSound();
      sound.disabled = false;
      text(sound, enabled ? soundCopy() : soundButton?.textContent || soundCopy());
      sound.setAttribute("aria-pressed", String(enabled));
    }, { "aria-pressed": String(enabled) });
    const actions = el("div", { class: "tb-actions" },
      button("Read me the news · 45 sec", () => { panels.more.close(); openNews(); }),
      sound, button("How the bells work", methods), button("What's a token?", explainToken),
      tapeControl, button("Lobby mode", () => { panels.more.close(); setLobby(true); }));
    const shortcuts = el("dl", { class: "tb-facts" },
      Object.entries({
        XTZ: "Tezos", SEND: "Sending costs", PEG: "Dollar coins", SHELF: "Cost and scores",
        LIGHTS: "Service lights", WIRE: "The wire", BELL: "The watch book", LOBBY: "Lobby mode"
      }).flatMap(([key, label]) => [el("dt", {}, el("kbd", {}, key)), el("dd", {}, label)]));
    panels.more.show("Desk commands", actions, el("p", {}, "Type a short code and press Enter. Press Escape to return."), shortcuts);
  }

  const moreControl = button("More", more, { class: "tb-command-more", "aria-haspopup": "dialog" });
  commands.replaceChildren(
    ...[["desk", "Desk", root], ...BOARDS.map(name => [name, NAME[name], `${root}${name}/`])]
      .map(([name, label, href]) => el("a", { href, "data-board": name, "aria-current": name === board ? "page" : null }, label)),
    button("Watch", () => book(), { "aria-label": "Watch book", "aria-haspopup": "dialog" }), moreControl);

  async function keepAwake() {
    if (!lobby || document.hidden || wake || wakePending || !navigator.wakeLock) return;
    wakePending = true;
    try {
      const lock = await navigator.wakeLock.request("screen");
      if (!lobby || document.hidden) await lock.release();
      else {
        wake = lock;
        lock.addEventListener("release", () => { if (wake === lock) wake = null; }, { once: true });
      }
    } catch {} finally { wakePending = false; }
  }

  function setLobby(active) {
    if (active === lobby) return;
    lobby = active;
    if (active) news.close();
    document.body.classList.toggle("tb-lobby", active);
    for (const r of readings) r.finding.hidden = !active;
    exit.hidden = !active;
    if (active) {
      exit.focus({ preventScroll: true });
      void keepAwake();
    } else {
      const lock = wake;
      wake = null;
      if (lock) void lock.release().catch(() => {});
      moreControl.focus({ preventScroll: true });
    }
    updateClock();
  }
  document.addEventListener("pointerdown", e => {
    if (lobby && e.pointerType === "touch" && e.target !== exit) setLobby(false);
  }, true);

  let typed = "", clearCode;
  function showCode(value) {
    clearTimeout(clearCode);
    typed = value;
    text(code, value);
    code.hidden = !value;
    if (value) clearCode = setTimeout(() => showCode(""), 2500);
  }
  const codes = [...Object.keys(routes), "BELL", "LOBBY"];
  const current = new URL(location.href);
  if (current.searchParams.has("tb-command")) {
    current.searchParams.delete("tb-command");
    history.replaceState({ ...history.state, twoBellsCommand: true }, "", current);
  }
  const field = "input, select, textarea, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']";
  document.addEventListener("focusin", e => {
    if (typed && e.target.closest?.(field)) showCode("");
  });
  document.addEventListener("keydown", e => {
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey ||
        e.target.closest?.(field) || document.querySelector("dialog[open]")) return;
    if (e.key === "Escape") {
      if (typed) showCode("");
      else if (lobby) setLobby(false);
      else if (!news.close() && history.state?.twoBellsCommand) history.back();
      return;
    }
    if (e.key === "Enter" && typed && codes.includes(typed)) {
      e.preventDefault();
      const command = typed;
      showCode("");
      if (command === "BELL") book();
      else if (command === "LOBBY") setLobby(!lobby);
      else {
        const destination = new URL(routes[command], location.href);
        destination.searchParams.set("tb-command", "1");
        location.assign(destination);
      }
      return;
    }
    if (e.key === "Backspace" && typed) { showCode(typed.slice(0, -1)); return; }
    if (/^[a-z]$/i.test(e.key)) {
      const letter = e.key.toUpperCase();
      const joined = typed + letter;
      showCode(codes.some(x => x.startsWith(joined)) ? joined : codes.some(x => x.startsWith(letter)) ? letter : "");
    }
  });

  let markedHours;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function updateClock() {
    const now = Date.now();
    text(clockText, timeLabel(now, { utc, seconds: !reduced.matches, date: utc }));
    clock.title = utc ? "Show El Segundo time" : "Show UTC and date";
    clock.setAttribute("aria-label", `${clockText.textContent} · ${clock.title}`);
    const { hour } = pacificParts(now);
    document.body.classList.toggle("tb-dim", lobby && (hour >= 21 || hour < 7));
  }

  function updateQuiet(now, observations) {
    const recent = observations.filter(({ bell, hour }) => {
      const last = hour.watched.at(-1);
      return last && now - last[1] < 100_000 && bell.state !== "partial" && !bell.missing?.length;
    });
    const since = recent.length === BOARDS.length ? Math.max(...recent.map(({ bell }) => bell.since)) : null;
    const latest = observations.flatMap(({ name }) => watch.book(name))
      .filter(s => real(s) && s.t <= now).sort(byNewest)[0];
    const continuous = since == null ? 0 : Math.max(0, Math.floor((now - Math.max(since, latest?.t || 0)) / HOUR));
    quietRecord = null;
    let copy = "Watch starting";
    if (continuous) copy = `Quiet for ${number(continuous)} ${continuous === 1 ? "hour" : "hours"}`;
    else if (latest && (since == null || latest.t >= since)) {
      quietRecord = latest;
      const subject = measured(latest.subject) ? latest.subject : NAME[latest.board] || "Bell";
      copy = `Rang ${timeLabel(latest.t).replace(/ PT$/, "")} · ${subject}`;
    } else if (since != null) copy = `Watching since ${timeLabel(since).replace(/ PT$/, "")}`;
    else if (observations.some(({ bell }) => bell.missing?.length && bell.text !== "Taking a first look.")) copy = "Watch incomplete";

    text(quietText, copy);
    quiet.title = copy;
    quiet.toggleAttribute("data-hours", continuous > 0);
    if (markedHours === continuous) return;
    markedHours = continuous;
    marks.toggleAttribute("hidden", !continuous);
    if (!continuous) return;

    const width = continuous * 6;
    const patternId = `tb-hour-marks-${++nextId}`;
    const pattern = drawing("pattern", { id: patternId, patternUnits: "userSpaceOnUse", width: 6, height: 11 });
    pattern.append(drawing("path", { d: "M1 9L2 2 M3.5 9L4.5 2", stroke: "currentColor", "stroke-width": 1 }));
    const defs = drawing("defs", {});
    defs.append(pattern);
    marks.setAttribute("viewBox", `0 0 ${width} 11`);
    marks.style.setProperty("--tb-mark-width", `${width}px`);
    marks.replaceChildren(defs, drawing("rect", { width, height: 11, fill: `url(#${patternId})` }));
  }

  function updateWatch() {
    const now = Date.now();
    const observations = BOARDS.map(name => ({ name, hour: watch.hour(name), bell: watch.bell(name) }));
    for (const r of readings) {
      const { hour, bell } = observations.find(o => o.name === r.name);
      drawHour(r.svg, hour, r.name);
      const count = hour.strikes.filter(real).length;
      const summary = count ? `${number(count)} ${count === 1 ? "strike" : "strikes"} in the last hour` : "No strikes recorded in the last hour";
      r.control.setAttribute("aria-label", `${NAME[r.name]}${board === "desk" ? "" : " evidence"} · ${summary}`);
      text(r.finding, `${NAME[r.name]} · ${bell.text || "State unavailable."}`);
    }
    updateQuiet(now, observations);
    if (bulletinButton) text(bulletinButton, observations.some(({ bell }) => bell.state === "rung")
      ? "Read the new bulletin" : "Read me the news · 45 sec");
  }

  let strikesTimer;
  const pending = new Map();
  watch.onStrike(strike => {
    if (!real(strike) || !BOARDS.includes(strike.board)) return;
    if (!pending.has(strike.board)) pending.set(strike.board, []);
    pending.get(strike.board).push(strike);
    clearTimeout(strikesTimer);
    strikesTimer = setTimeout(() => {
      live.textContent = [...pending].map(([name, strikes]) =>
        `${NAME[name]} bell. ${strikes.map(s => s.text || "Finding unavailable.").join(" ")}`).join(" ");
      if (enabled) for (const name of pending.keys()) audio.strike(name, STRIKE_GAIN);
      pending.clear();
      updateWatch();
    }, 300);
  });
  watch.on(updateWatch);
  desk.on("history", updateWatch);
  function visible() {
    if (document.hidden) return;
    if (enabled) audio.returnToPage();
    updateClock();
    updateWatch();
    void keepAwake();
  }
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("pageshow", visible);
  setInterval(() => {
    if (document.hidden) return;
    updateClock();
    for (const node of document.querySelectorAll("[data-tb-age]")) text(node, age(Number(node.dataset.tbAge)));
  }, 1000);
  setInterval(() => { if (!document.hidden) updateWatch(); }, 5000);
  watch.start();
  desk.start(["fees", "wire"]);
  updateWatch();
  updateClock();
  return { evidence, book, methods, bulletin: openNews, setLobby };
}
