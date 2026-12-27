import { desk, soft } from "./data.js";
import { watch } from "./watch.js";
import {
  DAY, MIN, bill, compareSentence, duration, library, list, number, price, rate, trouble
} from "./sums.js";
import * as furniture from "./furniture.js";
import {
  $, absent, array, bind, button, directory, enqueue, finite, line, mountWire,
  palette, plotLabel, replaceList, sheet, sources, startBoard, surface, text,
  updateSubject, validTime
} from "./board.js";

const {
  el, external, missing, modelPair, readSetting, reading, sourceLine, timeLabel, writeSetting
} = furniture;

const opening = "December 27, 2026";
const modelSetting = "comparison-models";
const workSetting = "monthly-workload";
const defaultWork = [1_000_000, 100_000];
const defaults = [
  ["anthropic/claude-opus-5.6", "Claude Opus 5.6"],
  ["deepseek/deepseek-v4.1-flash", "DeepSeek V4.1 Flash"]
];
const repairNames = new Map([
  ["openai", "OpenAI"], ["anthropic", "Anthropic"], ["cohere", "Cohere"],
  ["groq", "Groq"], ["perplexity", "Perplexity"]
]);
const dateOptions = { timeZone: "UTC", month: "short", day: "numeric" };
const shortDate = new Intl.DateTimeFormat("en-US", dateOptions);
const fullDate = new Intl.DateTimeFormat("en-US", { ...dateOptions, year: "numeric" });
const nonnegative = value => finite(value) && value >= 0;
const late = r => r?.state === "late";
const labelModel = m => m?.short || m?.id || "Model name unavailable";
const readRate = value => nonnegative(value) ? rate(value) : absent;
const score = value => finite(value) ? `${number(value)} points` : "Not scored yet";
const missingCopy = (r, label) => [soft(label), r?.trouble].filter(Boolean).join(" ");
const dialogButton = { "aria-haspopup": "dialog" };

function workloadValue(value) {
  const input = String(value ?? "").trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(input)) return null;
  const n = Number(input.replaceAll(",", ""));
  return Number.isSafeInteger(n) ? n : null;
}

function monthly(model, work) {
  if (!model || work.includes(null) || !nonnegative(model.in) || !nonnegative(model.out)) return null;
  const total = bill(model, ...work);
  return nonnegative(total) ? total : null;
}

function orderByCost(a, b) {
  return a.cost - b.cost || b.model.score - a.model.score || labelModel(a.model).localeCompare(labelModel(b.model));
}

function frontier(points) {
  let best = -Infinity;
  return points.filter(({ model }) => {
    if (model.score <= best) return false;
    best = model.score;
    return true;
  });
}

const shelfCount = 19;
const booksPerShelf = 25;
const caseCapacity = shelfCount * booksPerShelf;
const libraryWidth = 343;
const caseWidth = 165;
const caseOrigins = [0, libraryWidth - caseWidth];
const spineInks = ["#853D73", "#6E305E", "#562449"];

