import { desk } from "./data.js";
import { watch } from "./watch.js";
import {
  CLOCKS, FOUR, MIN, HOUR, DAY, cents, exactly, dailyMoves, list, move, number, offBy,
  pegs, plural, price, sendCosts, unusual, waitSentence
} from "./sums.js";
import * as furniture from "./furniture.js";
import {
  $, finite, array, validTime, absent, text, button, enqueue, bind, sources,
  replaceList, sheet, updateSubject, startBoard, mountWire, directory, surface,
  palette, line, plotLabel, scrub
} from "./board.js";

const { el, sourceLine, missing, reading, coinQuote, timeLabel, tooltip, readSetting, writeSetting } = furniture;
const openedAt = Date.now();
const permanent = new Set(FOUR.map(coin => coin.id));
const late = reading => reading?.state === "late";
const positive = value => finite(value) && value > 0;
const amount = value => positive(value) ? price(value) : absent;
const pegPrice = value => positive(value) ? `$${number(value, 4)}` : absent;
const dayLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const yearLabel = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const clockTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
const compact = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumSignificantDigits: 3
});
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 2
});
const vitalRate = { format: value => value >= 100 ? Math.round(value).toLocaleString("en-US")
  : value >= 10 ? value.toFixed(1) : value.toPrecision(2) };
const marks = value => finite(value) ? move(value) : "—";
const magnitude = point => Math.abs(point.pct);
const dialogButton = { class: "board-list-button", "aria-haspopup": "dialog" };

function setFigure(node, label, unavailable = null) {
  text(node, label);
  if (unavailable) {
    node.setAttribute("aria-label", unavailable);
    node.title = unavailable;
  } else {
    node.removeAttribute("aria-label");
    node.removeAttribute("title");
  }
}

function seriesPlot(ctx, w, h, points, selected, options) {
  const c = palette();
  const a = 58, b = w - 5, top = 9, bottom = h - 21;
  line(ctx, c.muted, a, top, a, bottom);
  line(ctx, c.muted, a, bottom, b, bottom);
  const values = points.map(point => point.value).filter(finite);
  if (!values.length) return [a, b];
  let low = Math.min(...values), high = Math.max(...values);
  if (low === high) {
    const pad = Math.max(Math.abs(low) * 0.001, options.pad || Number.EPSILON);
    low -= pad;
    high += pad;
  }
  const x = i => a + (b - a) * (points.length > 1 ? i / (points.length - 1) : 0.5);
  const y = value => bottom - (bottom - top) * (value - low) / (high - low);
  for (const [value, yy] of [[high, top], [low, bottom]]) {
    line(ctx, c.rule, a, yy, b, yy);
    plotLabel(ctx, options.format(value), 0, yy + 4, 0, a - 4, c.muted);
  }

  let previous = null;
  for (const [i, point] of points.entries()) {
    if (!finite(point.value)) { previous = null; continue; }
    const xx = x(i), yy = y(point.value);
    if (previous && (!options.connect || options.connect(previous.point, point))) {
      line(ctx, c.accent, previous.x, previous.y, xx, yy);
    } else {
      ctx.fillStyle = c.accent;
      ctx.fillRect(xx - 1, yy - 1, 3, 3);
    }
    previous = { x: xx, y: yy, point };
  }

  const label = points[0].close ? yearLabel : dayLabel;
  const first = label.format(points[0].at), last = label.format(points.at(-1).at);
  plotLabel(ctx, first, a, h - 4, a, b, c.muted);
  plotLabel(ctx, last, b - ctx.measureText(last).width, h - 4, a + ctx.measureText(first).width + 8, b, c.muted);
  if (selected >= 0) {
    const point = points[selected], xx = x(selected);
    line(ctx, c.ink, xx, top, xx, bottom);
    if (finite(point.value)) {
      ctx.fillStyle = c.ink;
      ctx.fillRect(xx - 2, y(point.value) - 2, 5, 5);
    }
  }
  return [a, b];
}

