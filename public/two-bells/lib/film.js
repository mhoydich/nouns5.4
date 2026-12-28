// film.js: the pictures behind the minute. White lines on a dark screen, each one drawn from the same readings as the words.
//
//   const film = screen(canvas); film.show("week", data); film.hold(9)
//
// A plate is a function (g, f) that draws one frame. f: { w, h, u, m, t, d }
//   u  one unit, so a phone and a television get the same drawing     m  the margin
//   t  seconds since this plate came up                               d  its data
import { MIN, novels, number, price } from "./sums.js";
import { percent, tidy } from "./minute.js";

export const NIGHT = "#101A23", PAPER = "#F4F5F1", DIM = "#9AA9B2", FAINT = "#33434F", BLUE = "#8FBCFA", PLUM = "#EBA6D6", YELLOW = "#FFD36A";
const MONO = "'IBM Plex Mono', ui-monospace, monospace", SANS = "'Public Sans', system-ui, sans-serif";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => 1 - (1 - clamp(x)) ** 3;
const TAU = Math.PI * 2;

const font = (g, size, face = SANS, weight = 400) => { g.font = `${weight} ${size}px ${face}`; };
function write(g, copy, x, y, { size, face = SANS, weight = 400, color = PAPER, align = "left", max = 0, least = 9 } = {}) {
  let s = size; font(g, s, face, weight);
  if (max) while (s > least && g.measureText(copy).width > max) { s -= 0.5; font(g, s, face, weight); }
  g.fillStyle = color; g.textAlign = align; g.textBaseline = "alphabetic"; g.fillText(copy, x, y); return g.measureText(copy).width;
}
function wrap(g, copy, max) { const out = []; let line = ""; for (const word of copy.split(" ")) { const next = line ? `${line} ${word}` : word; if (line && g.measureText(next).width > max) { out.push(line); line = word; } else line = next; } if (line) out.push(line); return out; }
const heading = (g, f, copy) => write(g, copy, f.m, f.m + 13 * f.u, { size: 14 * f.u, weight: 600, color: PAPER, max: f.w - 2 * f.m });

