// Shared board helpers.
//
// $(id) finds an element by ID. finite(value) checks for a finite number.
// array(value) returns an array or []. validTime(value) checks a millisecond
// timestamp. absent is the default unavailable label.
// text(node, value) updates a text label. button(label, action, attrs?) makes a
// native button. The label may contain text or nodes.
// enqueue(render) schedules a function once on the next visible frame.
// bind(keys, render, freshness?) schedules an initial render and later
// readings. Pass true to also refresh periodically and on return to the page.
// sources(node, ...[reading, label]) shows one source line. Put the primary
// reading first. All entries appear in the line's title and the methods sheet.
// replaceList(node, key, build) replaces children after focus leaves the list.
// sheet() returns { show(title, ...content), close() } for a modal sheet.
// updateSubject(key, value) sets or clears a query parameter in the current URL.
// startBoard(name, groups, highlights) mounts the shell and returns furniture
// controls. groups supplies wide and medium arrays of section IDs and wide
// column labels. highlights maps bulletin references to elements.
// mountWire(board) fills #wire-rows and #wire-source for that board.
// directory(mount, input, columns, options?) returns a function taking records
// with IDs. Columns supply { label, value(item), render(item), desc?, className? }.
// Options include fixed rows, paging, mobileLimit, match(item), select(item)
// and rank(item) for an initial sort without a corresponding column.
// surface(canvas, draw, { observe }?) returns a paint function. draw(ctx,
// width, height) receives CSS pixel dimensions. palette() returns the inks.
// line(ctx, color, x1, y1, x2, y2) draws a line. plotLabel(ctx, value, x, y,
// left, right, color) draws a label if it fits and returns whether it was drawn.
// scrub(canvas, readout, draw, describe) returns set(points, fallback, index?,
// preserve?). draw(ctx, width, height, points, index) returns [left, right].

import { desk, soft, waiting } from "./data.js";
import { watch } from "./watch.js";
import { FOUR, MIN, WATCHES, move, number } from "./sums.js";
import * as furniture from "./furniture.js";

const { age, coinQuote, el, external, sourceLine, missing, published, reading,
  timeLabel, readSetting, writeSetting } = furniture;

export const $ = id => document.getElementById(id);
export const finite = Number.isFinite;
export const array = value => Array.isArray(value) ? value : [];
export const validTime = value => finite(value) && value > 0 && value <= 8.64e15;
export const absent = "Unavailable";

export function text(node, value) {
  const copy = soft(String(value ?? ""));
  if (node.textContent !== copy) node.textContent = copy;
}

export function button(label, action, attrs = {}) {
  const node = el("button", { type: "button", ...attrs }, label);
  node.addEventListener("click", action);
  return node;
}

const tasks = new Set();
let frame = 0;

export function enqueue(task) {
  tasks.add(task);
  if (frame || document.hidden) return;
  frame = requestAnimationFrame(() => {
    frame = 0;
    if (document.hidden) return;
    const batch = [...tasks];
    tasks.clear();
    for (const run of batch) {
      try { run(); } catch (error) { console.error(error); }
    }
  });
}

document.addEventListener("visibilitychange", () => {
  document.body.toggleAttribute("data-board-hidden", document.hidden);
  if (document.hidden) {
    cancelAnimationFrame(frame);
    frame = 0;
  } else if (tasks.size) enqueue(tasks.values().next().value);
});

export function bind(keys, render, freshness = false) {
  const update = () => enqueue(render);
  for (const key of keys) desk.on(key, update);
  if (freshness) {
    setInterval(() => { if (!document.hidden) update(); }, 15_000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) update(); });
  }
  update();
}

const sourceRows = new Map();
let sourceTimer;

function updateAges() {
  if (document.hidden) return;
  const now = Date.now();
  for (const [node, row] of sourceRows) {
    if (node.isConnected) text(row.age, age(row.entries[0][0]?.at, now));
    else sourceRows.delete(node);
  }
}