function drawLibrary(ctx, width, height, cases) {
  const c = palette();
  ctx.save();
  ctx.scale(width / libraryWidth, height / 307);
  ctx.lineWidth = 1;

  for (const [side, x] of caseOrigins.entries()) {
    const volume = cases[side];
    const count = volume && finite(volume.novels) ? volume.books + volume.part : 0;
    line(ctx, c.muted, x + 0.5, 1, x + 0.5, 306);
    line(ctx, c.muted, x + caseWidth - 0.5, 1, x + caseWidth - 0.5, 306);
    line(ctx, c.muted, x, 1.5, x + caseWidth, 1.5);

    for (let row = 0; row < shelfCount; row++) {
      const y = 304 - row * 16;
      const start = row * booksPerShelf;
      for (let i = 0; i < booksPerShelf && start + i < count; i++) {
        const tool = (start + i) * 7 + row * 11;
        const spineHeight = 13 - tool % 3;
        const spineWidth = 5.5 * Math.min(1, count - start - i);
        const left = x + 4 + i * 6.3;
        ctx.fillStyle = spineInks[(tool + Math.floor(i / 4)) % spineInks.length];
        ctx.fillRect(left, y - spineHeight, spineWidth, spineHeight);
        if (spineWidth >= 2) {
          ctx.fillStyle = c.paper;
          ctx.fillRect(left + 1, y - spineHeight + 3 + (tool % 2), spineWidth - 2, 2);
        }
        if (spineWidth >= 4 && tool % 5 < 2) {
          ctx.globalAlpha = 0.52;
          ctx.fillRect(left + 1, y - 3, spineWidth - 2, 0.65);
          ctx.globalAlpha = 1;
        }
      }

      line(ctx, c.muted, x + 1, y + 0.5, x + caseWidth - 1, y + 0.5);
      ctx.strokeStyle = c.rule;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let grain = 0; grain < 5; grain++) {
        const left = x + 2 + grain * 32 + (row * 3 + grain * 5) % 8;
        ctx.moveTo(left, y + 2.2);
        ctx.quadraticCurveTo(left + 8, y + 1.2 + (grain % 2), left + 18 + row % 5, y + 2.1);
      }
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
  ctx.restore();
}

function bookLabels(reading) {
  if (!reading) return ["Unavailable", "Reading rate unavailable", ""];
  if (!finite(reading.novels)) return ["Free", "Reading has no token charge", ""];
  const [amount, ...unit] = reading.label.split(" ");
  const count = amount === "0%" && reading.novels > 0 ? "<1%" : amount;
  const scale = reading.each > 1 ? `One book stands for ${number(reading.each)} novels.` : "";
  const overflow = reading.books + reading.part > caseCapacity ? `First ${number(caseCapacity)} books shown.` : "";
  return [count, unit.join(" "), [scale, overflow].filter(Boolean).join(" ")];
}

function chartLabels(ctx, points, labels, bounds, c) {
  const { left, right, top, bottom } = bounds;
  const placed = [];
  const overlaps = (a, b) => a.x < b.x + b.w + 3 && a.x + a.w + 3 > b.x &&
    a.y < b.y + b.h + 2 && a.y + a.h + 2 > b.y;

  ctx.lineWidth = 3.5;
  ctx.lineJoin = "round";
  ctx.strokeStyle = c.paper;
  for (const point of labels) {
    const label = labelModel(point.model);
    const width = ctx.measureText(label).width;
    const offsets = [[-width - 9, -6], [9, 15], [9, -7], [-width - 9, 15], [-width / 2, -13], [9, 26], [-width - 9, -20], [-width / 2, 24]];
    for (const [dx, dy] of offsets) {
      const x = point.x + dx, y = point.y + dy;
      const box = { x, y: y - 11, w: width, h: 14 };
      if (x < left || x + width > right || box.y < top || y + 3 > bottom) continue;
      if (placed.some(other => overlaps(box, other))) continue;
      if (points.some(other => overlaps(box, { x: other.x - 4, y: other.y - 4, w: 8, h: 8 }))) continue;
      ctx.strokeText(label, x, y);
      plotLabel(ctx, label, x, y, left, right, c.ink);
      placed.push(box);
      break;
    }
  }
  ctx.lineWidth = 1;
}

function drawShelf(ctx, w, h, points, edge, pair, inspected) {
  const c = palette();
  const left = 32, right = w - 9, top = 22, bottom = h - 36;
  line(ctx, c.muted, left, top, left, bottom);
  line(ctx, c.muted, left, bottom, right, bottom);
  if (!points.length || right <= left + 50) return [];

  const hasFree = points[0].cost === 0;
  const start = left + (hasFree ? 51 : 8);
  const free = left + 14;
  const paidLogs = points.filter(point => point.cost > 0).map(point => Math.log10(point.cost));
  const lowLog = paidLogs.length ? Math.floor(Math.min(...paidLogs)) : 0;
  const highLog = paidLogs.length ? Math.max(lowLog + 1, Math.ceil(Math.max(...paidLogs))) : 1;
  const low = Math.min(0, ...points.map(point => point.model.score));
  const high = Math.max(10, ...points.map(point => point.model.score));
  const step = Math.max(10, Math.ceil((high - low) / 70) * 10);
  const minScore = Math.floor(low / step) * step;
  const maxScore = Math.ceil(high / step) * step;
  const y = value => bottom - (bottom - top) * (value - minScore) / (maxScore - minScore);
  const xLog = value => start + (right - start - 4) * (value - lowLog) / (highLog - lowLog);
  const x = cost => cost === 0 ? free : xLog(Math.log10(cost));

  ctx.font = "13px IBM Plex Mono, monospace";
  for (let i = 0; i <= Math.round((maxScore - minScore) / step); i++) {
    const tick = minScore + i * step, yy = y(tick);
    plotLabel(ctx, number(tick), 0, yy + 4, 0, left - 3, c.muted);
    if (i) line(ctx, c.rule, left + 1, yy, right, yy);
  }

  if (hasFree) {
    plotLabel(ctx, "Free", left, bottom + 16, left, start, c.muted);
    if (paidLogs.length) line(ctx, c.rule, start - 12, top, start - 12, bottom);
  }
  const skip = Math.max(1, Math.ceil((highLog - lowLog) / Math.max(1, Math.floor((right - start) / 68))));
  let previousLabel = hasFree ? start - 7 : left - 4;
  for (let power = lowLog; paidLogs.length && power <= highLog; power += skip) {
    const xx = xLog(power), value = 10 ** power;
    const label = power >= 0 && power <= 2 ? `$${number(value)}`
      : power >= -3 && power < 0 ? `$${value}` : `$1e${power}`;
    const width = ctx.measureText(label).width;
    const xxLabel = Math.min(right - width, Math.max(previousLabel + 5, xx - width / 2));
    line(ctx, c.muted, xx, bottom, xx, bottom + 4);
    if (plotLabel(ctx, label, xxLabel, bottom + 16, previousLabel + 4, right, c.muted)) {
      previousLabel = xxLabel + width;
    }
  }
  plotLabel(ctx, paidLogs.length ? "Monthly cost, each step ten times more" : "Monthly cost",
    left, h - 3, left, right, c.muted);
  plotLabel(ctx, "Score", 0, 11, 0, left + 30, c.muted);

  const positions = points.map(point => ({ ...point, x: x(point.cost), y: y(point.model.score) }));
  const byId = new Map(positions.map(point => [point.model.id, point]));
  const steps = edge.map(point => byId.get(point.model.id));
  let previous;
  for (const point of steps) {
    if (previous) {
      line(ctx, c.accent, previous.x, previous.y, point.x, previous.y);
      line(ctx, c.accent, point.x, previous.y, point.x, point.y);
    }
    previous = point;
  }

  const paired = new Set(pair.map(model => model?.id));
  const layered = [...positions].sort((a, b) => Number(paired.has(a.model.id)) - Number(paired.has(b.model.id)));
  for (const point of layered) {
    const selected = paired.has(point.model.id);
    ctx.beginPath();
    ctx.arc(point.x, point.y, selected ? 5.5 : 3, 0, Math.PI * 2);
    ctx.fillStyle = point.model.open === true ? c.paper : c.accent;
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.fill();
    ctx.stroke();
    if (point.model.id === inspected) {
      ctx.beginPath();
      ctx.arc(point.x, point.y, selected ? 8.5 : 6, 0, Math.PI * 2);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  const labels = [...new Set([steps.at(-1), ...pair.map(model => byId.get(model?.id)), ...[...steps].reverse()])].filter(Boolean);
  chartLabels(ctx, positions, labels, { left, right, top: 0, bottom }, c);
  return layered;
}

function mountComparison(detail) {
  const canvas = $("shelf-chart"), readout = $("shelf-readout");
  const fields = [$("read-tokens"), $("write-tokens")];
  const savedWork = array(readSetting(workSetting, defaultWork));
  let work = defaultWork.map((value, i) => workloadValue(savedWork[i]) ?? value);
  let preferred = array(readSetting(modelSetting, [])).slice(0, 2);
  let requested = new URL(location.href).searchParams.get("model");
  let models = [], byId = new Map(), modelReading, pair = [null, null];
  let volumes = [null, null], libraryKey, optionsKey;
  let points = [], edge = [], positions = [], inspected = null, graphKey;

  const paintLibrary = surface($("library-chart"), (ctx, w, h) => drawLibrary(ctx, w, h, volumes), { observe: false });
  const paintChart = surface(canvas, (ctx, w, h) => {
    positions = drawShelf(ctx, w, h, points, edge, pair, inspected);
  });
  const bookSlots = ["left", "right"].map(side => ({
    figure: $(`book-${side}-figure`), unit: $(`book-${side}-unit`),
    note: $(`book-${side}-note`), select: $(`book-${side}-picker`)
  }));
  const picks = bookSlots.map(({ select }, i) => [select, $(i ? "shelf-right-picker" : "shelf-left-picker")]);

  function resolvePair() {
    const { best, cheap } = modelPair(models);
    const featured = defaults.map(([id, name]) =>
      models.find(model => labelModel(model).toLowerCase() === name.toLowerCase()) || byId.get(id));
    let [left, right] = preferred.map(id => byId.get(id));
    if (left && left === right) right = null;
    left ||= [featured[0], best, ...models].find(model => model && model !== right);
    right ||= [featured[1], cheap, ...models].find(model => model && model !== left);
    return [left ?? null, right ?? null];
  }

  function place(index, model) {
    const other = 1 - index;
    if (pair[other]?.id === model.id) pair[other] = pair[index];
    pair[index] = model;
    preferred = pair.map(item => item?.id ?? null);
    writeSetting(modelSetting, preferred);
  }

  function choose(side, id) {
    const index = side === "left" || side === 0 ? 0 : side === "right" || side === 1 ? 1 : -1;
    const model = byId.get(id);
    if (index < 0 || !model) return false;
    place(index, model);
    requested = null;
    updateSubject("model", pair[0]?.id || "");
    paintPair();
    return true;
  }

  function paintPickers() {
    if (!optionsKey || optionsKey.models !== models) {
      const ordered = [...models].sort((a, b) => labelModel(a).localeCompare(labelModel(b)) || a.id.localeCompare(b.id));
      const names = new Map();
      for (const model of ordered) {
        const name = labelModel(model);
        names.set(name, (names.get(name) || 0) + 1);
      }
      const entries = ordered.map(model => {
        const name = labelModel(model);
        return [model.id, names.get(name) > 1 ? `${name} · ${model.id}` : name];
      });
      optionsKey = { models, entries, signature: JSON.stringify(entries) };
    }

    picks.forEach((controls, i) => {
      const current = pair[i];
      for (const control of controls) {
        if (control.dataset.options !== optionsKey.signature && document.activeElement !== control) {
          control.dataset.options = optionsKey.signature;
          control.replaceChildren(
            el("option", { value: "", disabled: true }, models.length ? "Choose a model" : "Models unavailable"),
            ...optionsKey.entries.map(([id, name]) => el("option", { value: id }, name))
          );
        }
        const value = current?.id || "";
        if (control.value !== value && [...control.options].some(option => option.value === value)) {
          control.value = value;
        }
        control.disabled = !models.length;
        control.title = current ? `${labelModel(current)} · ${current.maker || "Maker unavailable"}` : "Model unavailable";
        const face = control.closest(".mind-face");
        text(face.querySelector(".mind-maker"), current?.maker || "…");
        text(face.querySelector(".mind-name"), current ? labelModel(current) : "Choose a model");
      }
    });
  }

  function paintPair() {
    paintPickers();
    const key = JSON.stringify(pair.map(model => [model?.id, nonnegative(model?.in) ? model.in : null]));
    if (key !== libraryKey) {
      libraryKey = key;
      volumes = pair.map(model => {
        if (!nonnegative(model?.in)) return null;
        const volume = library(model);
        return model.in === 0 || finite(volume?.novels) ? volume : null;
      });
      enqueue(paintLibrary);
    }

    bookSlots.forEach((slot, i) => {
      const [amount, unit, note] = bookLabels(volumes[i]);
      text(slot.figure, amount);
      text(slot.unit, unit);
      text(slot.note, note);
      slot.figure.classList.toggle("board-unavailable", !volumes[i]);
      slot.figure.classList.toggle("is-late", late(modelReading));
      const title = [pair[i] && labelModel(pair[i]), volumes[i]?.label, note, modelReading?.trouble].filter(Boolean);
      slot.figure.title = title.join(" · ");
    });

    text($("model-link-note"), requested && modelReading?.value != null
      ? "The linked model is unavailable in this reading." : "");
    $("model-link-note").hidden = !requested || modelReading?.value == null;
    paintShelf();
  }

  function describe(point) {
    return `${labelModel(point.model)} · ${score(point.model.score)} · ${price(point.cost)} a month`;
  }

  function paintReadout() {
    const at = points.findIndex(point => point.model.id === inspected);
    const fallback = work.includes(null) ? "Enter both monthly token counts to price the shelf."
      : missingCopy(modelReading, "Comparable scores and prices are unavailable.");
    const copy = at >= 0 ? describe(points[at]) : fallback;
    text(readout, copy);
    canvas.setAttribute("aria-valuemax", String(points.length));
    canvas.setAttribute("aria-valuenow", String(at + 1));
    canvas.setAttribute("aria-valuetext", copy);
    canvas.setAttribute("aria-disabled", String(!points.length));
  }

  function inspect(id) {
    inspected = id;
    paintReadout();
    enqueue(paintChart);
  }

  function paintShelf() {
    points = models.flatMap(model => {
      const cost = monthly(model, work);
      return finite(model.score) && cost !== null ? [{ model, cost }] : [];
    }).sort(orderByCost);
    edge = frontier(points);
    if (!points.some(point => point.model.id === inspected)) {
      inspected = points.find(point => point.model.id === pair[0]?.id)?.model.id || points[0]?.model.id || null;
    }
    const key = JSON.stringify([
      points.map(({ model, cost }) => [model.id, labelModel(model), model.score, model.open, cost]),
      pair.map(model => model?.id), inspected
    ]);
    if (key !== graphKey) {
      graphKey = key;
      positions = positions.filter(point => points.some(next => next.model.id === point.model.id && next.cost === point.cost));
      enqueue(paintChart);
    }
    paintReadout();
    text($("shelf-note"), points.length > 1 ? `Of ${number(points.length)} tested models, nothing beats the ones on the line for less.` : "");

    const [a, b] = pair;
    const sentence = work.includes(null) ? "Enter whole, nonnegative token counts in both fields."
      : !a || !b ? missingCopy(modelReading, "Two models are needed to compare a monthly bill.")
      : monthly(a, work) === null || monthly(b, work) === null
        ? missingCopy(modelReading, "Monthly prices are unavailable for one or both models.")
        : compareSentence(
          { ...a, short: labelModel(a), score: finite(a.score) ? a.score : null },
          { ...b, short: labelModel(b), score: finite(b.score) ? b.score : null }, ...work
        );
    text($("bill-sentence"), sentence);
    $("bill-sentence").classList.toggle("is-late", late(modelReading));
    text($("shelf-freshness"), [late(modelReading) && modelReading?.value != null ? "Showing the last available rates and scores." : "",
      modelReading?.value != null ? modelReading.trouble : ""].filter(Boolean).join(" "));
    $("shelf-freshness").hidden = !$("shelf-freshness").textContent;
  }

  function showModel(id) {
    const model = byId.get(id);
    if (!model) {
      detail.show("Model unavailable", missing(modelReading, "This model is missing from the current directory."));
      return;
    }
    const cost = monthly(model, work);
    const action = (label, side, index) => button(label, () => {
      choose(side, model.id);
      detail.close();
    }, { disabled: pair[index]?.id === model.id });
    detail.show(labelModel(model),
      el("p", {}, `${model.maker || "Maker unavailable"} · ${score(model.score)}`),
      el("p", { class: "board-ink" }, `${readRate(model.in)} to read / ${readRate(model.out)} to write per million tokens.`),
      el("p", {}, cost === null ? "Monthly cost unavailable." : `${price(cost)} a month at this workload.`),
      ...(typeof model.open === "boolean" ? [el("p", {}, model.open ? "Available to download." : "Downloadable weights are unavailable in this listing.")] : []),
      el("div", { class: "tb-actions" }, action("Put it on the left", "left", 0), action("Put it on the right", "right", 1)),
      sourceLine(modelReading, "Model rates and score"));
  }

  function changeWork() {
    work = fields.map(field => workloadValue(field.value));
    fields.forEach((field, i) => field.setAttribute("aria-invalid", String(work[i] === null)));
    if (!work.includes(null)) writeSetting(workSetting, work);
    paintShelf();
    return !work.includes(null);
  }

  function setWork(read, write) {
    [read, write].forEach((value, i) => {
      const parsed = workloadValue(value);
      fields[i].value = parsed === null ? String(value ?? "") : number(parsed);
    });
    return changeWork();
  }

  function setModels(next, r) {
    if (models !== next) {
      models = next;
      byId = new Map(models.map(model => [model.id, model]));
    }
    modelReading = r;
    pair = resolvePair();
    if (requested && byId.has(requested)) {
      place(0, byId.get(requested));
      requested = null;
    }
    paintPair();
    sources($("reading-source"), [r, "Reading rates"]);
    sources($("shelf-source"), [r, "Rates and Artificial Analysis scores"]);
  }

  picks.forEach((controls, i) => controls.forEach(control => {
    control.addEventListener("change", () => choose(i, control.value));
    control.addEventListener("blur", () => enqueue(paintPickers));
  }));
  fields.forEach((field, i) => {
    field.value = number(work[i]);
    field.addEventListener("input", changeWork);
    field.addEventListener("blur", () => { if (work[i] !== null) field.value = number(work[i]); });
  });

  canvas.addEventListener("click", event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left, y = event.clientY - rect.top;
    let nearest, distance = 19 ** 2;
    for (let i = positions.length - 1; i >= 0; i--) {
      const point = positions[i];
      const squared = (point.x - x) ** 2 + (point.y - y) ** 2;
      if (squared < distance) {
        distance = squared;
        nearest = point;
      }
    }
    if (!nearest) return;
    canvas.focus({ preventScroll: true });
    inspect(nearest.model.id);
    showModel(nearest.model.id);
  });
  canvas.addEventListener("keydown", event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || !points.length) return;
    const key = event.key;
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (inspected) showModel(inspected);
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) return;
    event.preventDefault();
    const index = points.findIndex(point => point.model.id === inspected);
    const delta = key === "ArrowLeft" || key === "ArrowDown" ? -1 : 1;
    const next = key === "Home" ? 0 : key === "End" ? points.length - 1
      : Math.max(0, Math.min(points.length - 1, index + delta));
    inspect(points[next].model.id);
  });

  return { choose, setWork, showModel, setModels };
}