function distribution(ctx, w, h, points, selected) {
  const c = palette();
  const left = 1, right = w - 1, bottom = h - 2;
  line(ctx, c.muted, left, bottom, right, bottom);
  if (!points.length) return [left, right];
  const max = Math.max(0.01, ...points.map(magnitude));
  const x = i => left + (right - left) * i / Math.max(1, points.length - 1);
  ctx.strokeStyle = c.muted;
  ctx.globalAlpha = 0.62;
  ctx.beginPath();
  for (const [i, point] of points.entries()) {
    if (point.marker && point.marker !== "threshold") continue;
    ctx.moveTo(x(i), bottom);
    ctx.lineTo(x(i), bottom - Math.max(1, (bottom - 30) * magnitude(point) / max));
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  const today = points.findIndex(point => point.marker === "today");
  const bell = points.findIndex(point => point.marker === "threshold");
  for (const [i, yy, color] of [[bell, 14, c.muted], [today, 28, c.accent]]) {
    if (i < 0) continue;
    const label = points[i].label;
    const xx = x(i);
    const labelX = Math.max(0, Math.min(w - ctx.measureText(label).width, xx + 3));
    ctx.lineWidth = i === today ? 2 : 1;
    line(ctx, color, xx, yy + 2, xx, bottom);
    plotLabel(ctx, label, labelX, yy - 1, 0, w, color);
  }
  ctx.lineWidth = 1;
  if (selected >= 0 && selected !== today && selected !== bell) {
    const xx = x(selected);
    line(ctx, c.ink, xx, 30, xx, bottom);
  }
  return [left, right];
}

function mountQuotes() {
  const picker = $("coin-picker");
  let requested = new URL(location.href).searchParams.get("coin") || "BTC";
  let listed = [], selected, selectorKey, weekKey, distributionKey;
  let lastCloses, lastSymbol, lastDay, daily = [];
  const week = scrub($("week-chart"), $("week-readout"),
    (ctx, w, h, points, i) => seriesPlot(ctx, w, h, points, i, { format: value => compact.format(value) }),
    point => point.close ? `${point.day} UTC · ${amount(point.value)}` : `${timeLabel(point.at, { date: true })} · ${amount(point.value)}`);
  const hill = scrub($("year-chart"), $("year-readout"), distribution, point => {
    if (point.marker === "today") return `Now · ${move(point.pct)} over 24 hours`;
    if (point.marker === "threshold") return `${point.label} · ${move(Math.abs(point.pct)).replace(/^\+/, "")} either way`;
    return `${point.day} UTC · ${move(point.pct)} · ${price(point.prev)} to ${price(point.close)}`;
  });

  function choose(id, jump = false) {
    const coin = listed.find(item => item.id === id);
    if (!coin) return;
    requested = id;
    const unique = listed.filter(item => item.sym.toUpperCase() === coin.sym.toUpperCase()).length === 1;
    updateSubject("coin", unique ? coin.sym : id);
    if (jump) {
      $("quote").scrollIntoView({ block: "start" });
      $("coin-name").focus({ preventScroll: true });
    }
    paint();
  }

  const returnColumn = (label, key, className) => ({
    label, className, desc: true, value: coin => finite(coin[key]) ? coin[key] : null,
    render: coin => el("span", { title: finite(coin[key]) ? null : `${label} move unavailable` },
      marks(coin[key]))
  });
  const setMarket = directory($("market-table"), $("coin-search"), [
    { label: "Coin", value: coin => coin.name, render: coin => button([
      el("span", { class: "board-coin-name" }, coin.name),
      el("span", { class: "board-coin-symbol" }, coin.sym)
    ], () => choose(coin.id, true), {
      "aria-label": `Read ${coin.name}, ${coin.sym}`, "aria-pressed": String(Boolean(coin.selected)), title: coin.name
    }) },
    { label: "Price", desc: true, value: coin => positive(coin.price) ? coin.price : null,
      render: coin => el("span", { title: positive(coin.price) ? null : "Price unavailable" },
        positive(coin.price) ? price(coin.price) : "—") },
    returnColumn("Hour", "h1", "board-market-hour"),
    returnColumn("Day", "d1"),
    returnColumn("Week", "d7")
  ], {
    className: "board-market-table",
    label: "Market prices and returns",
    empty: "Other market readings unavailable.",
    fixed: FOUR,
    rank: coin => coin.cap,
    descending: true,
    mobileLimit: 12,
    match: coin => `${coin.name} ${coin.sym}`,
    select: coin => choose(coin.id, true)
  });

  function paint() {
    const market = reading("coins");
    const records = new Map(array(market?.value).filter(coin =>
      typeof coin?.id === "string" && typeof coin.sym === "string" && typeof coin.name === "string"
    ).map(coin => [coin.id, coin]));
    const fixed = FOUR.map(coin => {
      const q = coinQuote(coin.id);
      return { ...records.get(coin.id), ...coin, price: q?.value, d1: q?.d1, quote: q };
    });
    const other = [...records.values()].filter(coin => !permanent.has(coin.id));
    listed = [...fixed, ...other];
    const found = listed.find(coin => coin.id === requested)
      || listed.find(coin => coin.sym.toUpperCase() === requested.toUpperCase());
    const coin = found || fixed[0];
    const quote = coin.quote || { ...market, value: coin.price };
    const changed = selected !== coin.id;
    selected = coin.id;

    const options = JSON.stringify(listed.map(item => [item.id, item.sym, item.name]));
    if (selectorKey !== options && document.activeElement !== picker) {
      selectorKey = options;
      picker.replaceChildren(...listed.map(item => el("option", { value: item.id }, `${item.sym} · ${item.name}`)));
    }
    if ([...picker.options].some(option => option.value === coin.id)) picker.value = coin.id;
    text($("coin-name"), coin.name);
    text($("coin-price"), positive(coin.price) ? price(coin.price) : "Price unavailable");
    text($("coin-today"), finite(coin.d1) ? `${move(coin.d1)} in 24 hours` : "Move unavailable");
    $("coin-price").classList.toggle("board-unavailable", !positive(coin.price));
    $("coin-price").classList.toggle("is-late", late(quote));
    $("coin-today").classList.toggle("is-late", late(quote));
    text($("week-title"), `${coin.name} price history`);

    for (const dd of $("coin-periods").querySelectorAll("[data-period]")) {
      const value = coin[dd.dataset.period];
      setFigure(dd, marks(value), finite(value) ? null : "Return unavailable");
      dd.classList.toggle("is-late", late(dd.dataset.period === "d1" ? quote : market));
    }
    const hour = validTime(market?.at) ? Math.floor(market.at / HOUR) * HOUR : null;
    const prices = array(coin.week).slice(-169);
    const year = reading("year"), closes = year?.value?.[coin.sym];
    const nextWeek = JSON.stringify([coin.id, hour, prices, market?.trouble, closes?.length, closes?.at?.(-1)]);
    if (nextWeek !== weekKey) {
      weekKey = nextWeek;
      const hours = hour && prices.some(positive) ? prices.map((value, i) => ({
        at: hour - (prices.length - 1 - i) * HOUR, value: positive(value) ? value : null
      })).filter(point => validTime(point.at)) : [];
      const days = hours.length ? [] : array(closes).slice(-365).map(([day, value]) => ({
        at: Date.parse(day), day, close: true, value: positive(value) ? value : null
      })).filter(point => validTime(point.at));
      week(hours.length ? hours : days, hours.length ? "A week of hourly prices. Use the chart to read one."
        : days.length ? "A year of daily closes. Use the chart to read one."
        : `Price history unavailable. ${market?.trouble || ""}`.trim(), -1, !changed);
    }

    const day = Math.floor(Date.now() / DAY);
    if (lastCloses !== closes || lastSymbol !== coin.sym || lastDay !== day) {
      lastCloses = closes;
      lastSymbol = coin.sym;
      lastDay = day;
      const dated = array(closes).filter(row =>
        Array.isArray(row) && typeof row[0] === "string" && finite(Date.parse(row[0])));
      daily = dailyMoves(dated).filter(point => finite(point.pct));
    }
    const comparison = finite(coin.d1) ? unusual(coin.d1, daily) : null;
    const verdict = comparison ? comparison.sentence
      : daily.length ? "The 24-hour move is unavailable for comparison." : "Daily comparison unavailable.";
    text($("coin-verdict"), found ? verdict : `${requested.slice(0, 40)} unavailable. ${verdict}`);
    $("coin-verdict").classList.toggle("is-late", late(year) || late(quote));

    const nextDistribution = JSON.stringify([coin.id, daily, coin.d1, year?.trouble]);
    if (nextDistribution !== distributionKey) {
      distributionKey = nextDistribution;
      const points = [...daily].sort((a, b) => magnitude(a) - magnitude(b));
      if (points.length) {
        const threshold = unusual(0, daily);
        const i = Math.ceil(0.95 * points.length) - 1;
        points[i] = { ...points[i], marker: "threshold",
          label: permanent.has(coin.id) && threshold.full ? "Bell" : "95th percentile" };
        if (comparison) {
          points.splice(points.findIndex(point => magnitude(point) > Math.abs(coin.d1)) < 0
            ? points.length : points.findIndex(point => magnitude(point) > Math.abs(coin.d1)),
          0, { marker: "today", label: "Now", pct: coin.d1 });
        }
      }
      hill(points, points.length
        ? `${number(daily.length)} completed days, smallest move first.`
        : `Daily closes unavailable. ${year?.trouble || ""}`.trim(), -1, !changed);
    }

    sources($("quote-source"), [quote, `${coin.name} price and 24-hour move`],
      [year && { ...year, value: closes ?? null }, "Daily closes"]);
    sources($("week-source"), [market, "Hourly prices and returns"], [quote, "24-hour move"]);
    setMarket(listed.map(({ id, name, sym, cap, price, h1, d1, d7 }) =>
      ({ id, name, sym, cap, price, h1, d1, d7, selected: id === selected })));
    sources($("market-source"), [market, "Market list and other quotes"],
      ...fixed.map(item => [item.quote, `${item.name} price and 24-hour move`]));
  }

  picker.addEventListener("change", () => choose(picker.value));
  picker.addEventListener("blur", () => enqueue(paint));
  bind(["coins", "live", "year"], paint, true);
}

function mountFees(detail) {
  let fees, quotes;
  for (const coin of FOUR) {
    const one = el("td", {}, "—"), hundred = el("td", {}, "—");
    const trigger = button(coin.name, () => {
      const quote = quotes?.[coin.id];
      const row = sendCosts(fees?.value, { [coin.id]: positive(quote?.value) ? quote.value : null })
        .find(item => item.id === coin.id);
      detail.show(`${coin.name} payment`,
        el("p", {}, row.why),
        el("p", {}, finite(row.native) ? `${Number(row.native.toPrecision(8))} ${row.unit} in network fees.` : "Network fee unavailable."),
        el("p", {}, finite(row.usd) ? `${cents(row.usd)} at ${price(quote.value)} per ${coin.sym}.` : "Dollar estimate unavailable."),
        sourceLine(fees, "Network fee"), sourceLine(quote, "Coin price"));
    }, dialogButton);
    $("send-rows").append(el("tr", {}, el("th", { scope: "row" }, trigger), one, hundred));
    coinCells.set(coin.id, [one, hundred]);
  }

  function paint() {
    fees = reading("fees");
    quotes = Object.fromEntries(FOUR.map(coin => [coin.id, coinQuote(coin.id)]));
    const inputs = Object.fromEntries(FOUR.map(coin => {
      const quote = quotes[coin.id];
      return [coin.id, positive(quote?.value) ? quote.value : null];
    }));
    for (const row of sendCosts(fees?.value, inputs)) {
      const [one, hundred] = coinCells.get(row.id);
      const valid = finite(row.usd) && row.usd >= 0;
      const total = valid ? row.usd * 100 : null;
      const problem = fees?.trouble || quotes[row.id]?.trouble || "Payment estimate unavailable";
      setFigure(one, valid ? exactly(row.usd) : "—", valid ? null : problem);
      setFigure(hundred, finite(total) ? total >= 1 ? dollars.format(total) : exactly(total) : "—",
        finite(total) ? null : problem);
      const stale = late(fees) || late(quotes[row.id]);
      one.classList.toggle("is-late", stale);
      hundred.classList.toggle("is-late", stale);
    }
    sources($("send-source"), [fees, "Payment fee estimates"],
      ...FOUR.map(coin => [quotes[coin.id], `${coin.name} price`]));
  }

  bind(["fees", "coins", "live"], paint, true);
}

const coinCells = new Map();

function chainVital(id, v) {
  const change = value => finite(value) ? move(value) : "unavailable";
  if (id === "bitcoin") {
    const hash = finite(v?.hash) ? `${number(v.hash, 1)} EH/s` : "unavailable";
    const next = validTime(v?.nextAt) ? `, estimated for ${timeLabel(v.nextAt, { date: true })}` : "";
    return `Bitcoin · Hash rate ${hash}. Week ${change(v?.hashChange)}. Next difficulty change ${change(v?.nextChange)}${next}.`;
  }
  if (id === "ethereum") {
    const gas = finite(v?.gwei) ? `${number(v.gwei, 4)} gwei` : "unavailable";
    const fill = finite(v?.full) ? `${number(v.full, 1)}% full` : "unavailable";
    return `Ethereum · Gas ${gas}. Block fullness ${fill}.`;
  }
  return `Tezos · Cycle ${finite(v?.cycle) ? number(v.cycle) : "unavailable"}.`;
}

function mountVitals() {
  const fields = [
    ["perSecond", "Transactions a second", "Payments and calls to apps, each second.", vitalRate],
    ["apps", "Held in apps", "Dollars held in apps on the chain.", compact],
    ["dollars", "Dollar coins", "Dollars in pegged coins on the chain.", compact],
    ["swaps", "Swaps a day", "Dollars traded through swaps in 24 hours.", compact],
    ["appFees", "App fees a day", "Dollars paid in app fees in 24 hours.", compact]
  ];
  const rows = fields.map(([key, label, explanation, format]) => {
    const cells = FOUR.map(() => el("td", {}, "—"));
    $("vital-rows").append(el("tr", {}, el("th", { scope: "row" }, tooltip(label, explanation)), cells));
    return { key, label, format, cells };
  });
  const notes = FOUR.filter(coin => coin.id !== "solana").map(coin => {
    const node = el("li", {}, chainVital(coin.id));
    $("vital-notes").append(node);
    return { coin, node };
  });

  bind(["vitals"], () => {
    const r = reading("vitals");
    for (const { key, label, format, cells } of rows) {
      cells.forEach((cell, i) => {
        const coin = FOUR[i], value = r?.value?.[coin.id]?.[key];
        setFigure(cell, finite(value) ? format.format(value) : "—", finite(value)
          ? null : `${coin.name} ${label.toLowerCase()} unavailable. ${r?.trouble || ""}`.trim());
      });
    }
    for (const { coin, node } of notes) text(node, chainVital(coin.id, r?.value?.[coin.id]));
    $("vitals").classList.toggle("is-late", late(r));
    sources($("vital-source"), [r, "Chain measurements"]);
  }, true);
  desk.start(["vitals"]);
}

const intervalKey = "bitcoin-intervals";
const retainedTime = 4 * HOUR;
const retainedIntervals = 4;
const providers = { bitcoin: "mempool.space", ethereum: "PublicNode", solana: "PublicNode", tezos: "TzKT" };

function lowerBound(stamps, at) {
  let left = 0, right = stamps.length;
  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (stamps[middle] < at) left = middle + 1;
    else right = middle;
  }
  return left;
}