// ---------------------------------------------------------------- the clock. it opens the minute, and at the end it shows the one that went by
function clock(g, f) {
  const { w, h, u, m, t, d } = f, wide = w / h > 1.5, now = Date.now(), p = d.time(now), sec = p.second + (now % 1000) / 1000, R = Math.min(h - 2 * m - (wide ? 0 : 44 * u), w * (wide ? 0.46 : 0.6)) / 2 - 8 * u;
  const cx = w - m - R - 8 * u, cy = h - m - R - 6 * u, at = (turn, r) => [cx + Math.sin(turn * TAU) * r, cy - Math.cos(turn * TAU) * r];
  write(g, d.title, m, m + 32 * u, { size: 36 * u, weight: 600, max: w - 2 * m });
  d.lines.forEach((copy, i) => write(g, copy, m, m + (56 + i * 20) * u, { size: 14 * u, color: DIM, max: wide ? w - 3 * m - 2 * R : w * 0.42 }));
  const shown = ease(t / 0.9) * 60; g.strokeStyle = PAPER;
  for (let i = 0; i < shown; i++) { const big = i % 5 === 0, a = at(i / 60, R), b = at(i / 60, R - (big ? 15 : 7) * u); g.lineWidth = (big ? 3 : 1.25) * u; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  const hand = (turn, from, to, width, color) => { g.strokeStyle = color; g.lineWidth = width; g.lineCap = "round"; g.beginPath(); g.moveTo(...at(turn, from)); g.lineTo(...at(turn, to)); g.stroke(); g.lineCap = "butt"; };
  if (d.from) {                                                       // the part of the minute we have used
    const gone = Math.min(1, (d.until ? d.until - d.from : now - d.from) / 60e3) * (d.until ? ease(t / 1.6) : 1), start = d.time(d.from), a = (start.second + (d.from % 1000) / 1000) / 60 * TAU - Math.PI / 2;
    g.strokeStyle = YELLOW; g.lineWidth = 5 * u; g.beginPath(); g.arc(cx, cy, R + 7 * u, a, a + gone * TAU); g.stroke();
  }
  hand((p.hour % 12 + p.minute / 60) / 12, 0, R * 0.52, 7 * u, PAPER); hand((p.minute + sec / 60) / 60, 0, R * 0.78, 4.5 * u, PAPER); hand(sec / 60, -R * 0.16, R * 0.9, 1.75 * u, YELLOW);
  g.fillStyle = YELLOW; g.beginPath(); g.arc(cx, cy, 4.5 * u, 0, TAU); g.fill();
}

// ---------------------------------------------------------------- what the last bell was for
const art = {};
for (const name of ["bell-low", "bell-high"]) if (typeof Image !== "undefined") {                     // the desk's own bells, in chalk
  const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext("2d"); g.drawImage(i, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height); art[name] = c; };
  i.src = new URL(`../art/${name}.webp`, import.meta.url).href;
}
function bell(g, f) {
  const { w, h, u, m, t, d } = f, x = d.last; if (!x) return; const mind = x.board === "intelligence", color = mind ? PLUM : BLUE, pic = art[mind ? "bell-high" : "bell-low"], wide = w / h > 1.5;
  heading(g, f, `Rang at ${x.when}`);
  const bw = Math.min(w * (wide ? 0.3 : 0.36), (h - 130 * u) * 1.2), bh = pic ? bw * pic.height / pic.width : bw * 0.83, bx = w - m - bw / 2, by = h - m - bh, shake = t < 0.6 ? Math.sin(t * 62) * (0.6 - t) * 5 * u : 0;
  g.strokeStyle = color; g.lineWidth = 1.5 * u; for (let k = 0; k < 4; k++) { const r = (t * 120 - k * 22) * u; if (r <= 0 || t > 3) continue; g.globalAlpha = clamp(1 - t / 3) * (1 - k * 0.2); g.beginPath(); g.arc(bx, by + bh * 0.4, bw * 0.4 + r, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); } g.globalAlpha = 1;
  if (pic) g.drawImage(pic, bx - bw / 2 + shake, by, bw, bh);
  write(g, x.subject || (mind ? "Intelligence" : "Blockchain"), m, m + 52 * u, { size: 25 * u, weight: 600, color, max: w - 2 * m });
  const r = x.facts; if (x.kind === "rate" && Number.isFinite(r?.from) && Number.isFinite(r?.to)) {
    const was = short(r.from), p = ease((t - 0.7) / 0.6), y = m + 104 * u, ww = write(g, was, m, y, { size: 30 * u, face: MONO, color: DIM });
    g.fillStyle = PAPER; g.fillRect(m - 2 * u, y - 11 * u, (ww + 4 * u) * p, 2.5 * u);
    if (p > 0.3) { g.globalAlpha = p; write(g, short(r.to), m, y + 58 * u, { size: 52 * u, face: MONO, weight: 500 }); g.globalAlpha = 1; write(g, `to ${r.side === "in" ? "read" : "write"}`, m, y + 82 * u, { size: 13 * u, color: DIM }); write(g, "a million tokens", m, y + 99 * u, { size: 13 * u, color: DIM }); }
  } else { let size = 21 * u, lines; for (; ; size -= u) { font(g, size, SANS, 400); lines = wrap(g, x.text, w - 2 * m); if (size <= 13 * u || lines.length * size * 1.32 < by - m - 70 * u) break; } lines.forEach((line, i) => write(g, line, m, m + 84 * u + i * size * 1.32, { size })); }
}