function toggleRows(section, control, expanded) {
  section.classList.toggle("mind-expanded", expanded);
  control.setAttribute("aria-expanded", String(expanded));
  text(control, expanded ? "Fewer" : "More");
}

function mountDirectory(comparison) {
  const section = $("models"), search = $("model-search"), more = $("models-more");
  const setDirectory = directory($("model-table"), search, [
    { label: "Model", value: labelModel, render: model => {
      const name = labelModel(model), maker = model.maker || "Maker unavailable";
      return button(name, () => comparison.showModel(model.id), {
        ...dialogButton, title: `${name} · ${maker}`, "aria-label": `${name}, ${maker}`
      });
    } },
    { label: "Score", value: model => finite(model.score) ? model.score : null, desc: true,
      render: model => finite(model.score) ? number(model.score)
        : el("span", { "aria-label": "Not scored yet", title: "Not scored yet" }, "—") },
    ...[["Read", "in"], ["Write", "out"]].map(([label, field]) => ({
      label, value: model => nonnegative(model[field]) ? model[field] : null,
      render: model => nonnegative(model[field]) ? el("span", { title: rate(model[field]) }, rate(model[field]))
        : el("span", { "aria-label": `${label} rate unavailable`, title: `${label} rate unavailable` }, "—")
    }))
  ], {
    className: "board-model-table mind-model-table", initial: 1, descending: true,
    label: "Models, scores and token rates", noun: "models", match: labelModel,
    empty: "Model directory unavailable.", select: model => comparison.showModel(model.id)
  });

  more.addEventListener("click", () => {
    const expanded = more.getAttribute("aria-expanded") !== "true";
    toggleRows(section, more, expanded);
    if (expanded) {
      const first = matchMedia("(min-width: 768px)").matches ? 61 : 21;
      $(`model-table-rows`).querySelector(`tr:nth-child(${first}) button`)?.focus();
    }
  });
  search.addEventListener("input", () => toggleRows(section, more, false));
  return setDirectory;
}