export function sources(node, ...inputs) {
  if (!node || !inputs.length) return;
  const entries = inputs.map(([r, label]) => [r && { ...r }, label]);
  const [r] = entries[0];
  const name = r?.source || "Provider unavailable";
  const problem = entries.find(([item]) => item?.value == null && item?.trouble)?.[0].trouble;
  let row = sourceRows.get(node);
  if (!row && waiting() && !validTime(r?.at)) { node.replaceChildren(el("p", { class: "tb-source" }, "…")); return; }
  if (!row) {
    const who = el("span");
    const elapsed = el("span");
    const trouble = el("span");
    const line = el("p", { class: "tb-source board-source" }, who, " · ", elapsed, trouble);
    node.replaceChildren(line);
    row = { who, age: elapsed, trouble, line };
    sourceRows.set(node, row);
    who.addEventListener("focusout", () => enqueue(() => sources(node, ...row.entries)));
  }
  row.entries = entries;
  const linkKey = JSON.stringify([name, r?.url]);
  if (row.linkKey !== linkKey && !row.who.contains(document.activeElement)) {
    row.linkKey = linkKey;
    row.who.replaceChildren(external(r?.url, name));
  }
  text(row.age, age(r?.at));
  text(row.trouble, problem ? ` · ${problem}` : "");
  row.line.classList.toggle("tb-stale", r?.state === "late");
  row.line.title = entries.map(([item, label]) => [
    label, item?.source || "Provider unavailable",
    timeLabel(item?.at || 0, { date: true, seconds: true }),
    item?.value == null ? "Reading unavailable" : item?.state === "late" ? "Last available reading" : "",
    item?.trouble
  ].filter(Boolean).join(" · ")).join("\n");
  if (!sourceTimer) sourceTimer = setInterval(updateAges, 1000);
}

const pendingLists = new WeakMap();

export function replaceList(node, signature, build) {
  if (!pendingLists.has(node)) {
    node.addEventListener("focusout", () => enqueue(() => {
      const pending = pendingLists.get(node);
      if (pending) replaceList(node, ...pending);
    }));
  }
  if (node.dataset.signature === signature) {
    pendingLists.set(node, null);
    return;
  }
  if (node.contains(document.activeElement)) {
    pendingLists.set(node, [signature, build]);
    return;
  }
  pendingLists.set(node, null);
  node.replaceChildren(...build());
  node.dataset.signature = signature;
}

export function sheet() {
  const id = `board-sheet-${document.querySelectorAll(".board-sheet").length + 1}`;
  const heading = el("h2", { id, tabindex: "-1" });
  const body = el("div", { class: "tb-dialog-body" });
  const dialog = el("dialog", { class: "tb-dialog board-sheet", "aria-labelledby": id });
  dialog.append(el("header", { class: "tb-dialog-head" }, heading,
    button("Close", () => dialog.close())), body);
  document.body.append(dialog);
  let trigger;
  dialog.addEventListener("close", () => {
    if (document.activeElement === document.body && trigger?.isConnected) trigger.focus();
  });
  return {
    close: () => dialog.close(),
    show(title, ...content) {
      if (!dialog.open) trigger = document.activeElement;
      text(heading, title);
      body.replaceChildren(...content);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
      heading.focus({ preventScroll: true });
    }
  };
}

export function updateSubject(key, value) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(history.state, "", url);
}

const desktop = matchMedia("(min-width: 1201px)");
const tablet = matchMedia("(min-width: 768px)");