// ---------------------------------------------------------------- Bitcoin's week, as a line
function week(g, f) {
  const { w, h, u, m, t, d } = f, p = d.points || [];
  heading(g, f, "Bitcoin, the past seven days");
  write(g, price(d.price), m, m + 62 * u, { size: 46 * u, face: MONO, weight: 500, max: w - 2 * m });
  if (Number.isFinite(d.d1)) write(g, `${d.d1 > 0 ? "up" : "down"} ${percent(d.d1)} in 24 hours`, m, m + 84 * u, { size: 14 * u, color: BLUE });
  if (p.length < 20) return;
  const top = m + 108 * u, bottom = h - 44 * u, lo = Math.min(...p), hi = Math.max(...p), X = i => m + i / (p.length - 1) * (w - 2 * m), Y = v => bottom - (v - lo) / (hi - lo || 1) * (bottom - top);
  const upto = ease(t / 2) * (p.length - 1), day = p.length - 1 - 24;
  g.lineWidth = 1; g.strokeStyle = FAINT; g.beginPath(); for (let k = 0; k <= 7; k++) { const x = X(p.length - 1 - k * 24); if (x < m - 1) break; g.moveTo(x, top - 4 * u); g.lineTo(x, bottom + 4 * u); } g.stroke();
  const draw = (a, b, color, width) => { if (b <= a) return; g.strokeStyle = color; g.lineWidth = width; g.lineJoin = "round"; g.beginPath(); g.moveTo(X(a), Y(p[a])); for (let i = a + 1; i <= Math.floor(b); i++) g.lineTo(X(i), Y(p[i])); const i = Math.floor(b), r = b - i; if (r && i + 1 < p.length) g.lineTo(X(b), Y(p[i] + (p[i + 1] - p[i]) * r)); g.stroke(); };
  draw(0, Math.min(upto, day), PAPER, 1.75 * u); draw(day, upto, BLUE, 3 * u);
  const i = Math.floor(upto), v = p[i] + ((p[i + 1] ?? p[i]) - p[i]) * (upto - i); g.fillStyle = upto > day ? BLUE : PAPER; g.beginPath(); g.arc(X(upto), Y(v), 4 * u, 0, TAU); g.fill();
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], today = d.weekday ?? 0;
  for (let k = 0; k < 7; k++) { const x = (X(p.length - 1 - k * 24) + X(Math.max(0, p.length - 1 - (k + 1) * 24))) / 2; write(g, k ? names[(today - k + 7) % 7] : "24 h", x, bottom + 20 * u, { size: 11 * u, face: MONO, color: k ? DIM : BLUE, align: "center" }); }
}

// ---------------------------------------------------------------- a year of days. the ones that moved further light up
function year(g, f) {
  const { w, h, u, m, t, d } = f, days = d.days || [];
  heading(g, { ...f, w: w - 60 * u }, "Days it moved further than now, up or down");
  const label = 34 * u, x0 = m + label, top = m + 34 * u, bottom = h - 22 * u;
  const months = [...new Set(days.map(x => x.day.slice(0, 7)))], cw = (w - m - x0) / 31, ch = (bottom - top) / Math.max(12, months.length), size = Math.min(cw, ch) * 0.74, shown = ease(t / 2.2) * days.length;
  let lit = 0;
  days.forEach((x, i) => {
    const col = +x.day.slice(8) - 1, row = months.indexOf(x.day.slice(0, 7)), cx = x0 + (col + 0.5) * cw, cy = top + (row + 0.5) * ch, on = i < shown && Math.abs(x.pct) > Math.abs(d.now);
    if (on) lit++;
    g.fillStyle = on ? PAPER : FAINT; g.fillRect(cx - Math.min(cw * 0.76, size * 1.5) / 2, cy - size / 2, Math.min(cw * 0.76, size * 1.5), size);
  });
  const NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  months.forEach((k, i) => write(g, NAMES[+k.slice(5) - 1], m, top + (i + 0.5) * ch + 4 * u, { size: Math.min(11 * u, ch * 0.8), face: MONO, color: DIM }));
  write(g, number(lit), w - m, m + 15 * u, { size: 22 * u, face: MONO, weight: 500, align: "right" });
}