function arrivalRow(model) {
  const name = labelModel(model), maker = model.maker || "Maker unavailable";
  const rateLabel = readRate(model.in);
  return el("li", { class: "mind-arrival" },
    el("strong", { title: name }, name),
    el("span", { class: "board-ink" }, `${nonnegative(model.in) ? rateLabel : "—"} / ${nonnegative(model.out) ? readRate(model.out) : "—"}`),
    el("span", { class: "tb-meta" }, `${maker} · ${finite(model.score) ? `scores ${number(model.score)}` : "not scored yet"}`),
    el("time", { class: "tb-meta", datetime: new Date(model.listed).toISOString(), title: fullDate.format(model.listed) }, shortDate.format(model.listed))
  );
}

function mountModels(comparison) {
  const setDirectory = mountDirectory(comparison);
  const arrivals = $("arrival-rows");
  let modelValue, models = [], latest = [];
  bind(["models"], () => {
    const r = reading("models");
    if (modelValue !== r?.value) {
      modelValue = r?.value;
      const records = array(modelValue).filter(model => typeof model?.id === "string" && model.id);
      models = [...new Map(records.map(model => [model.id, model])).values()];
      latest = models.filter(model => validTime(model.listed))
        .sort((a, b) => b.listed - a.listed || labelModel(a).localeCompare(labelModel(b))).slice(0, 8);
      setDirectory(models);
    }
    comparison.setModels(models, r);
    $("model-table").classList.toggle("is-late", late(r));
    arrivals.classList.toggle("is-late", late(r));
    replaceList(arrivals, JSON.stringify([latest, r?.trouble]), () => latest.length
      ? latest.map(arrivalRow) : [el("li", {}, missing(r, "Model listing dates unavailable."))]);
    sources($("model-source"), [r, "Model directory"]);
    sources($("arrival-source"), [r, "Model listing dates"]);
  }, true);
}