function arrange(groups) {
  const columns = ["board-first", "board-second", "board-third"].map($);
  const original = [...columns[0].children];
  let mode;
  function layout() {
    const next = desktop.matches ? "wide" : tablet.matches ? "medium" : "phone";
    if (mode === next) return;
    mode = next;
    const focus = document.activeElement;
    const section = focus?.closest(".board-instrument");
    const order = mode === "phone" ? [original] : groups[mode].map(ids => ids.map($).filter(Boolean));
    columns.forEach((column, i) => {
      const pieces = order[i] || [];
      for (const piece of pieces) column.append(piece);
      const scrolls = mode === "wide" && pieces.length > 0;
      column.tabIndex = scrolls ? 0 : -1;
      if (scrolls) {
        column.setAttribute("role", "region");
        column.setAttribute("aria-label", groups.labels[i]);
      } else {
        column.removeAttribute("role");
        column.removeAttribute("aria-label");
      }
    });
    if (section && focus.isConnected) focus.focus({ preventScroll: true });
  }
  function goToFragment() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    const target = $(id);
    if (target && $("main").contains(target)) target.scrollIntoView({ block: "start" });
  }
  layout();
  for (const media of [desktop, tablet]) media.addEventListener("change", () => enqueue(layout));
  window.addEventListener("hashchange", () => enqueue(goToFragment));
  if (location.hash) enqueue(goToFragment);
}

function localIndex(board) {
  let nav = document.querySelector(".board-index");
  if (!nav) {
    const entries = board === "blockchain"
      ? [["Price", "quote"], ["Clocks", "blocks"], ["Fees", "send"], ["Market", "market"]]
      : [["Dollar", "novels", "dollar", "library", "books", "reading"],
        ["Compare", "shelf", "compare", "bill"], ["Services", "lights"], ["Models", "models", "directory"]];
    const links = entries.flatMap(([label, ...ids]) => {
      const id = ids.find($);
      return id ? [el("a", { href: `#${id}` }, label)] : [];
    });
    if (!links.length) return;
    nav = el("nav", { class: "board-index", "aria-label": "On this board" }, links);
    document.querySelector(".board-heading").after(nav);
  }
  nav.addEventListener("click", event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest("a[href^='#']");
    const target = link && $(link.hash.slice(1));
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    if (location.hash === link.hash) target.scrollIntoView({ block: "start" });
  });
}

function bellLine(board, bell) {
  if (bell.strike?.text) return bell.strike.text;
  if (board === "intelligence") {
    const now = Date.now();
    const lights = array(reading("lights")?.value);
    if (lights.length === 7 && lights.every(light => light?.state === "none" &&
      validTime(light.at) && now - light.at <= 45 * MIN)) return "All seven services working.";
  }
  const nearest = bell.nearest?.text;
  if (typeof nearest === "string" && nearest.trim() && !/\b(?:NaN|Infinity)\b/.test(nearest)) {
    const priceWatch = nearest.match(/^(.+) has moved [+\u2212-]?[\d.]+% in a day\. The bell rings past ([\d.]+)%\.$/);
    if (priceWatch) {
      const [, name, limit] = priceWatch;
      const coin = FOUR.find(item => item.name === name);
      const quote = coin && coinQuote(coin.id);
      if (!finite(quote?.d1)) return `${name}'s 24-hour move is unavailable. ${quote?.trouble || ""}`.trim();
      const change = quote.d1 === 0 ? "unchanged" : `${quote.d1 < 0 ? "down" : "up"} ${move(Math.abs(quote.d1)).slice(1)}`;
      return `${name} ${change} in 24 hours. Bell at ${limit}%.`;
    }
    return nearest.replace(/The bell rings (at|past) /, "Bell at ");
  }
  return bell.missing?.length ? `Readings unavailable for ${bell.missing.join(", ")}.` : bell.text || "Watch unavailable.";
}