// ---------------------------------------------------------------- where the coins went in a day, each one by its own letters
function board(g, f) {
  const { w, h, u, m, t, d } = f, list = [...(d.coins || [])].sort((a, b) => a.d1 - b.d1); if (!list.length) return;
  heading(g, f, "The past 24 hours, coin by coin");
  const far = [...list].sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1))[0], most = Math.max(1, Math.abs(far.d1)), step = most > 40 ? 20 : most > 16 ? 10 : most > 7 ? 5 : most > 3 ? 2 : 1;
  const mid = (m + 32 * u + h - 34 * u) / 2, tall = h - 84 * u, half = (w - 2 * m) / 2 - 24 * u, X = v => w / 2 + v / most * half;
  g.lineWidth = 1; for (let v = -Math.floor(most / step) * step; v <= most; v += step) { g.strokeStyle = v ? FAINT : DIM; g.beginPath(); g.moveTo(X(v), m + 32 * u); g.lineTo(X(v), h - 34 * u); g.stroke(); write(g, v ? `${v > 0 ? "+" : "−"}${Math.abs(v)}%` : "0", X(v), h - 18 * u, { size: 11 * u, face: MONO, color: DIM, align: "center" }); }
  const order = [...list].sort((a, b) => Math.abs(b.d1) - Math.abs(a.d1)); let size = 22 * u, row, spots;
  for (; ; size -= u) {                                                // as big as the letters can be without touching
    row = size * 1.5; font(g, size, MONO, 500); spots = []; const rows = Math.floor(tall / row);
    for (const c of order) { const half_w = g.measureText(c.sym).width / 2 + 4 * u, x = Math.min(w - half_w, Math.max(half_w, X(c.d1))); let r = 0; for (let k = 0; k < 80; k++) { r = k % 2 ? (k + 1) / 2 : -k / 2; if (!spots.some(p => p.r === r && Math.abs(p.x - x) < p.half_w + half_w)) break; } spots.push({ c, x, r, half_w }); }
    if (size <= 9 * u || Math.max(...spots.map(s => s.r)) - Math.min(...spots.map(s => s.r)) < rows) break;
  }
  spots.forEach((s, i) => { const p = ease((t - 0.25 - i * 0.03) / 0.9), x = w / 2 + (s.x - w / 2) * p; g.globalAlpha = clamp(p * 2); write(g, s.c.sym, x, mid + s.r * row + size * 0.35, { size, face: MONO, weight: 500, color: s.c === far ? YELLOW : ["BTC", "ETH", "SOL", "XTZ"].includes(s.c.sym) ? BLUE : PAPER, align: "center" }); });
  g.globalAlpha = 1;
}

// ---------------------------------------------------------------- blocks, landing while we talk
function lanes(g, f) {
  const { w, h, u, m, d } = f, now = Date.now(), from = d.from, span = Math.max(24e3, now - from + 1500), B = d.blocks?.() || {};
  heading(g, f, `Blocks made in the last ${Math.max(1, Math.round((now - from) / 1000))} seconds`);
  const rows = [["solana", "Solana"], ["tezos", "Tezos"], ["ethereum", "Ethereum"], ["bitcoin", "Bitcoin"]], x0 = m + 76 * u, x1 = w - m - 34 * u, top = m + 34 * u, gap = (h - top - 16 * u) / 4, X = at => x0 + (at - from) / span * (x1 - x0);
  g.strokeStyle = YELLOW; g.lineWidth = 1.5 * u; g.beginPath(); g.moveTo(X(now), top); g.lineTo(X(now), h - 16 * u); g.stroke();
  rows.forEach(([id, name], i) => {
    const y = top + (i + 0.5) * gap, b = B[id], seen = (b?.seen || []).filter(at => at >= from && at <= now), size = id === "solana" ? 2.2 * u : 12 * u;
    write(g, name, m, y + 5 * u, { size: 13 * u, weight: 600 });
    g.strokeStyle = FAINT; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y + 0.5); g.lineTo(X(now), y + 0.5); g.stroke();
    for (const at of seen) { const age = (now - at) / 1000, k = 1 + 0.7 * (1 - clamp(age / 0.5)); g.fillStyle = age < 0.5 ? YELLOW : PAPER; if (id === "solana") g.fillRect(X(at) - size / 2, y - 7 * u * k, size, 14 * u * k); else g.fillRect(X(at) - size * k / 2, y - size * k / 2, size * k, size * k); }
    write(g, String(d.landed?.(id) ?? seen.length), w - m, y + 6 * u, { size: 17 * u, face: MONO, weight: 500, align: "right", color: seen.length ? PAPER : DIM });
    if (id === "bitcoin" && !seen.length && b?.at) { const min = Math.max(0, Math.round((now - b.at) / MIN)); const copy = min < 1 ? "last one under a minute ago" : `last one ${min} ${min === 1 ? "minute" : "minutes"} ago`; font(g, 12 * u); g.fillStyle = NIGHT; g.fillRect(x0, y - 10 * u, g.measureText(copy).width + 8 * u, 20 * u); write(g, copy, x0 + 2 * u, y + 4 * u, { size: 12 * u, color: DIM }); }
  });
}