function svgNode(tag, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function outage(item) {
  return ["outage", "major_outage", "partial_outage", "critical"].includes(item.impact) ||
    /\b(?:outage|unavailable)\b/i.test(item.name || "");
}

function serviceHistory(id, now, archive) {
  const log = archive?.value?.incidents?.[id];
  const checked = validTime(log?.at) ? log.at : archive?.at;
  const since = validTime(log?.since) ? log.since : null;
  const start = now - 30 * DAY;
  const end = validTime(checked) ? Math.min(checked, now) : now;
  const items = array(log?.list).filter(item => validTime(item?.from) &&
    (validTime(item.to) || (item.to == null && validTime(checked))))
    .map(item => ({ ...item, to: Math.min(item.to ?? end, end), ongoing: item.to == null }))
    .filter(item => item.to > Math.max(item.from, start, since ?? start) && item.from < now)
    .sort((a, b) => b.from - a.from);
  const covered = items.map(item => ({ ...item, from: Math.max(item.from, since ?? start) }));
  return {
    log, checked, start, end, since, items,
    total: trouble(covered, now, 30, since), outages: trouble(covered.filter(outage), now, 30, since)
  };
}

function serviceStrip(record) {
  const svg = svgNode("svg", {
    class: "board-light-strip", viewBox: "0 0 300 14", preserveAspectRatio: "none", "aria-hidden": "true"
  });
  const x = time => Math.max(0, Math.min(300, 300 * (time - record.start) / (30 * DAY)));
  if (!record.log) return svg;
  if (record.since !== null && record.end > Math.max(record.start, record.since)) {
    svg.append(svgNode("line", {
      x1: x(record.since), x2: x(record.end), y1: 7, y2: 7,
      stroke: "var(--muted)", "vector-effect": "non-scaling-stroke"
    }));
  }
  for (const [spans, y, height] of [[record.total.spans, 5, 4], [record.outages.spans, 2, 10]]) {
    for (const [from, to] of spans) {
      const left = Math.min(298, x(from));
      svg.append(svgNode("rect", { x: left, y, height, width: Math.max(2, x(to) - left), fill: "var(--accent)" }));
    }
  }
  return svg;
}

function incidentSummary(record) {
  if (!record.log || !Array.isArray(record.log.list) || !validTime(record.checked)) {
    return "Incident history unavailable.";
  }
  const ms = record.total.ms;
  const hours = ms === 0 ? "No reported trouble" : ms < MIN ? "Under a minute of reported trouble"
    : `${duration(ms)} of reported trouble`;
  const coverage = record.since === null ? " The start of the record is unavailable."
    : record.total.partial ? ` Records start ${fullDate.format(record.total.since)}.` : "";
  return `${hours} in the last 30 days.${coverage}`;
}

function currentState(light, now) {
  if (!light?.state || !validTime(light.at) || now - light.at > 45 * MIN) return "Unavailable";
  if (light.state === "none") return "Working";
  if (["major", "critical"].includes(light.state)) return "Outage";
  if (light.state === "minor") return "Degraded";
  if (light.state === "maintenance") return "Maintenance";
  return "See report";
}

function mountServices(detail) {
  const rows = $("light-rows");

  function show(id, name) {
    const r = reading("lights"), archive = reading("history");
    const light = array(r?.value).find(item => item?.id === id);
    const record = serviceHistory(id, Date.now(), archive);
    const state = currentState(light, Date.now());
    detail.show(name,
      el("p", {}, state === "Unavailable" ? missingCopy(r, "Current service report unavailable.") : light.words || state),
      el("p", {}, incidentSummary(record)),
      el("p", { class: "tb-meta" }, validTime(light?.at)
        ? `Last service report ${timeLabel(light.at, { date: true })}.` : "Service report time unavailable."),
      ...(record.items.length ? [el("ul", { class: "board-list" }, record.items.map(item => {
        const length = item.to - item.from;
        const elapsed = length < MIN ? "Under a minute" : duration(length);
        return el("li", {}, external(item.url, item.name || "Incident name unavailable"),
          el("p", { class: "tb-meta" },
            `${timeLabel(item.from, { date: true })} · ${elapsed}${item.ongoing ? " through the last check" : ""}`));
      }))] : []),
      light?.page || record.log?.page ? external(light?.page || record.log.page, "Official status page")
        : el("p", { class: "tb-meta" }, "Official status page unavailable."),
      sourceLine(archive && { ...archive, at: record.checked, value: record.log }, "Incident history"));
  }

  bind(["lights", "history"], () => {
    const r = reading("lights"), archive = reading("history"), now = Date.now();
    const reported = new Map(array(r?.value).filter(item => typeof item?.id === "string" && item.id)
      .map(item => [item.id, item]));
    const archived = Object.entries(archive?.value?.incidents || {}).filter(([, record]) => record?.name);
    const archiveNames = new Map(archived.map(([id, record]) => [id, record.name]));
    const ids = [...new Set([...reported.keys(), ...archiveNames.keys(), ...repairNames.keys()])].slice(0, 7);
    const entries = ids.map(id => ({
      id, name: reported.get(id)?.name || archiveNames.get(id) || repairNames.get(id) || "Service name unavailable",
      state: currentState(reported.get(id), now), record: serviceHistory(id, now, archive)
    }));
    const unnamed = 7 - entries.length;
    const problems = entries.filter(item => !["Working", "Unavailable"].includes(item.state));
    const unavailable = entries.filter(item => item.state === "Unavailable").map(item => item.name);
    if (unnamed) unavailable.push(`${number(unnamed)} ${unnamed === 1 ? "other service" : "other services"}`);
    const summary = !problems.length && !unavailable.length ? "All seven services working."
      : [
        problems.length ? `${list(problems.map(item => item.name))} ${problems.length === 1 ? "reports" : "report"} a service notice.` : "",
        unavailable.length ? `Reports unavailable for ${list(unavailable)}.` : ""
      ].filter(Boolean).join(" ");
    text($("light-summary"), missingCopy(r, summary));
    text($("light-from"), shortDate.format(now - 30 * DAY));

    const key = JSON.stringify([entries.map(({ id, name, state, record }) =>
      [id, name, state, record.log, record.checked, record.total.partial]), unnamed, Math.floor(now / (60 * MIN))]);
    replaceList(rows, key, () => [
      ...entries.map(({ id, name, state, record }) => {
        const unavailable = state === "Unavailable";
        const label = `${name} · ${state} · ${incidentSummary(record)}`;
        const stateCode = unavailable ? "missing" : reported.get(id)?.state;
        return el("li", {}, button([
          el("strong", {}, name), serviceStrip(record),
          el("span", {
            class: `board-light-state${unavailable ? " mind-light-state-missing" : ""}`, "data-state": stateCode
          }, state)
        ], () => show(id, name), {
          ...dialogButton, class: `board-list-button mind-light-row${unavailable ? " is-late" : ""}`,
          "aria-label": label, title: label
        }));
      }),
      ...Array.from({ length: unnamed }, () => el("li", {},
        el("span", { class: "mind-light-row board-list-button is-late" },
          el("span", {}, "Unlisted service"), el("span", { "aria-hidden": "true" }),
          el("span", { class: "board-light-state mind-light-state-missing" }, "Unavailable"))))
    ]);
    sources($("light-source"), [r, "Official status pages"], [archive, "Incident archive"]);
  }, true);
}

function mountChanges() {
  const rows = $("change-rows");
  bind(["history"], () => {
    const r = reading("history"), archive = r?.value;
    const changes = [
      ...array(archive?.rates).filter(item => item?.id || item?.short).map(item => ({ ...item, kind: "rate" })),
      ...array(archive?.arrivals).filter(item => item?.id || item?.short).map(item => ({ ...item, kind: "arrival" }))
    ].sort((a, b) => (validTime(b.t) ? b.t : 0) - (validTime(a.t) ? a.t : 0));
    const complete = Array.isArray(archive?.rates) && Array.isArray(archive?.arrivals);
    const since = validTime(archive?.since) ? fullDate.format(archive.since) : opening;
    const empty = complete
      ? missingCopy(r, late(r) ? "No changes in the last available record." : `No changes recorded since ${since}.`)
      : missingCopy(r, "The change record is unavailable.");
    replaceList(rows, JSON.stringify([changes, empty]), () => changes.length ? changes.map(item => {
      const kind = item.side === "in" ? "Reading" : item.side === "out" ? "Writing" : "Rate";
      const description = item.kind === "rate"
        ? `${kind} per million · ${readRate(item.from)} → ${readRate(item.to)}`
        : `Listed · ${score(item.score)} · ${readRate(item.in)} read / ${readRate(item.out)} write per million`;
      return el("li", {}, el("strong", {}, labelModel(item)), el("p", { class: "tb-meta" },
        `${validTime(item.t) ? fullDate.format(item.t) : "Date unavailable"} · ${description}`));
    }) : [el("li", {}, empty)]);
    rows.classList.toggle("is-late", late(r));
    sources($("change-source"), [r, "Change archive"]);
  }, true);
}

function mountIntelligenceWire() {
  mountWire("intelligence");
  // The shared list limits the phone and tablet views. The wall uses the same rows.
  const section = $("wire"), more = $("wire-wall-more");
  more.addEventListener("click", () => {
    const expanded = more.getAttribute("aria-expanded") !== "true";
    toggleRows(section, more, expanded);
    if (expanded) $("wire-rows").querySelector("li:nth-child(9) a")?.focus();
  });
  for (const id of ["wire-news", "wire-papers"]) {
    $(id).addEventListener("click", () => toggleRows(section, more, false));
  }
}

function mountMind() {
  startBoard("intelligence", {
    wide: [["models"], ["shelf", "lights", "wire"], ["reading-room", "arrivals", "changes", "watch-book"]],
    medium: [["reading-room", "arrivals", "changes", "wire"], ["shelf", "lights", "models", "watch-book"]],
    labels: ["Model directory", "Monthly comparison, services and the wire", "The dollar library, arrivals and changes"]
  }, { novels: $("reading-room"), strike: $("board-bell"), bells: $("board-bell") });

  const detail = sheet();
  const comparison = mountComparison(detail);
  mountModels(comparison);
  mountServices(detail);
  mountChanges();
  mountIntelligenceWire();
  window.__B__ = { desk, watch, furniture, choose: comparison.choose, setWork: comparison.setWork };
}

if (document.body.dataset.board === "intelligence") mountMind();