function elapsed(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return plural(seconds, "second");
  if (seconds < 3600) return plural(Math.floor(seconds / 60), "minute");
  return plural(Math.floor(seconds / 3600), "hour");
}

function replayLane(lane, from, to, allowance) {
  const stamps = lane.stamps.slice(lowerBound(lane.stamps, from), lowerBound(lane.stamps, to));
  const coverage = lane.coverage.map(([a, b]) => [Math.max(a, from), Math.min(b + allowance, to)])
    .filter(([a, b]) => b > a);
  return { stamps, coverage };
}

function mountClocks(detail) {
  const wrapper = $("block-clocks"), canvas = $("block-chart");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const saved = $("clock-saved");
  const streams = Object.fromEntries(FOUR.map(coin => [coin.id, { stamps: [], coverage: [], stamp: 0, duplicates: 0 }]));
  const savedIntervals = array(readSetting(intervalKey, [])).filter(record =>
    validTime(record?.from) && validTime(record.to) && record.from < record.to &&
    finite(record.height) && FOUR.every(coin => Array.isArray(record.lanes?.[coin.id]?.stamps) &&
      Array.isArray(record.lanes[coin.id].coverage))).slice(0, retainedIntervals);
  let head, mode = "minute", previousHeight = null, savedKey, view;
  let visible = typeof IntersectionObserver !== "function";
  let frame = 0, timer = 0, lastFrame = -Infinity, lastSecond = -1, dirty = true;
  const controls = ["minute", "since", "previous"].map(id => $(`clock-${id}`));
  const slots = FOUR.map(coin => {
    const label = button(`${coin.name} · Height unavailable`, () => showBlock(coin), {
      class: "board-clock-label", "aria-haspopup": "dialog"
    });
    $("block-rows").append(el("li", {}, label));
    return label;
  });

  function showBlock(coin) {
    const r = reading("blocks"), b = r?.value?.[coin.id];
    const gaps = array(b?.gaps).filter(gap => finite(gap) && gap >= 0).slice(0, 14);
    const provider = b?.from || providers[coin.id];
    detail.show(`${coin.name} blocks`,
      el("p", {}, finite(b?.height) && validTime(b?.at)
        ? `Block ${number(b.height)} · ${timeLabel(b.at, { date: true, seconds: true })}`
        : `Block reading unavailable from ${provider}. ${r?.trouble || ""}`.trim()),
      ...(coin.id === "bitcoin" && validTime(b?.at) ? [
        el("p", {}, waitSentence(Math.max(0, Date.now() - b.at) / 1000)),
        el("p", { class: "tb-meta" }, "The odds assume an average of one block per 600 seconds.")
      ] : []),
      el("p", {}, finite(b?.median) ? `Typical recorded gap ${number(b.median, b.median < 10 ? 1 : 0)} seconds.`
        : "Typical gap unavailable."),
      ...(gaps.length ? [el("p", { class: "board-ink" }, `Recorded gaps, newest first · ${gaps.map(gap => `${number(gap, 1)} s`).join(" · ")}`)] : []),
      el("p", {}, "Hatching marks time this page wasn't watching. This browser keeps up to four completed Bitcoin intervals and up to four hours of cuts per interval."),
      sourceLine({ ...r, source: provider, at: b?.at, value: b?.height }, "Last block"));
  }

  function remember(coin, block, now) {
    if (!validTime(block?.at) || !finite(block?.height)) return;
    const lane = streams[coin.id], allowance = CLOCKS[coin.id].late;
    const seen = array(block.seen).filter(stamp => validTime(stamp) &&
      stamp >= openedAt && stamp >= lane.stamp && stamp <= now).sort((a, b) => a - b);
    if (!seen.length && block.at >= openedAt && block.at > lane.stamp && block.at <= now) seen.push(block.at);
    if (seen.length) {
      let repeats = lane.duplicates;
      for (const stamp of seen) {
        if (stamp === lane.stamp && repeats-- > 0) continue;
        lane.duplicates = stamp === lane.stamp ? lane.duplicates + 1 : 1;
        lane.stamp = stamp;
        lane.stamps.push(stamp);
      }
    }

    // A Bitcoin head can predate the page. Its first answer starts coverage
    // without adding a historical cut to the rolling minute.
    if (coin.id === "bitcoin") {
      const span = lane.coverage.at(-1);
      if (!span || now - span[1] > allowance) lane.coverage.push([now, now]);
      else if (now - block.at <= allowance) span[1] = now;
    } else {
      for (const at of seen) {
        const span = lane.coverage.at(-1);
        if (!span || at - span[1] > allowance) lane.coverage.push([at, at]);
        else span[1] = Math.max(span[1], at);
      }
    }
    const discard = lowerBound(lane.stamps, now - retainedTime);
    if (discard > 256) lane.stamps.splice(0, discard);
    while (lane.coverage.length && lane.coverage[0][1] + allowance < now - retainedTime) lane.coverage.shift();
  }

  function record(r) {
    const now = Date.now();
    for (const coin of FOUR) remember(coin, r?.value?.[coin.id], now);
    const btc = r?.value?.bitcoin;
    if (finite(btc?.height) && validTime(btc?.at) && (!head || btc.height > head.height)) {
      if (head && btc.height === head.height + 1 && btc.at > head.at) {
        const from = head.at, to = btc.at, keptFrom = Math.max(from, to - retainedTime);
        const lanes = Object.fromEntries(FOUR.map(coin =>
          [coin.id, replayLane(streams[coin.id], keptFrom, to, CLOCKS[coin.id].late)]));
        lanes.bitcoin.stamps = [from, to];
        savedIntervals.unshift({ from, to, height: btc.height, lanes });
        savedIntervals.splice(retainedIntervals);
        writeSetting(intervalKey, savedIntervals);
      }
      head = { height: btc.height, at: btc.at };
    }
    dirty = true;
    requestPaint();
  }

  function currentView(now) {
    if (mode === "previous") {
      return savedIntervals.find(item => item.height === previousHeight) || savedIntervals[0] || null;
    }
    if (mode === "since" && (!head || head.at >= now)) return null;
    const from = mode === "since" ? head.at : now - MIN;
    const keptFrom = Math.max(from, now - retainedTime);
    const lanes = Object.fromEntries(FOUR.map(coin =>
      [coin.id, replayLane(streams[coin.id], keptFrom, now, CLOCKS[coin.id].late)]));
    if (mode === "since") lanes.bitcoin.stamps = [from];
    return { from, to: now, lanes };
  }

  const c = palette();
  const paintCanvas = surface(canvas, (ctx, w, h) => {
    const row = (h - 20) / FOUR.length;
    const x = at => view ? .5 + (w - 1) * (at - view.from) / (view.to - view.from) : .5;
    const heights = [1, .82, .55, .72];
    const weights = [2, 1, .7, 1.25];
    for (const [i, coin] of FOUR.entries()) {
      const top = i * row + 21, bottom = (i + 1) * row - 3;
      const lane = view?.lanes[coin.id];
      const covered = lane ? lane.coverage.map(([a, b]) => [x(a), x(b)]) : [];
      let cursor = 0;
      for (const [a, b] of [...covered, [w, w]]) {
        if (a > cursor) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(cursor, top, a - cursor, bottom - top);
          ctx.clip();
          ctx.strokeStyle = c.rule;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let start = cursor - (bottom - top); start < a; start += 6) {
            ctx.moveTo(start, bottom);
            ctx.lineTo(start + bottom - top, top);
          }
          ctx.stroke();
          ctx.restore();
        }
        cursor = Math.max(cursor, b);
      }
      ctx.lineWidth = 1;
      line(ctx, c.muted, .5, bottom, w - .5, bottom);
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = weights[i];
      ctx.beginPath();
      for (const at of array(lane?.stamps)) {
        if (at < view.from || at > view.to) continue;
        const xx = Math.max(weights[i] / 2, Math.min(w - weights[i] / 2, x(at)));
        ctx.moveTo(xx, bottom);
        ctx.lineTo(xx, bottom - heights[i] * (bottom - top));
      }
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    for (const xx of [.5, w / 2, w - .5]) line(ctx, c.muted, xx, h - 20, xx, h - 16);
  }, { observe: false });

  function updateLabels(now) {
    const r = reading("blocks");
    for (const [i, coin] of FOUR.entries()) {
      const block = r?.value?.[coin.id];
      const label = finite(block?.height) && validTime(block?.at)
        ? `${coin.name} · ${number(block.height)} · ${elapsed(now - block.at)} ago`
        : `${coin.name} · Height unavailable`;
      text(slots[i], label);
      slots[i].title = `${label} · ${block?.from || providers[coin.id]}${r?.trouble ? ` · ${r.trouble}` : ""}`;
      slots[i].classList.toggle("is-late", late(r));
    }
    text(controls[1], head ? `Since Bitcoin block ${number(head.height)}` : "Since Bitcoin block");
    const key = savedIntervals.map(item => item.height).join(",");
    if (key !== savedKey && document.activeElement !== saved) {
      savedKey = key;
      saved.replaceChildren(...savedIntervals.map(item => el("option", { value: item.height },
        `Block ${number(item.height - 1)} to ${number(item.height)} · ${timeLabel(item.to, { date: true })}`)));
    }
    $("clock-saved-control").hidden = mode !== "previous" || savedIntervals.length < 2;
    if (mode === "previous" && view && document.activeElement !== saved) saved.value = String(view.height);
    text($("clock-start"), mode === "minute" ? "60 s ago" : view ? clockTime.format(view.from) : "Start unavailable");
    text($("clock-mid"), mode === "minute" ? "30 s ago" : view ? clockTime.format((view.from + view.to) / 2) : "—");
    text($("clock-end"), mode === "previous" ? view ? clockTime.format(view.to) : "End unavailable" : "Now");

    if (!view) {
      text($("block-summary"), mode === "previous" ? "No completed Bitcoin interval recorded on this device."
        : "Bitcoin block time unavailable from mempool.space.");
      return;
    }
    const order = ["solana", "tezos", "ethereum", "bitcoin"];
    // Only claim the time somebody was watching. In the first minute that's however long the page has been open.
    const watched = Math.min(...order.map(id => {
      const span = view.lanes[id].coverage.at(-1);
      return span && view.to - span[1] < 1000 ? view.to - span[0] : Infinity;
    }));
    const window = mode === "minute" && watched < MIN - 1000 ? Math.max(1000, watched) : view.to - view.from;
    const entries = order.map((id, i) => {
      const coin = FOUR.find(item => item.id === id);
      const lane = view.lanes[id];
      const stamps = lane.stamps.filter(at => at >= view.to - window);
      if (!lane.coverage.length && !stamps.length) return `${coin.name}'s count is still to come`;
      const count = id === "bitcoin" && mode !== "minute" ? Math.max(0, stamps.length - 1) : stamps.length;
      return `${coin.name}${i === 0 ? " made" : ""} ${count ? i === 0 ? plural(count, "block") : number(count) : i === 0 ? "no blocks" : "none"}`;
    });
    const once = mode !== "minute" || order.some(id => {
      const coverage = view.lanes[id].coverage;
      return coverage.length !== 1 || coverage[0][0] > view.from || coverage[0][1] < view.to;
    });
    const summary = mode === "minute" ? `In the last ${window >= MIN - 1000 ? "minute" : elapsed(window)} ${list(entries)}.`
      : `Over ${elapsed(view.to - view.from)}, ${list(entries)}.`;
    text($("block-summary"), `${summary}${once ? " Hatching marks time this page wasn't watching." : ""}`);
  }

  function requestPaint() {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(tick);
  }

  function tick(stamp) {
    frame = 0;
    if (!visible || document.hidden) return;
    const now = Date.now(), second = Math.floor(now / 1000);
    if (dirty || stamp - lastFrame >= 40) {
      const labelsChanged = dirty || second !== lastSecond;
      if (mode !== "previous" || dirty || !view) {
        view = currentView(now);
        paintCanvas();
      }
      if (labelsChanged) updateLabels(now);
      lastSecond = second;
      lastFrame = stamp;
      dirty = false;
    }
    if (!reduced.matches && mode !== "previous") requestPaint();
  }

  function syncClock() {
    clearInterval(timer);
    if (!visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    dirty = true;
    requestPaint();
    // A static replay and reduced-motion views still refresh their age labels.
    if (reduced.matches || mode === "previous") timer = setInterval(requestPaint, 1000);
  }

  controls.forEach((control, i) => control.addEventListener("click", () => {
    mode = ["minute", "since", "previous"][i];
    previousHeight = mode === "previous" ? savedIntervals[0]?.height : null;
    controls.forEach((node, at) => node.setAttribute("aria-pressed", String(at === i)));
    syncClock();
  }));
  saved.addEventListener("change", () => { previousHeight = Number(saved.value); dirty = true; requestPaint(); });
  saved.addEventListener("blur", () => { dirty = true; requestPaint(); });
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncClock();
    }).observe(wrapper);
  }
  const resize = () => { dirty = true; requestPaint(); };
  if (typeof ResizeObserver === "function") new ResizeObserver(resize).observe(wrapper);
  else window.addEventListener("resize", resize);
  document.addEventListener("visibilitychange", syncClock);
  reduced.addEventListener("change", syncClock);
  desk.on("blocks", record);
  bind(["blocks"], () => {
    const r = reading("blocks");
    sources($("block-source"), [r, "Block clocks"], ...FOUR.map(coin => {
      const b = r?.value?.[coin.id];
      return [{ ...r, source: b?.from || providers[coin.id], at: b?.at, value: b?.height }, coin.name];
    }));
  }, true);
  syncClock();
}