// ---------------------------------------------------------------- what a dollar reads, in books
function shelf(g, f) {
  const { w, h, u, m, t, d } = f, rows = [d.best, d.cheap].filter(Boolean); if (!rows.length) return;
  heading(g, f, "What a dollar reads, in novels");
  const each = novels(rows.at(-1)), width = w - 2 * m, tall = h - m * 2 - 118 * u;                // the bigger pile sets the size of a book
  let bw = 6 * u; while (bw > 1.2 && Math.ceil(each / Math.floor(width / bw)) * bw * 3 > tall) bw -= 0.1 * u;
  const bh = bw * 2.7, per = Math.floor(width / bw);
  let y = m + 40 * u;
  rows.forEach((x, k) => {
    const all = novels(x), n = all * ease((t - k * 1.1) / (k ? 1.8 : 0.8)), color = k ? PAPER : PLUM;
    write(g, x.short, m, y, { size: 15 * u, weight: 600, color, max: width * 0.72 }); write(g, all < 10 ? n.toFixed(1) : number(Math.round(n)), w - m, y + 1 * u, { size: 22 * u, face: MONO, weight: 500, align: "right", color });
    y += 9 * u; g.fillStyle = color;
    for (let i = 0; i < Math.ceil(n); i++) { const r = Math.floor(i / per), part = Math.min(1, n - i), hh = bh * (0.8 + 0.2 * ((i * 7919) % 11) / 10); g.fillRect(m + (i % per) * bw, y + (r + 1) * bw * 3 - hh, Math.max(0.8, bw * 0.72) * part, hh); }
    const shelves = Math.max(1, Math.ceil(all / per)); g.fillStyle = FAINT; for (let r = 0; r < shelves; r++) g.fillRect(m, y + (r + 1) * bw * 3, width, 1);
    y += shelves * bw * 3 + 34 * u;
  });
}

// ---------------------------------------------------------------- new models, newest first
function arrivals(g, f) {
  const { w, h, u, m, t, d } = f, list = d.models || [], day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  heading(g, f, d.fresh > 1 ? "New AI models, past seven days" : "The newest AI models");
  write(g, "To read, then write, a million tokens", m, m + 32 * u, { size: 12 * u, color: DIM, max: w - 2 * m });
  const top = m + 46 * u, row = Math.min(38 * u, (h - top - 12 * u) / Math.max(5, list.length));
  list.forEach((x, i) => {
    const p = clamp((t - 0.3 - i * 0.28) / 0.35); if (!p) return; const y = top + (i + 0.62) * row, right = `${short(x.in)} / ${short(x.out)}`;
    g.globalAlpha = p; g.fillStyle = FAINT; g.fillRect(m, top + i * row, w - 2 * m, 1);
    write(g, day[new Date(x.listed).getDay()], m, y, { size: 12 * u, face: MONO, color: i ? DIM : PLUM });
    const rw = write(g, right, w - m, y, { size: 13 * u, face: MONO, color: i ? PAPER : PLUM, align: "right" });
    write(g, x.short.slice(0, Math.ceil(p * x.short.length)), m + 38 * u, y, { size: 15 * u, weight: 600, color: i ? PAPER : PLUM, max: w - 2 * m - 48 * u - rw });
    g.globalAlpha = 1;
  });
}
const short = usd => usd === 0 ? "free" : usd < 0.995 ? `${+(usd * 100).toFixed(usd < 0.0995 ? 1 : 0)}¢` : `$${Number.isInteger(+usd.toFixed(2)) ? number(usd) : usd.toFixed(2)}`;