export function startBoard(board, groups, highlights = {}) {
  arrange(groups);
  localIndex(board);
  const oldState = $("bell-state");
  if (oldState) oldState.hidden = true;
  const nearBar = $("board-bell")?.querySelector(".board-near");
  if (nearBar) nearBar.hidden = true;
  const hours = $("hour-strips") || el("div", { id: "hour-strips" });
  hours.hidden = true;
  if (!hours.isConnected) document.querySelector(".board-header").append(hours);

  const controls = furniture.mount({
    board,
    bulletinPanel: $("board-bulletin"),
    highlight(ref) {
      for (const [key, node] of Object.entries(highlights)) node?.classList.toggle("is-highlighted", key === ref);
    }
  });
  const watchCommand = [...$("commands").children].find(node => node.textContent === "Watch book");
  if (watchCommand) {
    watchCommand.setAttribute("aria-label", "Watch book");
    text(watchCommand, "Watch");
  }

  const bellButton = $("board-bell");
  const bellCopy = $("bell-nearest");
  const book = sheet();
  const methods = sheet();
  const rules = Object.values(WATCHES).filter(rule => rule.board === board);
  const context = $("watch-context") || $("board-watch-context");
  const contextLink = context && button("", () => openBook(true), {
    class: "board-link-button", "aria-haspopup": "dialog", hidden: true
  });
  const contextNote = context && el("span");
  const visitKey = `last-board-visit-${board}`;
  let lastVisit = context ? readSetting(visitKey) : null;
  let leftAt = null;
  if (context) context.replaceChildren(contextNote, contextLink);

  const records = () => watch.book(board).filter(s => validTime(s?.t) && s.by !== "practice");
  const sinceLeaving = () => validTime(lastVisit) ? records().filter(s => s.t > lastVisit) : [];

  function paintBell() {
    const bell = watch.bell(board);
    if (bellButton) bellButton.dataset.state = bell.state;
    if (bellCopy) text(bellCopy, bellLine(board, bell));
    if (!context) return;
    context.hidden = !validTime(lastVisit);
    const strikes = sinceLeaving().length;
    contextLink.hidden = strikes === 0;
    contextNote.hidden = strikes > 0;
    if (strikes) text(contextLink, `${number(strikes)} ${strikes === 1 ? "ring" : "rings"} since you left`);
    else if (!context.hidden) text(contextNote, `No rings recorded since ${timeLabel(lastVisit)}.`);
  }

  function openBook(returnVisit = false) {
    const strikes = returnVisit ? sinceLeaving() : records().slice(0, 4);
    book.show("The watch book",
      el("p", {}, "One continuing event earns one strike."),
      el("h3", {}, returnVisit ? "Since you left" : "Recent strikes"),
      strikes.length ? el("ol", { class: "board-list" }, strikes.map(record =>
        el("li", {}, record.text || "Finding unavailable.", " ",
          el("small", {}, timeLabel(record.t, { date: true }))))) : el("p", {}, "No strikes recorded in this period."),
      button("See the evidence", () => { book.close(); controls.evidence(board); }));
  }

  $("board-methods")?.addEventListener("click", () => {
    const entries = [...sourceRows].filter(([node]) => node.isConnected).flatMap(([, row]) => row.entries);
    methods.show("How the bells work",
      el("p", {}, "One continuing event earns one strike."),
      el("dl", { class: "tb-facts" }, rules.flatMap(rule => [el("dt", {}, rule.title), el("dd", {}, rule.rule)])),
      button("How the bells sound", () => { methods.close(); controls.methods(); }),
      el("h3", {}, "Where the readings come from"),
      entries.length ? el("section", {}, entries.map(([r, label]) => sourceLine(r, label)))
        : el("p", {}, "Source details unavailable."));
  });
  bellButton?.addEventListener("click", () => controls.evidence(board, { preview: true }));
  $("open-board-book")?.addEventListener("click", () => openBook());

  if (context) {
    const leave = () => {
      leftAt ??= Date.now();
      writeSetting(visitKey, leftAt);
    };
    const returnToBoard = () => {
      if (leftAt != null) lastVisit = leftAt;
      leftAt = null;
      enqueue(paintBell);
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", returnToBoard);
    document.addEventListener("visibilitychange", () => document.hidden ? leave() : returnToBoard());
  }
  watch.on(() => enqueue(paintBell));
  watch.onStrike(strike => { if (strike.board === board && strike.by !== "practice") enqueue(paintBell); });
  bind(board === "blockchain" ? ["history", "coins", "live"] : ["history", "lights"], paintBell, true);
  return controls;
}

function canonical(url) {
  try {
    const address = new URL(url);
    if (!["http:", "https:"].includes(address.protocol)) return "";
    address.hash = "";
    for (const key of [...address.searchParams.keys()]) {
      if (/^(utm_|fbclid$|gclid$)/i.test(key)) address.searchParams.delete(key);
    }
    address.searchParams.sort();
    if (address.pathname.length > 1) address.pathname = address.pathname.replace(/\/+$/, "");
    return address.href;
  } catch { return ""; }
}

export function mountWire(board) {
  const list = $("wire-rows");
  let papers = false, expanded = false;
  const more = button("More", () => { expanded = !expanded; paint(); }, {
    class: "board-link-button board-wire-more", "aria-controls": list.id, "aria-expanded": "false", hidden: true
  });
  list.after(more);
  function paint() {
    const r = reading("wire");
    const items = array(r?.value?.[papers ? "papers" : board]).filter(item => item?.title)
      .sort((a, b) => (papers ? (b.votes || 0) - (a.votes || 0) : 0) || (b.t || 0) - (a.t || 0));
    const seen = new Set();
    const distinct = items.filter(item => {
      const key = canonical(item.url) || `${item.from}\n${item.title}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const canExpand = !desktop.matches && distinct.length > 8;
    const shown = canExpand && !expanded ? distinct.slice(0, 8) : distinct;
    more.hidden = !canExpand && document.activeElement !== more;
    more.setAttribute("aria-expanded", String(canExpand && expanded));
    text(more, expanded ? "Fewer" : "More");
    const signature = JSON.stringify([papers, r?.trouble, shown, new Date().toDateString()]);
    replaceList(list, signature, () => shown.length ? shown.map(item =>
      el("li", {}, external(item.url, item.title), el("p", { class: "tb-meta" },
        `${item.from || "Publisher unavailable"} · ${published(item.t)}`,
        papers ? finite(item.votes) ? ` · ${number(item.votes)} votes` : " · Vote count unavailable" : "")))
      : [el("li", {}, missing(r, papers ? "Ranked papers unavailable" : "Headlines unavailable"))]);
    list.classList.toggle("is-late", r?.state === "late");
    sources($("wire-source"), [r, "The wire"]);
  }
  more.addEventListener("blur", () => enqueue(paint));
  desktop.addEventListener("change", () => enqueue(paint));
  for (const [id, value] of [["wire-news", false], ["wire-papers", true]]) {
    $(id)?.addEventListener("click", () => {
      papers = value;
      expanded = false;
      $("wire-news")?.setAttribute("aria-pressed", String(!papers));
      $("wire-papers")?.setAttribute("aria-pressed", String(papers));
      paint();
    });
  }
  bind(["wire"], paint, true);
}

export function directory(mount, input, columns, options = {}) {
  const { pageSize = 0, rank, initial = rank ? -1 : 0, descending = false,
    pinnedNote, fixed = [], mobileLimit = 0, select, match } = options;
  const modelTable = document.body.dataset.board === "intelligence";
  const tableClass = options.className || (modelTable ? "board-model-table" : "");
  let data = [], query = "", order = initial, reverse = descending, page = 0, expanded = false;
  let deferred = false;
  const rows = new Map();
  const head = el("tr");
  const body = el("tbody", { id: mount.id ? `${mount.id}-rows` : null });
  const count = el("p", { class: "tb-meta" }, "Records unavailable.");
  const counter = el("span", { class: "board-ink" }, "Page 1");
  const previous = button("Previous", () => { page--; paint(); });
  const next = button("Next", () => { page++; paint(); });
  const more = button("More", () => { expanded = !expanded; paint(); }, {
    class: "board-link-button board-directory-more", "aria-expanded": "false",
    "aria-controls": body.id || null, hidden: true
  });
  const table = el("table", { class: `tb-table board-table ${tableClass}` }, el("thead", {}, head), body);
  const region = el("div", { class: "board-table-scroll", tabindex: tableClass ? null : "0",
    role: "region", "aria-label": options.label || "Directory" }, table);
  const note = pinnedNote && el("tr", {}, el("td", { colspan: columns.length, class: "board-pinned-note" }, pinnedNote));
  mount.append(region, count);
  if (mobileLimit) mount.append(more);
  if (pageSize) mount.append(el("div", { class: "board-pager" }, previous, counter, next));

  const headings = columns.map((col, i) => el("th", { scope: "col", class: col.className },
    button(col.label, () => {
      reverse = order === i ? !reverse : Boolean(col.desc);
      order = i;
      page = 0;
      paint();
    })));
  head.append(...headings);

  function row(item) {
    let entry = rows.get(item.id);
    if (!entry) {
      const cells = columns.map((col, i) => el(i ? "td" : "th", { scope: i ? null : "row", class: col.className }));
      const node = el("tr", { "data-selectable": Boolean(select) }, cells);
      entry = { node, cells, painted: [] };
      rows.set(item.id, entry);
      if (select) node.addEventListener("click", event => {
        if (!event.target.closest("button, a, input, select, textarea, summary")) select(entry.item);
      });
    }
    entry.item = item;
    const key = JSON.stringify(item);
    entry.cells.forEach((cell, i) => {
      if (entry.painted[i] === key) return;
      if (cell.contains(document.activeElement)) {
        deferred = true;
        return;
      }
      const content = columns[i].render(item) ?? absent;
      if (Array.isArray(content)) cell.replaceChildren(...content);
      else if (content instanceof Node) {
        if (!select || cell.childNodes.length !== 1 || !content.isEqualNode(cell.firstChild)) cell.replaceChildren(content);
      } else text(cell, content);
      entry.painted[i] = key;
    });
    return entry.node;
  }

  function paint() {
    if (document.hidden) { enqueue(paint); return; }
    deferred = false;
    const key = columns[order]?.value || rank;
    const ranks = data.filter(item => !fixed.some(pin => pin.id === item.id)).filter(item => {
      if (!query) return true;
      const label = match ? match(item) : item.name || item.short || item.id;
      return `${label ?? ""}${modelTable ? ` ${item.maker || ""}` : ""}`.toLowerCase().includes(query);
    }).sort((a, b) => {
      const x = key(a), y = key(b);
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      const delta = finite(x) && finite(y) ? x - y
        : String(x).localeCompare(String(y), "en", { numeric: true, sensitivity: "base" });
      return reverse ? -delta : delta;
    });
    const pins = fixed.map(pin => data.find(item => item.id === pin.id) || pin);
    const pages = pageSize ? Math.max(1, Math.ceil(ranks.length / pageSize)) : 1;
    page = Math.max(0, Math.min(pages - 1, page));
    const at = page * pageSize;
    const total = pins.length + ranks.length;
    const limited = mobileLimit && !tablet.matches && total > mobileLimit;
    const shown = pageSize ? ranks.slice(at, at + pageSize)
      : limited && !expanded ? ranks.slice(0, Math.max(0, mobileLimit - pins.length)) : ranks;
    const summary = !ranks.length ? query ? "No matches." : options.empty || "No additional records available."
      : pageSize ? `${number(at + 1)}–${number(at + shown.length)} of ${number(ranks.length)}`
      : `${number(total)} ${options.noun || "coins"}`;
    text(count, summary);
    text(counter, `Page ${number(page + 1)} of ${number(pages)}`);
    previous.disabled = page === 0;
    next.disabled = page === pages - 1;
    more.hidden = !limited && document.activeElement !== more;
    more.setAttribute("aria-expanded", String(Boolean(limited && expanded)));
    text(more, expanded ? "Fewer" : `All ${number(total)}`);

    headings.forEach((th, i) => {
      if (order === i) th.setAttribute("aria-sort", reverse ? "descending" : "ascending");
      else th.removeAttribute("aria-sort");
    });
    const desired = [...pins.map(row), ...(note ? [note] : []), ...shown.map(row)];
    if (body.contains(document.activeElement)) {
      deferred = true;
      return;
    }
    const keep = new Set(desired);
    for (const child of [...body.children]) if (!keep.has(child)) child.remove();
    desired.forEach((node, i) => {
      const current = body.children[i] || null;
      if (current !== node) body.insertBefore(node, current);
    });
    const ids = new Set([...data, ...fixed].map(item => item.id));
    for (const id of rows.keys()) if (!ids.has(id)) rows.delete(id);
  }

  input?.addEventListener("input", () => {
    query = input.value.trim().toLowerCase();
    page = 0;
    paint();
  });
  body.addEventListener("focusout", () => { if (deferred) enqueue(paint); });
  more.addEventListener("blur", () => enqueue(paint));
  if (mobileLimit) tablet.addEventListener("change", () => enqueue(paint));
  paint();
  return items => {
    if (data === items) return;
    data = array(items).filter(item => item?.id);
    paint();
  };
}

export function surface(canvas, draw, { observe = true } = {}) {
  const ctx = canvas.getContext("2d");
  function paint() {
    if (!ctx || document.hidden) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.font = "12px IBM Plex Mono, monospace";
    draw(ctx, width, height);
  }
  if (observe && typeof ResizeObserver === "function") new ResizeObserver(() => enqueue(paint)).observe(canvas);
  else if (observe) window.addEventListener("resize", () => enqueue(paint));
  return paint;
}

export function palette() {
  const style = getComputedStyle(document.body);
  return Object.fromEntries(["accent", "ink", "muted", "rule", "yellow", "paper"].map(name =>
    [name, style.getPropertyValue(`--${name}`).trim()]));
}

export function line(ctx, color, x1, y1, x2, y2) {
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function plotLabel(ctx, value, x, y, left, right, color) {
  const width = ctx.measureText(value).width;
  if (x < left || x + width > right) return false;
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  return true;
}

export function scrub(canvas, readout, draw, describe) {
  let points = [], index = -1, pointer = null, bounds = [0, 1];
  const paint = surface(canvas, (ctx, w, h) => {
    bounds = draw(ctx, w, h, points, index) || [0, w];
  });
  function select(i, fallback) {
    index = Math.max(-1, Math.min(points.length - 1, i));
    const value = index < 0 ? fallback : describe(points[index]);
    text(readout, value);
    canvas.setAttribute("aria-valuenow", String(index + 1));
    canvas.setAttribute("aria-valuetext", value);
    enqueue(paint);
  }
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "slider");
  canvas.setAttribute("aria-valuemin", "0");
  canvas.setAttribute("aria-valuemax", "0");
  canvas.setAttribute("aria-valuenow", "0");
  function pointAt(event) {
    if (!points.length) return;
    const share = (event.clientX - canvas.getBoundingClientRect().left - bounds[0]) / Math.max(1, bounds[1] - bounds[0]);
    const next = Math.max(0, Math.min(points.length - 1, Math.round(share * (points.length - 1))));
    if (index !== next) select(next);
  }
  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture?.(pointer);
    pointAt(event);
  });
  canvas.addEventListener("pointermove", event => { if (event.pointerId === pointer) pointAt(event); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, event => { if (event.pointerId === pointer) pointer = null; });
  }
  canvas.addEventListener("keydown", event => {
    if (!points.length || !["ArrowLeft", "ArrowDown", "ArrowRight", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? points.length - 1
      : Math.max(0, index + (["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 1));
    select(next);
  });
  return (items, fallback, initial = -1, preserve = false) => {
    const previous = index;
    points = items;
    canvas.setAttribute("aria-valuemax", String(items.length));
    canvas.setAttribute("aria-disabled", String(!items.length));
    select(preserve && previous >= 0 ? previous : initial, fallback);
  };
}