function mountPegs(detail) {
  let samples = array(readSetting("peg-samples", [])).filter(sample =>
    Array.isArray(sample) && validTime(sample[0]) && sample[1] && typeof sample[1] === "object" &&
    sample[0] >= Date.now() - DAY);
  let checkedAt, expanded = false;
  const rows = $("peg-rows"), more = $("peg-more");

  function showPeg(id) {
    const r = reading("pegs"), coin = array(r?.value).find(item => item?.id === id);
    if (!coin) { detail.show("Dollar coin", missing(r, "Quote unavailable.")); return; }
    const now = Date.now();
    const points = samples.filter(([at, values]) => at >= now - DAY && at <= now && positive(values[id]))
      .map(([at, values]) => ({ at, value: offBy(values[id]) }));
    const canvas = el("canvas", { class: "board-chart", "aria-label": "Dollar-coin deviations in hundredths of a cent" });
    const caption = el("figcaption", { class: "board-chart-readout" });
    detail.show(coin.name || coin.sym || "Dollar coin",
      el("p", {}, positive(coin.price) ? `${pegPrice(coin.price)} · ${number(Math.abs(offBy(coin.price)), 2)} hundredths of a cent from a dollar.`
        : `Quote unavailable. ${r?.trouble || ""}`.trim()),
      el("p", {}, `Issuer ${coin.issuer || "unavailable"}. ${coin.backing ? `Reported backing is ${coin.backing}.` : "Backing unavailable."}`),
      el("p", {}, positive(coin.second) ? `Second quote ${pegPrice(coin.second)} · ${coin.secondSource || "Provider unavailable"}.`
        : "Second quote unavailable."),
      points.length > 1 ? el("figure", {}, canvas, caption) : el("p", {}, "This browser has too few observations for a trace."),
      sourceLine(r, "Dollar-coin price"));
    if (points.length < 2) return;
    const set = scrub(canvas, caption, (ctx, w, h, items, index) => seriesPlot(ctx, w, h, items, index, {
      pad: 0.01, format: value => number(value, 1), connect: (a, b) => b.at - a.at <= 16 * MIN
    }), point => `${timeLabel(point.at, { date: true })} · ${number(point.value, 2)} hundredths of a cent`);
    set(points, "Use the chart to read a measurement.");
  }

  function paint() {
    const r = reading("pegs");
    const all = array(r?.value).filter(item => item?.id)
      .sort((a, b) => (finite(b.size) ? b.size : 0) - (finite(a.size) ? a.size : 0));
    const good = all.filter(item => positive(item.price));
    if (r?.at !== checkedAt && !late(r) && validTime(r?.at) && good.length) {
      checkedAt = r.at;
      if (r.at > (samples.at(-1)?.[0] || 0) && r.at <= Date.now()) {
        samples = samples.filter(([at]) => at >= r.at - DAY).slice(-287);
        samples.push([r.at, Object.fromEntries(good.map(item => [item.id, item.price]))]);
        writeSetting("peg-samples", samples);
      }
    }

    const top = all.slice(0, 10);
    const checked = top.filter(item => positive(item.price));
    text($("peg-verdict"), checked.length ? pegs(checked).sentence : "Dollar-coin quotes unavailable.");
    const shown = expanded ? all : top;
    more.hidden = all.length <= 10 && document.activeElement !== more;
    more.setAttribute("aria-expanded", String(expanded && all.length > 10));
    text(more, expanded ? "First ten" : `All ${number(all.length)} dollar coins`);

    const signature = JSON.stringify([shown, r?.trouble]);
    replaceList(rows, signature, () => shown.length ? shown.map(item => {
      const valid = positive(item.price), distance = valid ? offBy(item.price) : null;
      const outside = valid && Math.abs(distance) > 100 + 1e-8;
      const label = outside ? `${distance < 0 ? "−" : "+"}${number(Math.abs(distance) / 100, 2)}¢`
        : valid ? pegPrice(item.price) : "—";
      const visual = el("span", { class: "board-peg-track", "aria-hidden": "true" },
        el("span", { class: "board-peg-zero" }));
      if (valid) {
        const mark = el("span", { class: "board-peg-mark" });
        mark.style.insetInlineStart = `${Math.max(0, Math.min(100, 50 + distance / 2))}%`;
        visual.append(mark);
      }
      const name = item.name || item.sym || "Dollar coin";
      const value = el("span", { class: "board-number" }, label);
      const readable = outside ? `${number(Math.abs(distance) / 100, 2)} cents ${distance < 0 ? "below" : "above"} a dollar`
        : valid ? label : `Price unavailable. ${r?.trouble || ""}`.trim();
      return el("li", {}, button([el("strong", {}, name), visual, value], () => showPeg(item.id), {
        ...dialogButton, class: "board-list-button board-peg-row", title: `${name} · ${readable}`,
        "aria-label": `${name}, ${readable}`
      }));
    }) : [el("li", {}, missing(r, "Dollar-coin quotes unavailable."))]);
    rows.classList.toggle("is-late", late(r));
    sources($("peg-source"), [r, "Dollar-coin quotes"]);
  }

  more.addEventListener("click", () => { expanded = !expanded; paint(); });
  more.addEventListener("blur", () => enqueue(paint));
  bind(["pegs"], paint, true);
}

function mountChain() {
  startBoard("blockchain", {
    wide: [["market"], ["blocks", "quote", "week", "wire"], ["send", "vitals", "pegs", "watch-book"]],
    medium: [["quote", "blocks", "week", "market"], ["send", "vitals", "pegs", "wire", "watch-book"]],
    labels: ["The market", "Block clocks, prices and the wire", "Fees, vital signs and dollar coins"]
  }, { btc: $("quote"), strike: $("board-bell"), bells: $("board-bell") });
  const detail = sheet();
  mountQuotes();
  mountClocks(detail);
  mountFees(detail);
  mountVitals();
  mountPegs(detail);
  mountWire("blockchain");
  window.__B__ = { desk, watch, furniture };
}

if (document.body.dataset.board === "blockchain") mountChain();