// ---------------------------------------------------------------- seven lamps
function lamps(g, f) {
  const { w, h, u, m, t, d } = f, list = d.lights || [], per = w / h > 1.5 ? list.length : 4, rows = Math.ceil(list.length / per);
  heading(g, f, "Is it working? What each service says");
  const top = m + 36 * u, ch = (h - top - 14 * u) / rows;
  list.forEach((l, i) => {
    const r = Math.floor(i / per), inRow = Math.min(per, list.length - r * per), cw = (w - 2 * m) / per, x = m + (i % per + 0.5 + (per - inRow) / 2) * cw, y = top + (r + 0.38) * ch, on = clamp((t - 0.3 - i * 0.2) / 0.25), good = l.state === "none", R = Math.min(18 * u, cw * 0.26);
    if (good && on) { const glow = g.createRadialGradient(x, y, 0, x, y, R * 2.6); glow.addColorStop(0, `rgba(255,211,106,${0.42 * on})`); glow.addColorStop(1, "rgba(255,211,106,0)"); g.fillStyle = glow; g.beginPath(); g.arc(x, y, R * 2.6, 0, TAU); g.fill(); }
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = good && on ? YELLOW : NIGHT; g.fill(); g.lineWidth = 1.75 * u; g.strokeStyle = on ? (good ? YELLOW : PAPER) : FAINT; g.stroke();
    if (!good && on) { g.beginPath(); g.moveTo(x - R * 0.6, y + R * 0.6); g.lineTo(x + R * 0.6, y - R * 0.6); g.stroke(); }
    write(g, l.name.replace(" Cloud AI", ""), x, y + R + 20 * u, { size: 12.5 * u, weight: 600, align: "center", max: cw - 4 * u, color: on ? PAPER : DIM });
    if (on) write(g, good ? "working" : { minor: "some trouble", major: "down", critical: "down", maintenance: "maintenance" }[l.state] || "trouble", x, y + R + 36 * u, { size: 11 * u, face: MONO, align: "center", max: cw - 2 * u, color: good ? DIM : PAPER });
  });
}

// ---------------------------------------------------------------- the wire, typed out
function wire(g, f) {
  const { w, h, u, m, t, d } = f, list = d.items || []; let y = m + 44 * u, left = Math.max(0, t - 0.2) * 36, size = 30 * u, set;
  heading(g, f, "New to read");
  for (; ; size -= u) { font(g, size, MONO); set = list.map(x => wrap(g, tidy(x.title), w - 2 * m)); if (size <= 11 * u || set.reduce((s, l) => s + l.length * size * 1.3 + 44 * u, 0) < h - y - 14 * u) break; }
  list.forEach((x, i) => {
    if (left <= 0) return; write(g, x.from, m, y, { size: 14 * u, weight: 600, color: i ? PLUM : BLUE }); y += 8 * u + size;
    for (const line of set[i]) { if (left <= 0) break; const part = line.slice(0, Math.floor(left)); font(g, size, MONO); g.fillStyle = PAPER; g.textAlign = "left"; g.fillText(part, m, y); if (part.length < line.length) g.fillRect(m + g.measureText(part).width + 2 * u, y - size * 0.75, size * 0.5, size * 0.9); left -= line.length; y += size * 1.3; }
    left -= 8; y += 36 * u - size;
  });
}

const PLATES = { clock, bell, week, year, board, lanes, shelf, arrivals, lamps, wire, close: clock };

export function screen(canvas, { calm = false } = {}) {
  const g = canvas.getContext("2d"); let plate = "", data = {}, began = 0, frozen = null, frame = 0;
  function paint() {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, globalThis.devicePixelRatio || 1); if (!w || !h) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const t = frozen ?? (performance.now() - began) / 1000, foot = h > 600 ? 26 : 15, u = Math.min(w / 390, (h - foot) / 278), m = 18 * u;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = 1; g.fillStyle = NIGHT; g.fillRect(0, 0, w, h);
    const wipe = calm || frozen != null ? 1 : clamp(t / 0.26);
    g.save(); if (wipe < 1) { g.beginPath(); g.rect(0, 0, w * wipe, h); g.clip(); }
    PLATES[plate]?.(g, { w, h: plate === "clock" || plate === "close" ? h : h - foot, u, m, t: calm ? 99 : t, d: data }); g.restore();
    if (wipe < 1) { g.fillStyle = PAPER; g.fillRect(w * wipe - 1, 0, 2, h); }
  }
  const loop = () => { paint(); frame = document.hidden ? 0 : requestAnimationFrame(loop); };
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !frame) loop(); });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(paint).observe(canvas);
  document.fonts?.ready?.then(paint);
  loop();
  return { show(name, d) { plate = name; data = d; began = performance.now(); frozen = null; }, hold(seconds) { frozen = seconds; paint(); }, get plate() { return plate; }, paint };
}

