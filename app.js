"use strict";

/* ============================================================
   ллуньСЕРДЕЧКО картинки — Telegram Mini App
   ============================================================ */

// ---------- Telegram WebApp ----------
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  try {
    tg.ready();
    tg.expand();
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
    if (tg.setHeaderColor) tg.setHeaderColor("#ffd6ef");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#ffd6ef");
  } catch (e) { /* ignore */ }
}

function isDarkColor(hex) {
  if (!hex || hex[0] !== "#") return true;
  let c = hex.slice(1);
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return true;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function applyTheme() {
  const body = document.body;
  body.classList.remove("dark", "light");
  if (!tg || !tg.themeParams || !tg.themeParams.bg_color) {
    body.classList.add("dark");
    return;
  }
  const p = tg.themeParams;
  body.classList.add(isDarkColor(p.bg_color) ? "dark" : "light");
}

applyTheme();

// ---------- Константы ----------
const FONT_STACK = '"Anton", "Impact", "Arial Black", "Arial", sans-serif';

const FONTS = {
  impact:     { label: "Impact",       weight: 400, css: '"Anton", "Impact", "Arial Black", sans-serif', load: '400 100px "Anton"' },
  arial:      { label: "Arial",        weight: 700, css: '"Arial Black", "Arial", "Helvetica", sans-serif', load: null },
  comic:      { label: "Comic",        weight: 700, css: '"Comic Neue", "Comic Sans MS", "Comic Sans", cursive', load: '700 100px "Comic Neue"' },
  bebas:      { label: "Bebas",        weight: 400, css: '"Bebas Neue", "Anton", sans-serif', load: '400 100px "Bebas Neue"' },
  oswald:     { label: "Oswald",       weight: 600, css: '"Oswald", "Anton", sans-serif', load: '600 100px "Oswald"' },
  roboto:     { label: "Roboto Cond",  weight: 700, css: '"Roboto Condensed", "Arial Narrow", sans-serif', load: '700 100px "Roboto Condensed"' },
  montserrat: { label: "Montserrat",   weight: 700, css: '"Montserrat", "Anton", sans-serif', load: '700 100px "Montserrat"' },
  lobster:    { label: "Lobster",      weight: 400, css: '"Lobster", "Anton", cursive', load: '400 100px "Lobster"' },
};

const SIZE_STEPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 23, 26, 30, 34, 38];
const STROKE_STEPS = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20];

const MAX_DIM = 1800;
const FORMAT_LONG_SIDE = 1600;

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- Платформа ----------
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const isMobile = isIOS || isAndroid;

// ---------- DOM ----------
const screens = {
  editor: $("screen-editor"),
};

const editorCanvas = $("editor-canvas");
const editorCtx = editorCanvas.getContext("2d");

// Фиксируем высоту приложения, чтобы клавиатура не сжимала фото
function lockAppHeight() {
  document.documentElement.style.setProperty("--app-h", window.innerHeight + "px");
}
lockAppHeight();
window.addEventListener("orientationchange", () => setTimeout(lockAppHeight, 300));
window.addEventListener("resize", () => {
  if (document.activeElement !== $("editor-text-input")) lockAppHeight();
});

// ---------- Состояние ----------
const editor = {
  image: null,
  imgVersion: 0,
  srcW: 0,
  srcH: 0,
  format: "original",
  fit: "crop",
  adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 },
  effects: { aberration: 0, jpeg: 0, negative: false },
  texts: [],
  selectedId: null,
  mode: null,        // null | text | adjust | format | effects | crop
  previewFrame: false,
  crop: null,
  dragging: false,
  dragStart: null,
  lastFont: "impact",
  lastFontSize: null,
  lastStroke: 0.12,
  lastAlign: "center",
  lastColor: "#ffffff",
  lastStrokeColor: "#000000",
  layers: [],
  activeLayer: -1,
  sliderBase: null,
  dragPrefix: null,
  placeholderPending: false,
  stretchPreview: null,
  formatBefore: "original",
  pendingFormat: [],
  lastFormatAction: null,
  textSession: null,
  lastTapId: null,
  lastTapTime: 0,
  compareOriginal: false,
  animeMode: false,
  animeCategory: null,
  animeNext: null,
  animePreloading: false,
  animeToken: 0,
  natureMode: false,
  natureCategory: null,
  natureNext: null,
  natureToken: 0,
  catMode: false,
  catCategory: null,
  catNext: null,
  catToken: 0,
};

let uid = 1;
let longPressTimer = null;
function newText(text) {
  return {
    id: uid++, text: text, x: 0.5, y: 0.5,
    fontSize: 0.16, stroke: 0.12, font: "impact",
    align: "center", color: "#ffffff", strokeColor: "#000000"
  };
}

// ---------- Слои (последовательные операции) ----------
function layerLabel(op) {
  if (!op) return "Слой";
  if (op.type === "text") return "Текст";
  if (op.type === "adjust") return "Коррекция";
  if (op.type === "effects") return "Эффекты";
  if (op.type === "stretch") return "Растяжение";
  if (op.type === "crop") return "Обрезка";
  if (op.type === "rotate") return "Поворот";
  if (op.type === "flip") return "Отражение";
  if (op.type === "format") return "Формат";
  return "Пустой слой";
}

function syncLayerLimitUI() {
  const full = editor.layers.length >= 8;
  ["btn-editor-edit-text", "btn-editor-effects", "btn-editor-adjust", "btn-editor-format", "btn-editor-add-text"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.disabled = full;
    el.classList.toggle("disabled", full);
  });
  const bf = $("layers-butterfly");
  if (bf) bf.classList.toggle("hidden", !full);

  const ins = $("btn-layer-insert");
  if (ins) {
    ins.disabled = full;
    ins.classList.toggle("disabled", full);
  }
  const del = $("btn-layer-delete");
  if (del) {
    const empty = editor.layers.length === 0 || editor.activeLayer === -2;
    del.disabled = empty;
    del.classList.toggle("disabled", empty);
  }
}

function addLayer(op) {
  const keep = (editor.activeLayer >= 0 && editor.activeLayer < editor.layers.length - 1)
    ? editor.activeLayer + 1
    : editor.layers.length;
  editor.layers = editor.layers.slice(0, keep);
  editor.layers.push(op);
  if (editor.layers.length > 8) editor.layers.shift();
  editor.activeLayer = editor.layers.length - 1;
  editor.sliderBase = null;
  editor.dragPrefix = null;
  const ids = new Set();
  editor.layers.forEach((l) => {
    if (l.type === "text" && l.textIds) l.textIds.forEach((id) => ids.add(id));
  });
  editor.texts = editor.texts.filter((t) => ids.has(t.id));
  syncLayerLimitUI();
  updateAnimeRoll();
  updateDims();
}

function hasPendingAdjust() {
  const a = editor.adjust;
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0 || a.warmth !== 0 || a.grain !== 0;
}

function hasPendingEffects() {
  const f = editor.effects;
  return f.aberration !== 0 || f.jpeg !== 0 || !!f.negative;
}

function applyAdjustTo(ctx, W, H, params) {
  const saved = editor.adjust;
  editor.adjust = {
    brightness: params.brightness || 0,
    contrast: params.contrast || 0,
    saturation: params.saturation || 0,
    warmth: params.warmth || 0,
    grain: params.grain || 0,
  };
  if (editor.adjust.brightness || editor.adjust.contrast || editor.adjust.saturation) {
    applyPixelAdjustToCtx(ctx, W, H);
  }
  applyWarmth(ctx, W, H);
  applyGrain(ctx, W, H);
  editor.adjust = saved;
}

function applyEffectsTo(ctx, W, H, params) {
  const saved = editor.effects;
  editor.effects = {
    aberration: params.aberration || 0,
    jpeg: params.jpeg || 0,
    negative: !!params.negative,
  };
  applySurfaceEffects(ctx, W, H);
  editor.effects = saved;
}

function stretchComposite(cv, fmt) {
  if (fmt === "original" || fmt === "free") return cv;
  const parts = fmt.split(":");
  const ratio = Number(parts[0]) / Number(parts[1]);
  const W = cv.width;
  const H = cv.height;
  let nw, nh;
  if (W / H > ratio) { nw = W; nh = Math.max(1, Math.round(W / ratio)); }
  else { nh = H; nw = Math.max(1, Math.round(H * ratio)); }
  const c = document.createElement("canvas");
  c.width = nw;
  c.height = nh;
  c.getContext("2d").drawImage(cv, 0, 0, nw, nh);
  return c;
}

function cropComposite(cv, rect) {
  const sx = Math.round(rect.x * cv.width);
  const sy = Math.round(rect.y * cv.height);
  const sw = Math.max(1, Math.round(rect.w * cv.width));
  const sh = Math.max(1, Math.round(rect.h * cv.height));
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  c.getContext("2d").drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
  return c;
}

const WORK_MAX = 1280;
const DRAG_MAX = 600;

function copyCanvas(cv) {
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  c.getContext("2d").drawImage(cv, 0, 0);
  return c;
}

function rotateComposite(cv, deg) {
  const swap = Math.abs(deg) % 180 === 90;
  const c = document.createElement("canvas");
  c.width = swap ? cv.height : cv.width;
  c.height = swap ? cv.width : cv.height;
  const ctx = c.getContext("2d");
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
  return c;
}

function flipComposite(cv) {
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  const ctx = c.getContext("2d");
  ctx.translate(cv.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(cv, 0, 0);
  return c;
}

function applyOpToCanvas(cv, op) {
  const ctx = cv.getContext("2d");
  if (op.type === "text") {
    const ids = op.textIds || [];
    for (let i = 0; i < ids.length; i++) {
      const t = editor.texts.find((x) => x.id === ids[i]);
      if (t) renderText(ctx, t, cv.width, cv.height);
    }
    return cv;
  }
  if (op.type === "adjust") {
    applyAdjustTo(ctx, cv.width, cv.height, op.params);
    return cv;
  }
  if (op.type === "effects") {
    applyEffectsTo(ctx, cv.width, cv.height, op.params);
    return cv;
  }
  if (op.type === "stretch") {
    return stretchComposite(cv, op.format);
  }
  if (op.type === "crop") {
    return cropComposite(cv, op.rect);
  }
  if (op.type === "rotate") {
    return rotateComposite(cv, op.deg || 90);
  }
  if (op.type === "flip") {
    return flipComposite(cv);
  }
  if (op.type === "format") {
    for (let i = 0; i < op.ops.length; i++) cv = applyOpToCanvas(cv, op.ops[i]);
    return cv;
  }
  return cv;
}

function buildComposite(limit, capOverride, skipHeavy, onlyFormat) {
  const srcW = editor.image.naturalWidth || editor.image.width;
  const srcH = editor.image.naturalHeight || editor.image.height;
  const cap = Math.min(1, (capOverride || WORK_MAX) / Math.max(srcW, srcH));
  const iw = Math.max(1, Math.round(srcW * cap));
  const ih = Math.max(1, Math.round(srcH * cap));
  let cv = document.createElement("canvas");
  cv.width = iw;
  cv.height = ih;
  let ctx = cv.getContext("2d");
  ctx.drawImage(editor.image, 0, 0, iw, ih);

  const end = limit == null ? editor.layers.length - 1 : limit;
  for (let i = 0; i <= end && i < editor.layers.length; i++) {
    const op = editor.layers[i];
    if (onlyFormat && ["text", "adjust", "effects", "empty"].indexOf(op.type) !== -1) continue;
    if (skipHeavy && (op.type === "adjust" || op.type === "effects")) continue;
    cv = applyOpToCanvas(cv, op);
  }

  ctx = cv.getContext("2d");
  if (!onlyFormat && editor.mode === "adjust" && hasPendingAdjust()) {
    applyAdjustTo(ctx, cv.width, cv.height, editor.adjust);
  }
  if (!onlyFormat && editor.mode === "effects" && hasPendingEffects()) {
    applyEffectsTo(ctx, cv.width, cv.height, editor.effects);
  }
  for (let i = 0; i < editor.pendingFormat.length; i++) {
    cv = applyOpToCanvas(cv, editor.pendingFormat[i]);
  }
  return cv;
}

function previewLimit() {
  if (editor.activeLayer === -2) return -1;
  if (editor.activeLayer >= 0 && editor.activeLayer < editor.layers.length) return editor.activeLayer;
  return editor.layers.length - 1;
}

function renderLayersUI() {
  const wrap = $("layer-squares");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (let i = 0; i < 9; i++) {
    const d = document.createElement("div");
    d.className = "layer-square";
    if (i === 0) {
      d.classList.add("filled");
      d.classList.add("base");
      if (editor.activeLayer === -2) d.classList.add("current");
      d.addEventListener("click", () => {
        editor.activeLayer = -2;
        renderEditor();
        renderLayersUI();
      });
    } else {
      const opIndex = i - 1;
      if (opIndex < editor.layers.length) d.classList.add("filled");
      if (editor.activeLayer === opIndex && opIndex < editor.layers.length) d.classList.add("current");
      d.addEventListener("click", () => {
        if (opIndex >= editor.layers.length) return;
        editor.activeLayer = opIndex;
        renderEditor();
        renderLayersUI();
      });
    }
    wrap.appendChild(d);
  }
  const name = $("layer-name");
  if (name) {
    if (editor.activeLayer === -2) {
      name.textContent = "Фон";
    } else if (editor.activeLayer >= 0 && editor.layers[editor.activeLayer]) {
      name.textContent = "Слой " + (editor.activeLayer + 1) + " — " + layerLabel(editor.layers[editor.activeLayer]);
    } else {
      name.textContent = "Фон";
    }
  }
  syncLayerLimitUI();
}

// ---------- Навигация ----------
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}

document.querySelectorAll("[data-nav]").forEach((btn) => {
  btn.addEventListener("click", () => showScreen(btn.dataset.nav));
});

// ---------- Каваий-украшение верхней полосы ----------
const DEFAULT_TEXT = "ТЕКСТИК<3";

const BRANDS = ["llun1", "llunlane", "llunone"];

const DECOR = [
  "かわいい", "ねこ", "ハート", "さくら", "ラブ", "ちび", "ゆめ", "ほし",
  "すごい", "だいすき", "きらきら", "にゃー", "モエ", "ぴえん", "わくわく",
  ":3", "uwu", "owo", ">_<", "^_^", "x3", ";3", "=^.^=",
  "(´｡• ᵕ •｡`)", "(っ˘ω˘ς)", "(๑˃ᴗ˂)ﻭ", "(˶ᵔ ᵕ ᵔ˶)", "(=^･ω･^=)",
  "♥", "♡", "✧", "☆", "❀", "✿", "♬", "☾"
];

function makeDecorLine() {
  const n = 16 + Math.floor(Math.random() * 8);
  const parts = [];
  for (let i = 0; i < n; i++) {
    if (Math.random() < 0.08) {
      parts.push(BRANDS[Math.floor(Math.random() * BRANDS.length)]);
    } else {
      parts.push(DECOR[Math.floor(Math.random() * DECOR.length)]);
    }
  }
  if (!parts.some((x) => BRANDS.indexOf(x) !== -1)) {
    parts[Math.floor(Math.random() * parts.length)] = BRANDS[Math.floor(Math.random() * BRANDS.length)];
  }
  return parts.join(" ");
}

const marquees = [];
function startMarquee(el) {
  if (!el) return;
  marquees.push({ el: el, x: 0, last: performance.now() });
}
function marqueeTick(now) {
  for (let i = 0; i < marquees.length; i++) {
    const m = marquees[i];
    const dt = Math.min(50, now - m.last);
    m.last = now;
    const copy = m.el.scrollWidth / 4;
    if (copy > 1) {
      m.x += (copy / 9000) * dt;
      if (m.x >= copy) m.x -= copy;
      m.el.style.transform = "translateX(" + (-m.x) + "px)";
    }
  }
  requestAnimationFrame(marqueeTick);
}

function randomizeTopbar() {
  const title = $("topbar-decor");
  const track = $("decor-track");
  if (!title || !track) return;
  const lineTop = makeDecorLine();
  track.textContent = [lineTop, lineTop, lineTop, lineTop].join("   ") + "   ";
  title.classList.add("animating");
  const bottom = $("decor-track-bottom");
  if (bottom) {
    const lineBottom = makeDecorLine();
    bottom.textContent = [lineBottom, lineBottom, lineBottom, lineBottom].join("   ") + "   ";
  }
}

// ---------- Текст ----------
function fontOf(item) {
  const f = FONTS[item.font] || FONTS.impact;
  return { weight: f.weight, css: f.css };
}

function renderText(ctx, item, W, H) {
  const f = fontOf(item);
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  const cx = item.x * W;
  const totalH = lines.length * lineH;
  const startY = item.y * H - totalH / 2;

  ctx.save();
  ctx.font = `${f.weight} ${fontSize}px ${f.css}`;
  ctx.textAlign = item.align || "center";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(fontSize * item.stroke, 0);
  ctx.strokeStyle = item.strokeColor || "#000000";
  ctx.fillStyle = item.color || "#ffffff";
  lines.forEach((line, i) => {
    const y = startY + i * lineH;
    if (item.stroke > 0) ctx.strokeText(line, cx, y);
    ctx.fillText(line, cx, y);
  });
  ctx.restore();
}

function textMetrics(ctx, item, W, H) {
  const f = fontOf(item);
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  let maxW = 0;
  ctx.save();
  ctx.font = `${f.weight} ${fontSize}px ${f.css}`;
  lines.forEach((l) => { maxW = Math.max(maxW, ctx.measureText(l).width); });
  ctx.restore();
  const w = maxW;
  const h = lines.length * lineH;
  const cy = item.y * H;
  const align = item.align || "center";
  const left = align === "left" ? item.x * W : (align === "right" ? item.x * W - w : item.x * W - w / 2);
  return { cx: item.x * W, cy: cy, w: w, h: h, left: left, top: cy - h / 2 + fontSize * 0.07, fontSize, lineH, lines };
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  words.forEach((word) => {
    const test = cur ? cur + " " + word : word;
    if (ctx.measureText(test).width <= maxWidth || !cur) cur = test;
    else { lines.push(cur); cur = word; }
  });
  if (cur) lines.push(cur);
  return lines.length ? lines : [];
}

// ---------- Коррекция ----------
function hasPixelAdjust() {
  const a = editor.adjust;
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0;
}

function applyPixelAdjustToCtx(ctx, W, H) {
  const a = editor.adjust;
  const bright = a.brightness * 255;
  const contrast = a.contrast >= 0 ? 1 + a.contrast * 2 : 1 + a.contrast;
  const sat = a.saturation >= 0 ? 1 + a.saturation * 3 : 1 + a.saturation;

  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = (d[i] - 128) * contrast + 128 + bright;
    let g = (d[i + 1] - 128) * contrast + 128 + bright;
    let b = (d[i + 2] - 128) * contrast + 128 + bright;

    if (sat !== 1) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * sat;
      g = gray + (g - gray) * sat;
      b = gray + (b - gray) * sat;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(imgData, 0, 0);
}

// ---------- Эффекты поверх картинки и текста ----------
function pixelateCtx(ctx, W, H, block) {
  if (block <= 1) return;
  const tw = Math.max(1, Math.floor(W / block));
  const th = Math.max(1, Math.floor(H / block));
  const tmp = document.createElement("canvas");
  tmp.width = tw;
  tmp.height = th;
  const t = tmp.getContext("2d");
  t.imageSmoothingEnabled = false;
  t.drawImage(ctx.canvas, 0, 0, tw, th);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(tmp, 0, 0, W, H);
  ctx.restore();
}

function applyAberration(ctx, W, H, pixels) {
  const off = Math.max(1, Math.round(pixels));
  const src = ctx.getImageData(0, 0, W, H);
  const out = ctx.createImageData(W, H);
  const s = src.data;
  const o = out.data;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const i = (row + x) * 4;
      const rx = Math.min(W - 1, x + off);
      const bx = Math.max(0, x - off);
      o[i] = s[(row + rx) * 4];
      o[i + 1] = s[i + 1];
      o[i + 2] = s[(row + bx) * 4 + 2];
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

function applySurfaceEffects(ctx, W, H) {
  const fx = editor.effects;
  if (!(fx.aberration > 0 || fx.jpeg > 0 || fx.negative)) return;

  if (fx.jpeg > 0) {
    pixelateCtx(ctx, W, H, 1 + Math.round((fx.jpeg / 100) * 24));
  }

  if (fx.negative || fx.jpeg > 0) {
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const levels = fx.jpeg > 0 ? Math.max(2, Math.round(16 - (fx.jpeg / 100) * 14)) : 256;
    const step = levels > 1 ? 255 / (levels - 1) : 255;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      if (fx.negative) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      if (levels < 256) {
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }
      d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  if (fx.aberration > 0) {
    applyAberration(ctx, W, H, (fx.aberration / 100) * 30);
  }
}

// ---------- Базовое изображение ----------
let noiseCanvas = null;
function getNoiseCanvas() {
  if (noiseCanvas) return noiseCanvas;
  const n = 160;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d");
  const data = x.createImageData(n, n);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = 128 + (Math.random() * 2 - 1) * 127;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  x.putImageData(data, 0, 0);
  noiseCanvas = c;
  return c;
}

function applyWarmth(ctx, W, H) {
  const w = editor.adjust.warmth;
  if (!w) return;
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = Math.min(0.55, Math.abs(w) * 0.55);
  ctx.fillStyle = w > 0 ? "#ff7a00" : "#2f6bff";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function applyGrain(ctx, W, H) {
  const g = editor.adjust.grain;
  if (!g) return;
  const pattern = ctx.createPattern(getNoiseCanvas(), "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = Math.min(0.75, g * 0.75);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

let baseCache = { key: "", canvas: null };

function drawImageBase(x, W, H) {
  x.drawImage(editor.image, 0, 0, W, H);
}

function getBaseCanvas(W, H) {
  const a = editor.adjust;
  const key = [editor.imgVersion, W, H, editor.format,
    a.brightness, a.contrast, a.saturation].join("|");
  if (baseCache.key === key && baseCache.canvas) return baseCache.canvas;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  drawImageBase(x, W, H);
  if (hasPixelAdjust()) applyPixelAdjustToCtx(x, W, H);

  baseCache = { key: key, canvas: c };
  return c;
}

function drawBaseImage(ctx, W, H) {
  ctx.drawImage(getBaseCanvas(W, H), 0, 0);
}

// ---------- Демотиватор как инструмент ----------
// ---------- Рендер ----------
function drawTextSelection(W, H) {
  if (editor.selectedId == null) return;
  const sel = editor.texts.find((t) => t.id === editor.selectedId);
  if (!sel) return;
  const limit = previewLimit();
  const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(sel.id) !== -1);

  let m;
  let M;
  if (li >= 0 && li <= limit) {
    const info = stageInfo(li, limit);
    m = textMetrics(editorCtx, sel, info.W, info.H);
    M = info.M;
  } else {
    m = textMetrics(editorCtx, sel, W, H);
    M = matIdentity();
  }
  const pad = sel.fontSize * (li >= 0 && li <= limit ? stageInfo(li, limit).H : H) * 0.1 + 6;
  const pts = [
    [m.left - pad, m.top - pad],
    [m.left + m.w + pad, m.top - pad],
    [m.left + m.w + pad, m.top + m.h + pad],
    [m.left - pad, m.top + m.h + pad],
  ].map((pt) => matApply(M, pt[0], pt[1]));

  editorCtx.save();
  editorCtx.strokeStyle = "#ff9ad0";
  editorCtx.globalAlpha = 0.95;
  editorCtx.lineWidth = 2;
  editorCtx.setLineDash([7, 5]);
  editorCtx.beginPath();
  editorCtx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) editorCtx.lineTo(pts[i][0], pts[i][1]);
  editorCtx.closePath();
  editorCtx.stroke();
  editorCtx.restore();
}

function renderEditorCore() {
  if (!editor.image) return;

  if (editor.compareOriginal) {
    const cv = buildComposite(editor.layers.length - 1, WORK_MAX, false, true);
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  // Быстрый путь: перетаскивание текста — рисуем кэш префикса + двигаемый текст,
  // не пересобирая тяжёлые слои на каждом кадре.
  if (editor.mode === "format-crop" && editor.crop) {
    renderCrop();
    return;
  }

  if (editor.mode === "format-stretch" && editor.stretchPreview) {
    let cv = buildComposite();
    cv = stretchComposite(cv, editor.stretchPreview);
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.dragging) {
    const limit = (editor.activeLayer >= 0 && editor.activeLayer < editor.layers.length)
      ? editor.activeLayer
      : editor.layers.length - 1;
    const cv = buildComposite(limit, WORK_MAX, true);
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    drawTextSelection(cv.width, cv.height);
    return;
  }

  // Быстрый путь: ползунки коррекции/эффектов — один раз собранный стек + превью.
  if ((editor.mode === "adjust" || editor.mode === "effects") && editor.sliderBase) {
    const cv = copyCanvas(editor.sliderBase);
    const ctx = cv.getContext("2d");
    if (editor.mode === "adjust" && hasPendingAdjust()) {
      applyAdjustTo(ctx, cv.width, cv.height, editor.adjust);
    }
    if (editor.mode === "effects" && hasPendingEffects()) {
      applyEffectsTo(ctx, cv.width, cv.height, editor.effects);
    }
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  const limit = previewLimit();
  const cv = buildComposite(limit);

  editorCanvas.width = cv.width;
  editorCanvas.height = cv.height;
  editorCtx.clearRect(0, 0, cv.width, cv.height);
  editorCtx.drawImage(cv, 0, 0);

  if (editor.mode === "format" && editor.previewFrame) {
    drawFormatFrame(editorCtx, cv.width, cv.height);
  }

  drawTextSelection(cv.width, cv.height);
}

function updateDims() {
  const el = $("topbar-dims");
  if (!el) return;
  if (!editor.image) {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  el.textContent = editorCanvas.width + "×" + editorCanvas.height;
}

function renderEditor() {
  renderEditorCore();
  updateDims();
}

let renderPending = false;
function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    renderEditor();
  });
}

function applyFormat() {
  renderEditor();
}

// ---------- UI ----------
function toggle(id, show) {
  const el = $(id);
  if (el) el.classList.toggle("hidden", !show);
}

function updateAnimeRoll() {
  const roll = $("btn-anime-roll");
  const rep = $("btn-replace-photo");
  if (!roll || !rep) return;
  const active = !!(editor.animeMode || editor.natureMode || editor.catMode);
  roll.classList.toggle("hidden", !active);
  rep.classList.toggle("hidden", active);
  const label = $("roll-label");
  const bf = $("roll-butterfly");
  if (active) {
    if (label) label.textContent = "ролл";
    if (bf) bf.classList.toggle("hidden", editor.layers.length > 0);
  } else if (bf) {
    bf.classList.add("hidden");
  }
}

function syncEditorUI() {
  const has = !!editor.image;
  const m = editor.mode;
  toggle("editor-panel", has && m !== "text");
  toggle("editor-main", has && !m);
  toggle("editor-adjust", has && m === "adjust");
  toggle("editor-format", has && m === "format");
  toggle("format-stretch-panel", has && m === "format-stretch");
  toggle("format-crop-panel", has && m === "format-crop");
  toggle("editor-effects", has && m === "effects");
  toggle("editor-layers", has && m === "layers");
  toggle("editor-crop", has && m === "crop");
  toggle("text-toolbar", has && m === "text");
  toggle("editor-row-save", has && !m);
  toggle("bottom-bar", !has);
  $("editor-empty").classList.toggle("hidden", has);
  editorCanvas.classList.toggle("hidden", !has);
  toggle("btn-back", has);
  updateAnimeRoll();
  updateDims();
}

function syncAdjustUI() {
  $("adj-brightness").value = Math.round(editor.adjust.brightness * 100);
  $("adj-contrast").value = Math.round(editor.adjust.contrast * 100);
  $("adj-saturation").value = Math.round(editor.adjust.saturation * 100);
  $("adj-warmth").value = Math.round(editor.adjust.warmth * 50);
  $("adj-grain").value = Math.round(editor.adjust.grain * 100);
}

function syncFormatUI() {
  document.querySelectorAll("#format-stretch-chips .chip, #format-crop-chips .chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.format === editor.format);
  });
}

function syncEffectsUI() {
  const fx = editor.effects;
  $("fx-aberration").value = Math.round(fx.aberration);
  $("fx-jpeg").value = Math.round(fx.jpeg);
  $("btn-fx-negative").classList.toggle("active", !!fx.negative);
}

function buildTicks(el, count) {
  if (!el) return;
  el.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    el.appendChild(s);
  }
}

function indexFor(valuePct, steps) {
  let best = 0;
  let bestDiff = Infinity;
  steps.forEach((s, i) => {
    const d = Math.abs(s - valuePct);
    if (d < bestDiff) { bestDiff = d; best = i; }
  });
  return best;
}

function syncSizeUI(fontSize) {
  $("editor-size").value = indexFor(fontSize * 100, SIZE_STEPS);
}

function syncStrokeUI(stroke) {
  $("editor-stroke").value = indexFor(stroke * 100, STROKE_STEPS);
}

// ---------- Загрузка фото ----------
function loadImageIntoEditor(file, animeCat, natureCat, catCat) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    const scale = Math.min(1, MAX_DIM / Math.max(w, h));
    editor.srcW = Math.max(1, Math.round(w * scale));
    editor.srcH = Math.max(1, Math.round(h * scale));
    editor.image = img;
    editor.imgVersion++;
    editor.format = "original";
    editor.fit = "crop";
    editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
    editor.effects = { aberration: 0, jpeg: 0, negative: false };
    editor.texts = [];
    editor.layers = [];
    editor.activeLayer = -1;
    editor.textSession = null;
    editor.animeMode = false;
    editor.animeCategory = null;
    editor.animeNext = null;
    editor.animeToken++;
    editor.natureMode = false;
    editor.natureCategory = null;
    editor.natureNext = null;
    editor.natureToken++;
    editor.catMode = false;
    editor.catCategory = null;
    editor.catNext = null;
    editor.catToken++;
    if (animeCat) {
      editor.animeMode = true;
      editor.animeCategory = animeCat;
    } else if (natureCat) {
      editor.natureMode = true;
      editor.natureCategory = natureCat;
    } else if (catCat) {
      editor.catMode = true;
      editor.catCategory = catCat;
    }
    editor.sliderBase = null;
    editor.dragPrefix = null;
    editor.selectedId = null;
    editor.mode = null;
    editor.crop = null;
    syncAdjustUI();
    syncFormatUI();
    syncEffectsUI();
    applyFormat();
    syncEditorUI();
    syncLayerLimitUI();
    if (animeCat) preloadNextAnime();
    else if (natureCat) preloadNextNature();
    else if (catCat) preloadNextCat();
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

$("file-editor").addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) loadImageIntoEditor(f);
  e.target.value = "";
});

// ---------- Текстовые слои ----------
function computeDefaultSize(fontKey) {
  const W = editor.srcW || 800;
  const H = editor.srcH || 800;
  const f = FONTS[fontKey] || FONTS.impact;
  const probe = 100;
  editorCtx.save();
  editorCtx.font = `${f.weight} ${probe}px ${f.css}`;
  const w = editorCtx.measureText("W".repeat(20)).width || probe * 10;
  editorCtx.restore();
  const sizeAbs = probe * ((W * 0.88) / w);
  return clamp(sizeAbs / H, 0.03, 0.45);
}

function createText(text) {
  const t = newText(text);
  t.font = editor.lastFont || "impact";
  t.fontSize = editor.lastFontSize != null ? editor.lastFontSize : computeDefaultSize(t.font);
  t.stroke = editor.lastStroke != null ? editor.lastStroke : 0.12;
  t.align = editor.lastAlign || "center";
  t.color = editor.lastColor || "#ffffff";
  t.strokeColor = editor.lastStrokeColor || "#000000";
  return t;
}

function syncTextStyleUI(t) {
  const align = t.align || "center";
  $("btn-align-left").classList.toggle("active", align === "left");
  $("btn-align-center").classList.toggle("active", align === "center");
  $("btn-align-right").classList.toggle("active", align === "right");
  $("editor-color").value = t.color || "#ffffff";
  $("editor-stroke-color").value = t.strokeColor || "#000000";
}

function selectText(id, focusInput) {
  editor.selectedId = id;
  editor.mode = "text";
  const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(id) !== -1);
  editor.textSession = li >= 0 ? editor.layers[li] : null;
  const t = editor.texts.find((x) => x.id === id);
  if (t) {
    $("editor-text-input").value = t.text;
    $("editor-font").value = t.font || "impact";
    syncSizeUI(t.fontSize);
    syncStrokeUI(t.stroke);
    syncTextStyleUI(t);
    editor.lastFont = t.font || "impact";
    editor.lastFontSize = t.fontSize;
    editor.lastStroke = t.stroke;
    editor.lastAlign = t.align || "center";
    editor.lastColor = t.color || "#ffffff";
    editor.lastStrokeColor = t.strokeColor || "#000000";
  }
  syncEditorUI();
  renderEditor();
  if (focusInput) textInputEl.focus();
}

function startTextSession(t) {
  const layer = { type: "text", textIds: [t.id] };
  editor.textSession = layer;
  addLayer(layer);
}

function addTextToSession(t) {
  const s = editor.textSession;
  if (s && editor.layers.indexOf(s) !== -1) {
    s.textIds.push(t.id);
    editor.activeLayer = editor.layers.indexOf(s);
  } else {
    startTextSession(t);
  }
}

$("btn-editor-edit-text").addEventListener("click", () => {
  const t = createText(DEFAULT_TEXT);
  editor.texts.push(t);
  startTextSession(t);
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id, false);
});

$("btn-editor-type").addEventListener("click", () => {
  const hint = $("type-butterfly");
  if (hint) hint.remove();

  const t = editor.texts.find((x) => x.id === editor.selectedId);
  openTextEditor(t);
});

$("btn-editor-add-text").addEventListener("click", () => {
  const t = createText(DEFAULT_TEXT);
  editor.texts.push(t);
  addTextToSession(t);
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id, false);
});

$("editor-text-input").addEventListener("input", (e) => {
  let value = e.target.value;
  if (editor.placeholderPending) {
    editor.placeholderPending = false;
    if (value !== DEFAULT_TEXT) {
      if (value.indexOf(DEFAULT_TEXT) === 0) value = value.slice(DEFAULT_TEXT.length);
      else if (value.lastIndexOf(DEFAULT_TEXT) === value.length - DEFAULT_TEXT.length) {
        value = value.slice(0, value.length - DEFAULT_TEXT.length);
      } else if (DEFAULT_TEXT.indexOf(value) === 0) value = "";
      else value = value.replace(DEFAULT_TEXT, "");
      e.target.value = value;
    }
  }
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.text = value; scheduleRender(); }
});

function setTextAlign(a) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.align = a;
  editor.lastAlign = a;
  syncTextStyleUI(t);
  renderEditor();
}

$("btn-align-left").addEventListener("click", () => setTextAlign("left"));
$("btn-align-center").addEventListener("click", () => setTextAlign("center"));
$("btn-align-right").addEventListener("click", () => setTextAlign("right"));

function onTextColor(e) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.color = e.target.value;
  editor.lastColor = e.target.value;
  renderEditor();
}
function onStrokeColor(e) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.strokeColor = e.target.value;
  editor.lastStrokeColor = e.target.value;
  renderEditor();
}
$("editor-color").addEventListener("input", onTextColor);
$("editor-color").addEventListener("change", onTextColor);
$("editor-stroke-color").addEventListener("input", onStrokeColor);
$("editor-stroke-color").addEventListener("change", onStrokeColor);

$("editor-font").addEventListener("change", async (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.font = e.target.value;
  editor.lastFont = t.font;
  const f = FONTS[t.font];
  if (f && f.load) {
    try { await document.fonts.load(f.load); } catch (err) { /* ignore */ }
  }
  renderEditor();
});

$("editor-size").addEventListener("input", (e) => {
  const idx = Number(e.target.value);
  const fontSize = SIZE_STEPS[idx] / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.fontSize = fontSize; renderEditor(); }
  editor.lastFontSize = fontSize;
});

$("editor-stroke").addEventListener("input", (e) => {
  const idx = Number(e.target.value);
  const stroke = STROKE_STEPS[idx] / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.stroke = stroke; renderEditor(); }
  editor.lastStroke = stroke;
});

$("btn-editor-text-back").addEventListener("click", () => {
  editor.textSession = null;
  $("editor-text-input").blur();
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-editor-delete").addEventListener("click", () => {
  const id = editor.selectedId;
  editor.texts = editor.texts.filter((x) => x.id !== id);
  editor.layers.forEach((l) => {
    if (l.type === "text" && l.textIds) l.textIds = l.textIds.filter((x) => x !== id);
  });
  editor.layers = editor.layers.filter((l) => !(l.type === "text" && (!l.textIds || l.textIds.length === 0)));
  if (editor.textSession && editor.layers.indexOf(editor.textSession) === -1) editor.textSession = null;
  editor.activeLayer = editor.layers.length - 1;
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

// ---------- Коррекция ----------
$("btn-editor-adjust").addEventListener("click", () => {
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  editor.sliderBase = buildComposite();
  editor.mode = "adjust";
  syncAdjustUI();
  syncEditorUI();
  renderEditor();
});

$("adj-brightness").addEventListener("input", (e) => {
  editor.adjust.brightness = Number(e.target.value) / 100;
  scheduleRender();
});
$("adj-contrast").addEventListener("input", (e) => {
  editor.adjust.contrast = Number(e.target.value) / 100;
  scheduleRender();
});
$("adj-saturation").addEventListener("input", (e) => {
  editor.adjust.saturation = Number(e.target.value) / 100;
  scheduleRender();
});
$("adj-warmth").addEventListener("input", (e) => {
  editor.adjust.warmth = Number(e.target.value) / 50;
  scheduleRender();
});
$("adj-grain").addEventListener("input", (e) => {
  editor.adjust.grain = Number(e.target.value) / 100;
  scheduleRender();
});

$("btn-adjust-reset").addEventListener("click", () => {
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  syncAdjustUI();
  renderEditor();
});

$("btn-adjust-done").addEventListener("click", () => {
  if (hasPendingAdjust()) {
    addLayer({ type: "adjust", params: Object.assign({}, editor.adjust) });
    editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
    syncAdjustUI();
  }
  editor.sliderBase = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

// ---------- Формат ----------
function enterFormatCrop() {
  const base = buildComposite();
  editor.mode = "format-crop";
  editorCanvas.width = base.width;
  editorCanvas.height = base.height;
  editor.crop = {
    rect: initialCropRect(base.width, base.height, null),
    ratio: null,
    action: null,
    startRect: null,
    startPoint: null,
    base: base,
  };
  syncFormatUI();
  syncEditorUI();
  renderCrop();
}

function commitFormatAndExit() {
  if (editor.pendingFormat.length) {
    addLayer({ type: "format", ops: editor.pendingFormat.slice() });
    editor.pendingFormat = [];
  }
  editor.mode = null;
  editor.activeLayer = editor.layers.length - 1;
  editor.previewFrame = false;
  editor.stretchPreview = null;
  editor.crop = null;
  editor.lastFormatAction = null;
  syncEditorUI();
  renderEditor();
}

$("btn-editor-format").addEventListener("click", () => {
  editor.mode = "format";
  editor.previewFrame = false;
  editor.stretchPreview = null;
  editor.pendingFormat = [];
  editor.lastFormatAction = null;
  syncFormatUI();
  syncEditorUI();
  renderEditor();
});

function bindFormatChips(selector) {
  document.querySelectorAll(selector + " .chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const fmt = chip.dataset.format;
      editor.format = fmt;
      syncFormatUI();
      if (editor.mode === "format-stretch") {
        editor.stretchPreview = fmt;
        renderEditor();
      } else if (editor.mode === "format-crop" && editor.crop) {
        let ratio = null;
        if (fmt === "original") ratio = editor.crop.base.width / editor.crop.base.height;
        else if (fmt !== "free") {
          const parts = fmt.split(":");
          ratio = Number(parts[0]) / Number(parts[1]);
        }
        editor.crop.ratio = ratio;
        editor.crop.rect = initialCropRect(editor.crop.base.width, editor.crop.base.height, ratio);
        renderCrop();
      }
    });
  });
}
bindFormatChips("#format-stretch-chips");
bindFormatChips("#format-crop-chips");

$("btn-format-stretch").addEventListener("click", () => {
  if (editor.pendingFormat.length && editor.lastFormatAction === "stretch") {
    commitFormatAndExit();
    return;
  }
  editor.mode = "format-stretch";
  editor.formatBefore = editor.format;
  editor.stretchPreview = null;
  editor.lastFormatAction = "stretch";
  syncFormatUI();
  syncEditorUI();
  renderEditor();
});

$("btn-stretch-apply").addEventListener("click", () => {
  const fmt = editor.stretchPreview || editor.format;
  if (fmt && fmt !== "original" && fmt !== "free") {
    editor.pendingFormat.push({ type: "stretch", format: fmt });
  }
  editor.stretchPreview = null;
  commitFormatAndExit();
});

$("btn-stretch-cancel").addEventListener("click", () => {
  editor.format = editor.formatBefore || "original";
  editor.stretchPreview = null;
  editor.mode = "format";
  syncFormatUI();
  syncEditorUI();
  renderEditor();
});

$("btn-format-crop").addEventListener("click", () => {
  if (editor.pendingFormat.length && editor.lastFormatAction === "crop") {
    commitFormatAndExit();
    return;
  }
  editor.formatBefore = editor.format;
  editor.lastFormatAction = "crop";
  enterFormatCrop();
});

$("btn-crop-cancel2").addEventListener("click", () => {
  editor.format = editor.formatBefore || "original";
  editor.mode = "format";
  editor.crop = null;
  syncFormatUI();
  syncEditorUI();
  renderEditor();
});

$("btn-crop-apply2").addEventListener("click", () => {
  const r = editor.crop.rect;
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  editor.pendingFormat.push({
    type: "crop",
    rect: { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H },
  });
  editor.crop = null;
  commitFormatAndExit();
});

$("btn-format-rotate-left").addEventListener("click", () => {
  editor.pendingFormat.push({ type: "rotate", deg: -90 });
  renderEditor();
});
$("btn-format-rotate-right").addEventListener("click", () => {
  editor.pendingFormat.push({ type: "rotate", deg: 90 });
  renderEditor();
});
$("btn-format-flip").addEventListener("click", () => {
  editor.pendingFormat.push({ type: "flip" });
  renderEditor();
});

$("btn-format-done").addEventListener("click", () => {
  commitFormatAndExit();
});

// ---------- Слои UI ----------
$("btn-editor-layers").addEventListener("click", () => {
  editor.mode = "layers";
  editor.activeLayer = editor.layers.length ? editor.layers.length - 1 : -2;
  syncEditorUI();
  syncLayerLimitUI();
  renderLayersUI();
  renderEditor();
});

$("btn-layers-done").addEventListener("click", () => {
  editor.mode = null;
  editor.activeLayer = editor.layers.length ? editor.layers.length - 1 : -2;
  syncEditorUI();
  renderEditor();
});

$("btn-layer-delete").addEventListener("click", () => {
  if (editor.activeLayer === -2) return;
  if (editor.activeLayer < 0 || editor.activeLayer >= editor.layers.length) return;
  const op = editor.layers[editor.activeLayer];
  if (op && op.type === "text") {
    const ids = op.textIds || [];
    editor.texts = editor.texts.filter((t) => ids.indexOf(t.id) === -1);
    if (editor.textSession === op) editor.textSession = null;
  }
  editor.layers.splice(editor.activeLayer, 1);
  editor.activeLayer = editor.layers.length - 1;
  editor.sliderBase = null;
  editor.dragPrefix = null;
  syncLayerLimitUI();
  renderEditor();
  renderLayersUI();
});

$("btn-layer-insert").addEventListener("click", () => {
  if (!editor.image) return;
  if (editor.layers.length >= 8) return;
  const at = editor.activeLayer >= 0 ? editor.activeLayer + 1 : 0;
  editor.layers.splice(at, 0, { type: "empty" });
  editor.activeLayer = at;
  editor.sliderBase = null;
  editor.dragPrefix = null;
  syncLayerLimitUI();
  renderLayersUI();
});

// ---------- Эффекты ----------
$("btn-editor-effects").addEventListener("click", () => {
  editor.effects = { aberration: 0, jpeg: 0, negative: false };
  editor.sliderBase = buildComposite();
  editor.mode = "effects";
  syncEffectsUI();
  syncEditorUI();
  renderEditor();
});

$("fx-aberration").addEventListener("input", (e) => {
  editor.effects.aberration = Number(e.target.value);
  scheduleRender();
});
$("fx-jpeg").addEventListener("input", (e) => {
  editor.effects.jpeg = Number(e.target.value);
  scheduleRender();
});
$("btn-fx-negative").addEventListener("click", () => {
  editor.effects.negative = !editor.effects.negative;
  syncEffectsUI();
  scheduleRender();
});
$("btn-fx-reset").addEventListener("click", () => {
  editor.effects = { aberration: 0, jpeg: 0, negative: false };
  syncEffectsUI();
  renderEditor();
});
$("btn-fx-done").addEventListener("click", () => {
  if (hasPendingEffects()) {
    addLayer({ type: "effects", params: Object.assign({}, editor.effects) });
    editor.effects = { aberration: 0, jpeg: 0, negative: false };
    syncEffectsUI();
  }
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

// ---------- Кадрирование ----------
function initialCropRect(W, H, ratio) {
  if (!ratio) {
    const m = Math.min(W, H) * 0.06;
    return { x: m, y: m, w: W - 2 * m, h: H - 2 * m };
  }
  let w = W;
  let h = W / ratio;
  if (h > H) { h = H; w = H * ratio; }
  return { x: (W - w) / 2, y: (H - h) / 2, w: w, h: h };
}

function buildCropBase(W, H) {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  x.drawImage(editor.image, 0, 0, W, H);
  if (hasPixelAdjust()) applyPixelAdjustToCtx(x, W, H);
  return c;
}

function enterCropMode() {
  if (!editor.image) return;
  const base = buildComposite();
  editor.mode = "crop";
  editorCanvas.width = base.width;
  editorCanvas.height = base.height;

  let ratio = null;
  if (editor.format === "original") {
    ratio = base.width / base.height;
  } else if (editor.format !== "free") {
    const parts = editor.format.split(":");
    ratio = Number(parts[0]) / Number(parts[1]);
  }

  editor.crop = {
    rect: initialCropRect(base.width, base.height, ratio),
    ratio: ratio,
    action: null,
    startRect: null,
    startPoint: null,
    base: base,
  };
  syncEditorUI();
  renderCrop();
}

function formatRatioFor(fmt, W, H) {
  if (fmt === "free") return null;
  if (fmt === "original") return W / H;
  const parts = fmt.split(":");
  return Number(parts[0]) / Number(parts[1]);
}

function drawFormatFrame(ctx, W, H) {
  const ratio = formatRatioFor(editor.format, W, H);
  const r = initialCropRect(W, H, ratio);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.fill("evenodd");
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, W * 0.0025);
  ctx.setLineDash([10, 6]);
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.restore();
}

function renderCrop() {
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  const ctx = editorCtx;
  ctx.clearRect(0, 0, W, H);
  if (editor.crop && editor.crop.base) ctx.drawImage(editor.crop.base, 0, 0);

  const r = editor.crop.rect;
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.55)";
  ctx.beginPath();
  ctx.rect(0, 0, W, H);
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.fill("evenodd");

  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = Math.max(2, W * 0.0025);
  ctx.strokeRect(r.x, r.y, r.w, r.h);

  ctx.strokeStyle = "rgba(255,255,255,0.25)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(r.x + (r.w * i) / 3, r.y); ctx.lineTo(r.x + (r.w * i) / 3, r.y + r.h); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(r.x, r.y + (r.h * i) / 3); ctx.lineTo(r.x + r.w, r.y + (r.h * i) / 3); ctx.stroke();
  }

  const hs = Math.max(14, W * 0.017);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].forEach((pt) => {
    ctx.fillRect(pt[0] - hs / 2, pt[1] - hs / 2, hs, hs);
  });
  ctx.restore();
  updateDims();
}

function handleCropDown(e) {
  lockVerticalSwipe(true);
  editorCanvas.setPointerCapture(e.pointerId);
  const p = canvasPoint(e);
  const r = editor.crop.rect;
  const scale = editorCanvas.width / editorCanvas.getBoundingClientRect().width;
  const near = 24 * scale;
  let action = null;
  if (Math.abs(p.x - r.x) <= near && Math.abs(p.y - r.y) <= near) action = "nw";
  else if (Math.abs(p.x - (r.x + r.w)) <= near && Math.abs(p.y - r.y) <= near) action = "ne";
  else if (Math.abs(p.x - r.x) <= near && Math.abs(p.y - (r.y + r.h)) <= near) action = "sw";
  else if (Math.abs(p.x - (r.x + r.w)) <= near && Math.abs(p.y - (r.y + r.h)) <= near) action = "se";
  else if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) action = "move";
  if (!action) return;

  editor.crop.action = action;
  editor.crop.startRect = { x: r.x, y: r.y, w: r.w, h: r.h };
  editor.crop.startPoint = { x: p.x, y: p.y };
}

function handleCropMove(e) {
  if (!editor.crop || !editor.crop.action) return;
  const p = canvasPoint(e);
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  const s = editor.crop.startRect;
  const sp = editor.crop.startPoint;
  const dx = p.x - sp.x;
  const dy = p.y - sp.y;
  const minSize = Math.max(40, W * 0.05);

  let x = s.x;
  let y = s.y;
  let w = s.w;
  let h = s.h;
  const a = editor.crop.action;
  const ratio = editor.crop.ratio;

  if (a === "move") {
    x = clamp(s.x + dx, 0, W - s.w);
    y = clamp(s.y + dy, 0, H - s.h);
  } else if (ratio) {
    let nw;
    if (a.indexOf("e") !== -1) nw = s.w + dx; else nw = s.w - dx;
    nw = clamp(nw, minSize, W);
    let nh = nw / ratio;
    if (nh > H) { nh = H; nw = nh * ratio; }
    x = a.indexOf("e") !== -1 ? s.x : s.x + s.w - nw;
    y = a.indexOf("s") !== -1 ? s.y : s.y + s.h - nh;
    x = clamp(x, 0, W - nw);
    y = clamp(y, 0, H - nh);
    w = nw;
    h = nh;
  } else {
    if (a.indexOf("w") !== -1) { x = clamp(s.x + dx, 0, s.x + s.w - minSize); w = s.x + s.w - x; }
    if (a.indexOf("e") !== -1) { w = clamp(s.w + dx, minSize, W - s.x); }
    if (a.indexOf("n") !== -1) { y = clamp(s.y + dy, 0, s.y + s.h - minSize); h = s.y + s.h - y; }
    if (a.indexOf("s") !== -1) { h = clamp(s.h + dy, minSize, H - s.y); }
  }

  editor.crop.rect = { x: x, y: y, w: w, h: h };
  renderCrop();
}

function applyCrop() {
  const r = editor.crop.rect;
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  addLayer({
    type: "crop",
    rect: { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H },
  });
  editor.mode = null;
  editor.crop = null;
  editor.format = "original";
  editor.fit = "crop";
  syncFormatUI();
  syncEditorUI();
  renderEditor();
}

$("btn-crop-apply").addEventListener("click", applyCrop);
$("btn-crop-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.crop = null;
  syncEditorUI();
  renderEditor();
});

// ---------- Перетаскивание ----------
function canvasPoint(e) {
  const rect = editorCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (editorCanvas.width / rect.width),
    y: (e.clientY - rect.top) * (editorCanvas.height / rect.height),
  };
}

function matIdentity() { return [1, 0, 0, 1, 0, 0]; }
function matMul(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}
function matTranslate(tx, ty) { return [1, 0, 0, 1, tx, ty]; }
function matScale(sx, sy) { return [sx, 0, 0, sy, 0, 0]; }
function matRotate(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return [c, s, -s, c, 0, 0];
}
function matApply(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}
function matInvert(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return matIdentity();
  const id = 1 / det;
  return [
    m[3] * id, -m[1] * id, -m[2] * id, m[0] * id,
    (m[2] * m[5] - m[3] * m[4]) * id,
    (m[1] * m[4] - m[0] * m[5]) * id,
  ];
}

function dimsAfterOp(op, W, H) {
  if (op.type === "format") {
    for (let i = 0; i < op.ops.length; i++) {
      const d = dimsAfterOp(op.ops[i], W, H);
      W = d.W; H = d.H;
    }
    return { W: W, H: H };
  }
  if (op.type === "rotate") {
    if (Math.abs(op.deg || 90) % 180 === 90) return { W: H, H: W };
    return { W: W, H: H };
  }
  if (op.type === "stretch") {
    if (op.format === "original" || op.format === "free") return { W: W, H: H };
    const parts = op.format.split(":");
    const r = Number(parts[0]) / Number(parts[1]);
    let nw, nh;
    if (W / H > r) { nw = W; nh = Math.max(1, Math.round(W / r)); }
    else { nh = H; nw = Math.max(1, Math.round(H * r)); }
    return { W: nw, H: nh };
  }
  if (op.type === "crop") {
    return {
      W: Math.max(1, Math.round(op.rect.w * W)),
      H: Math.max(1, Math.round(op.rect.h * H)),
    };
  }
  return { W: W, H: H };
}

function transformForOp(op, W, H) {
  if (op.type === "rotate") {
    const rad = ((op.deg || 90) * Math.PI) / 180;
    const d = dimsAfterOp(op, W, H);
    const m = matMul(
      matTranslate(d.W / 2, d.H / 2),
      matMul(matRotate(rad), matTranslate(-W / 2, -H / 2))
    );
    return { m: m, W: d.W, H: d.H };
  }
  if (op.type === "flip") {
    return { m: [-1, 0, 0, 1, W, 0], W: W, H: H };
  }
  if (op.type === "stretch") {
    const d = dimsAfterOp(op, W, H);
    return { m: matScale(d.W / W, d.H / H), W: d.W, H: d.H };
  }
  if (op.type === "crop") {
    const sx = Math.round(op.rect.x * W);
    const sy = Math.round(op.rect.y * H);
    const d = dimsAfterOp(op, W, H);
    return { m: matTranslate(-sx, -sy), W: d.W, H: d.H };
  }
  return { m: matIdentity(), W: W, H: H };
}

function stageInfo(index, limit) {
  const srcW = editor.image.naturalWidth || editor.image.width;
  const srcH = editor.image.naturalHeight || editor.image.height;
  const cap = Math.min(1, WORK_MAX / Math.max(srcW, srcH));
  let W = Math.max(1, Math.round(srcW * cap));
  let H = Math.max(1, Math.round(srcH * cap));

  for (let k = 0; k < index && k < editor.layers.length; k++) {
    const d = dimsAfterOp(editor.layers[k], W, H);
    W = d.W; H = d.H;
  }
  const stageW = W;
  const stageH = H;

  let M = matIdentity();
  for (let k = index + 1; k <= limit && k < editor.layers.length; k++) {
    let op = editor.layers[k];
    if (op.type === "format") {
      for (let s = 0; s < op.ops.length; s++) {
        const t = transformForOp(op.ops[s], W, H);
        M = matMul(t.m, M);
        W = t.W; H = t.H;
      }
    } else {
      const t = transformForOp(op, W, H);
      M = matMul(t.m, M);
      W = t.W; H = t.H;
    }
  }
  return { W: stageW, H: stageH, M: M, inv: matInvert(M) };
}

function hitTest(px, py) {
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  for (let i = editor.texts.length - 1; i >= 0; i--) {
    const t = editor.texts[i];
    const m = textMetrics(editorCtx, t, W, H);
    const pad = t.fontSize * H * 0.1 + 8;
    if (
      px >= m.left - pad && px <= m.left + m.w + pad &&
      py >= m.top - pad && py <= m.top + m.h + pad
    ) return t;
  }
  return null;
}

function drawCenterGuides(W, H, text) {
  if (!text || !editor.dragStart || !editor.dragStart.M) return;
  const st = editor.dragStart;
  const m = textMetrics(editorCtx, text, st.W, st.H);
  const c = matApply(st.M, m.left + m.w / 2, m.top + m.h / 2);

  const rangeX = W * 0.22;
  const rangeY = H * 0.22;
  const ax = clamp(1 - Math.abs(c[0] - W / 2) / rangeX, 0, 1);
  const ay = clamp(1 - Math.abs(c[1] - H / 2) / rangeY, 0, 1);

  editorCtx.save();
  editorCtx.lineWidth = 1.5;
  editorCtx.setLineDash([6, 6]);
  if (ax > 0.02) {
    editorCtx.strokeStyle = "rgba(255,154,208," + (ax * 0.9).toFixed(2) + ")";
    editorCtx.beginPath();
    editorCtx.moveTo(W / 2, 0);
    editorCtx.lineTo(W / 2, H);
    editorCtx.stroke();
  }
  if (ay > 0.02) {
    editorCtx.strokeStyle = "rgba(255,154,208," + (ay * 0.9).toFixed(2) + ")";
    editorCtx.beginPath();
    editorCtx.moveTo(0, H / 2);
    editorCtx.lineTo(W, H / 2);
    editorCtx.stroke();
  }
  editorCtx.restore();
}

function openTextEditor(t) {
  if (!t) return;
  textInputEl.value = t.text;
  editor.placeholderPending = t.text === DEFAULT_TEXT;
  if (editor.placeholderPending) {
    try { textInputEl.setSelectionRange(0, t.text.length); } catch (e) { /* ignore */ }
  }
  textInputEl.focus();
}

function snapTextToCenter() {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  const limit = previewLimit();
  const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(t.id) !== -1);
  if (li < 0 || li > limit) return;
  const info = stageInfo(li, limit);
  const m = textMetrics(editorCtx, t, info.W, info.H);
  const target = matApply(info.inv, editorCanvas.width / 2, editorCanvas.height / 2);
  const cx = m.left + m.w / 2;
  const cy = m.top + m.h / 2;
  const th = Math.min(info.W, info.H) * 0.07;
  if (Math.abs(cx - target[0]) < th) {
    const align = t.align || "center";
    const off = align === "left" ? m.w / 2 : (align === "right" ? -m.w / 2 : 0);
    t.x = (target[0] - off) / info.W;
  }
  if (Math.abs(cy - target[1]) < th) {
    t.y = target[1] / info.H;
  }
}

function lockVerticalSwipe(lock) {
  if (!tg || !lock) return;
  try {
    if (typeof tg.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
  } catch (e) { /* ignore */ }
}

editorCanvas.addEventListener("pointerdown", (e) => {
  if (editor.mode === "crop" || editor.mode === "format-crop") { handleCropDown(e); return; }
  // Выход из режимов — только кнопкой «Готово»; тап по фото не переключает режимы
  if (editor.mode !== null && editor.mode !== "text") return;
  if (!editor.image) return;
  lockVerticalSwipe(true);
  editorCanvas.setPointerCapture(e.pointerId);
  const p = canvasPoint(e);
  const limit = previewLimit();
  let hit = null;
  for (let i = editor.texts.length - 1; i >= 0; i--) {
    const t = editor.texts[i];
    const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(t.id) !== -1);
    if (li < 0 || li > limit) continue;
    const info = stageInfo(li, limit);
    const lp = matApply(info.inv, p.x, p.y);
    const m = textMetrics(editorCtx, t, info.W, info.H);
    const pad = t.fontSize * info.H * 0.1 + 8;
    if (lp[0] >= m.left - pad && lp[0] <= m.left + m.w + pad &&
        lp[1] >= m.top - pad && lp[1] <= m.top + m.h + pad) {
      hit = { t: t, info: info, lx: lp[0], ly: lp[1] };
      break;
    }
  }
  if (hit) {
    const now = Date.now();
    if (editor.lastTapId === hit.t.id && now - editor.lastTapTime < 320) {
      editor.lastTapId = null;
      editor.lastTapTime = 0;
      selectText(hit.t.id, false);
      openTextEditor(hit.t);
      return;
    }
    editor.lastTapId = hit.t.id;
    editor.lastTapTime = now;
    if (editor.mode === "text") {
      selectText(hit.t.id, false);
      if (document.activeElement === textInputEl) {
        setTimeout(() => textInputEl.focus({ preventScroll: true }), 0);
      }
    } else {
      editor.selectedId = hit.t.id;
      renderEditor();
    }
    editor.dragging = true;
    editor.dragStart = {
      mainMode: editor.mode === null,
      tx: hit.t.x, ty: hit.t.y,
      sx: hit.lx, sy: hit.ly,
      W: hit.info.W || 1, H: hit.info.H || 1,
      inv: hit.info.inv, M: hit.info.M,
    };
  } else {
    if (longPressTimer) clearTimeout(longPressTimer);
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      if (!editor.dragging) {
        editor.compareOriginal = true;
        renderEditor();
      }
    }, 500);
  }
});

editorCanvas.addEventListener("pointermove", (e) => {
  if (editor.mode === "crop" || editor.mode === "format-crop") { handleCropMove(e); return; }
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  if (!editor.dragging || editor.selectedId == null) return;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  const p = canvasPoint(e);
  const st = editor.dragStart;
  st.moved = true;
  const lp = matApply(st.inv, p.x, p.y);
  const W = st.W || 1;
  const H = st.H || 1;
  t.x = clamp(st.tx + (lp[0] - st.sx) / W, 0, 1);
  t.y = clamp(st.ty + (lp[1] - st.sy) / H, 0, 1);
  renderEditor();
});

function endDrag() {
  const st = editor.dragStart;
  const wasDragging = editor.dragging;
  const moved = wasDragging && st && st.moved;
  const mainMode = !!(st && st.mainMode);
  if (moved) snapTextToCenter();
  const wasCompare = editor.compareOriginal;
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  if (editor.compareOriginal) editor.compareOriginal = false;
  editor.dragging = false;
  editor.dragStart = null;
  editor.dragPrefix = null;
  if (mainMode) editor.selectedId = null;
  if (editor.crop) editor.crop.action = null;
  lockVerticalSwipe(true);
  if (wasDragging || mainMode || moved || wasCompare) renderEditor();
}
editorCanvas.addEventListener("pointerup", endDrag);
editorCanvas.addEventListener("pointercancel", endDrag);

editorCanvas.addEventListener("touchmove", (e) => {
  if (editor.dragging || (editor.mode === "crop" && editor.crop && editor.crop.action)) {
    e.preventDefault();
  }
}, { passive: false });

// ---------- Клавиатура ----------
const textInputEl = $("editor-text-input");
const kbdClose = $("kbd-close");
const kbdPaste = $("kbd-paste");

function positionKbdClose() {
  const vv = window.visualViewport;
  if (!vv) {
    kbdClose.style.top = "";
    kbdClose.style.bottom = "10px";
    return;
  }
  const h = 38;
  const top = vv.offsetTop + vv.height - h - 10;
  const maxTop = (window.innerHeight || vv.height) - h - 10;
  const safeTop = Math.max(10, Math.min(Math.round(top), maxTop)) + "px";
  const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  const shade = $("kbd-shade");
  if (shade) shade.style.bottom = kb + "px";
  kbdClose.style.top = safeTop;
  kbdClose.style.bottom = "auto";
  if (kbdPaste) {
    kbdPaste.style.top = safeTop;
    kbdPaste.style.bottom = "auto";
  }
}

textInputEl.addEventListener("focus", () => {
  if (textInputEl.value === DEFAULT_TEXT) editor.placeholderPending = true;
  document.body.classList.add("kb-open");
  kbdClose.classList.remove("hidden");
  if (kbdPaste) kbdPaste.classList.remove("hidden");
  positionKbdClose();
  setTimeout(positionKbdClose, 250);
  setTimeout(positionKbdClose, 500);
});
textInputEl.addEventListener("blur", () => {
  editor.placeholderPending = false;
  document.body.classList.remove("kb-open");
  kbdClose.classList.add("hidden");
  if (kbdPaste) kbdPaste.classList.add("hidden");
  renderEditor();
});
kbdClose.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  textInputEl.blur();
});
function closePasteSheet() {
  const sheet = $("paste-sheet");
  if (sheet) sheet.classList.add("hidden");
}

function applyPasteSheet() {
  const area = $("paste-area");
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (area && t) {
    t.text = area.value;
    textInputEl.value = area.value;
    renderEditor();
  }
  closePasteSheet();
  textInputEl.focus({ preventScroll: true });
}

function openPasteSheet() {
  const sheet = $("paste-sheet");
  const area = $("paste-area");
  if (!sheet || !area) return;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  sheet.classList.remove("hidden");
  area.value = t ? t.text : "";
  area.focus();
  const len = area.value.length;
  try { area.setSelectionRange(len, len); } catch (e) { /* ignore */ }
}

if (kbdPaste) {
  kbdPaste.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openPasteSheet();
  });
}

const pasteApply = $("paste-apply");
if (pasteApply) pasteApply.addEventListener("click", applyPasteSheet);
const pasteCancel = $("paste-cancel");
if (pasteCancel) pasteCancel.addEventListener("click", () => {
  closePasteSheet();
  textInputEl.focus({ preventScroll: true });
});
if (window.visualViewport) {
  const reposition = () => {
    if (document.activeElement === textInputEl) positionKbdClose();
  };
  window.visualViewport.addEventListener("resize", reposition);
  window.visualViewport.addEventListener("scroll", reposition);
}



// ---------- Аниме-тяночки ----------
const NSFW_URLS = {
  explicit: [
    "https://cdn.nekosapi.com/nekos-api/images/original/18384dbf-0a25-426e-8980-ede53d0894d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/16425716-375d-468c-afcf-6a526f7546eb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/12764b68-0f5f-4ee0-b54a-a0330611997e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/df270b70-543d-4ab9-a998-9fe178f1473f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/04b0f1b5-6c07-44a6-aeb4-325b092465bb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f574815f-2824-425e-8731-5423fa6de240.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/52086c70-db0e-4fa8-ad4d-bfbfe80e63b6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7af879aa-c560-4717-99fd-845ec9306d5f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d0420b9-cdd4-4176-b19f-5171367b0052.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/db694795-9931-4084-9477-690103d469bd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c282205f-e4f2-48ad-9de3-e290e7c043ca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8f72d84a-3b5f-4cc2-97e1-cc2bfb8207f2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/237c7809-f3a3-4170-8e2b-59809e542f45.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b9d91bef-ad5d-41d2-8cde-0e6830af5393.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dacd44be-e4ae-40af-acc8-0c151da3888a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f1ee220d-4bda-48e1-9d09-e9c1752915f7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/73b518e7-2807-4bcc-8de7-fd059cc5bbf4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c73de1cb-dadf-42b1-8289-ff2837313dfb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2e8501bc-3caa-482a-9ca8-3d3bfcb262be.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cc44dac8-35db-43da-8c07-f993ec697edf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/43f296b8-8647-4009-b336-c5d7046133dc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0518c5c2-5299-42ee-8fc6-8afb3722a616.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/63e05d57-1efc-4157-b19e-5f439d8c6830.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b483fcc-b82a-44b3-a23e-71e948c767ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/778f5aa1-db82-40cb-98f1-848f0e79f252.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/158c5499-032d-4ae4-94d5-e9496504fa77.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/905bdebb-f4c0-4b00-a4f4-28a5d485efb6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8dbaa627-6153-4d05-8369-44b70cf8654e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7c7f2c72-0c2d-4a84-a171-f0f056cf719c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/153a0cc4-3e26-4cb2-ab36-fea29909468c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0daf588a-7113-4f4c-8e91-69692b402cd9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/34221933-7f5b-4c88-8af1-226c91861b7a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d9d784e-d618-406e-a312-e93f0ea86981.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1b0d74d2-fb3a-4250-83a4-295fe2cabb72.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0dc5cb34-9e33-4f3a-bf43-32303051b381.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dcf6db8d-16a2-4cd7-9e61-52da2d90e1ef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f5579af8-7345-4725-aa4f-b57273b7724c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b40bc255-1dac-492f-899d-1e8c5f43141c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b04d64cb-5a38-44a4-b558-6b97f5984c30.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7eb64012-8d80-4ee5-b9d1-300a92693d68.webp",
  ],
  suggestive: [
    "https://cdn.nekosapi.com/nekos-api/images/original/7cdf826e-1c39-4242-9569-c5850e0e4e0e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/85dedbcb-9cea-45c8-8334-b816ed54ad62.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/90450c8b-a092-45e6-83c2-8472148ad632.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/499ed3c2-b569-4d9f-98a1-df1816d1cdf1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b8496821-9adb-49d7-96e9-007ab906f8d7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9e989122-383e-429b-acc2-1ebd50c1d5e8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f6675543-16d2-415f-a345-dd4731761fb9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6dff3db9-622b-4aa8-8c95-494b8db36726.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/daa77af7-31c9-4f1b-a6e2-e7bafa9d8f14.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b85b328-bed4-4d74-a820-c7f724464a1b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4a392bfd-c178-484b-9530-cfcff3e10010.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5e979de0-91b3-4327-9407-18a61025d599.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ecf5171-879a-4dcf-b3f9-8c659979aecc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a5cd4cb-e67c-4f95-9d3c-a864bb1d6d44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c164d51-99e4-47b1-949f-10da4e0c503a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b11e7e65-a964-4c5a-a90a-cd37020cadde.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/43ef71cb-800f-46a9-8738-d967cda16d14.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf82da1e-9e1d-405f-9dea-0cc982f1ea4b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/339ec7ac-1570-4d7e-90c6-8c83388a87d2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11c42b3e-2e60-40ce-abbc-806bc52642b8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b851ee3e-f2fe-4488-a18a-5186ca8fb3b8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/431d41e6-7772-4e26-9947-c35bea4a5a95.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa121504-347e-4e50-b22e-2f60b80498c5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/16e6a830-bd35-4028-954d-c67a407994b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/735ce816-c946-428c-b329-d90c0b79e95f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3440bb6f-e73e-4d5e-94e5-5fdf3818738a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4f92ff0c-fc6f-45d3-b88f-1b6a149c31c2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3e2f250b-9788-4529-99e0-3eec8a1c8c33.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d75fe279-ba88-4af6-a149-7170b0ea3b4f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/964388af-025b-4adb-8400-769894118a25.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/85fe7ce8-32b1-4b32-8bf8-3b54ae0efef5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21db03bd-09d1-4d64-ae49-95cc490d4d17.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/697c85e5-a85c-416b-a606-9937a07d49b9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/644d8e98-9b8b-4b35-93c9-092462390f38.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9f3799a3-0579-485c-8861-5b629ad6f200.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2083d6a5-4f15-4588-95b5-b5a7c8a43408.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/22a9c9fe-2b2c-4953-8610-4acfc2d84747.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ed834187-099c-4739-a22c-285b9a556af3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1e76f064-1f8b-47af-b2e1-3b1820578943.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d4e5992-dd8b-40bd-a6e1-021c25a20da9.webp",
  ],
};

const ANIME_CATS = [
  { id: "neko", label: "неко", tag: "neko", src: "best" },
  { id: "waifu", label: "тян", tag: "waifu", src: "best" },
  { id: "kitsune", label: "кицунэ", tag: "kitsune", src: "best" },
  { id: "mix", label: "SFW фото", tag: "mix", src: "best" },
  { id: "nsfw_e", label: "NSFW explicit", tag: "explicit", src: "static", nsfw: true },
  { id: "nsfw_q", label: "NSFW suggestive", tag: "suggestive", src: "static", nsfw: true },
];

async function fetchAnimeOnce(catId) {
  const cat = ANIME_CATS.find((c) => c.id === catId) || ANIME_CATS[0];
  if (cat.src === "best") {
    let tag = cat.tag;
    if (tag === "mix") tag = ["neko", "waifu", "kitsune"][Math.floor(Math.random() * 3)];
    const data = await fetch("https://nekos.best/api/v2/" + tag, { cache: "no-store" }).then((r) => r.json());
    const url = data.results && data.results[0] && data.results[0].url;
    if (!url) throw new Error("no url");
    try {
      const direct = await fetch(url, { cache: "force-cache" });
      if (direct.ok) return await direct.blob();
    } catch (e) { /* proxy fallback */ }
    const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(url.replace(/^https?:\/\//, "")) + "&w=1600";
    const imgRes = await fetch(proxy, { cache: "force-cache" });
    if (!imgRes.ok) throw new Error("proxy");
    return await imgRes.blob();
  }
  const list = NSFW_URLS[cat.tag] || NSFW_URLS.explicit;
  const url = list[Math.floor(Math.random() * list.length)];
  try {
    const direct = await fetch(url, { cache: "force-cache" });
    if (direct.ok) return await direct.blob();
  } catch (e) { /* proxy fallback */ }
  const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(url.replace(/^https?:\/\//, "")) + "&w=1600";
  const imgRes = await fetch(proxy, { cache: "force-cache" });
  if (!imgRes.ok) throw new Error("proxy");
  return await imgRes.blob();
}

async function fetchAnimeBlob(catId) {
  let last;
  for (let i = 0; i < 2; i++) {
    try { return await fetchAnimeOnce(catId); } catch (e) { last = e; }
  }
  throw last;
}

function preloadNextAnime() {
  if (!editor.animeMode) return;
  const cat = editor.animeCategory;
  const token = ++editor.animeToken;
  editor.animePreloading = true;
  fetchAnimeBlob(cat).then((blob) => {
    if (token === editor.animeToken && editor.animeMode) editor.animeNext = blob;
  }).catch(() => {}).finally(() => {
    if (token === editor.animeToken) editor.animePreloading = false;
  });
}

async function rollAnime() {
  if (!editor.animeMode) return;
  const roll = $("btn-anime-roll");
  const cat = editor.animeCategory;
  if (editor.animeNext) {
    const blob = editor.animeNext;
    editor.animeNext = null;
    loadImageIntoEditor(blob, cat);
    return;
  }
  const lbl = $("roll-label");
  if (lbl) lbl.textContent = "загружаю…";
  try {
    const blob = await fetchAnimeBlob(cat);
    loadImageIntoEditor(blob, cat);
  } catch (e) {
    if (lbl) lbl.textContent = "ролл";
  }
}

function resetToWelcome() {
  editor.image = null;
  editor.layers = [];
  editor.texts = [];
  editor.selectedId = null;
  editor.mode = null;
  editor.crop = null;
  editor.pendingFormat = [];
  editor.textSession = null;
  editor.compareOriginal = false;
  editor.animeMode = false;
  editor.animeCategory = null;
  editor.animeNext = null;
  editor.animeToken++;
  editor.natureMode = false;
  editor.natureCategory = null;
  editor.natureNext = null;
  editor.natureToken++;
  editor.catMode = false;
  editor.catCategory = null;
  editor.catNext = null;
  editor.catToken++;
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  editor.effects = { aberration: 0, jpeg: 0, negative: false };
  editor.format = "original";
  editor.fit = "crop";
  syncAdjustUI();
  syncFormatUI();
  syncEffectsUI();
  syncEditorUI();
}

let confirmResolve = null;
function askConfirm(message) {
  return new Promise((resolve) => {
    $("confirm-text").textContent = message;
    $("confirm-dialog").classList.remove("hidden");
    confirmResolve = resolve;
  });
}
function closeConfirm(value) {
  $("confirm-dialog").classList.add("hidden");
  if (confirmResolve) {
    const r = confirmResolve;
    confirmResolve = null;
    r(value);
  }
}
$("confirm-yes").addEventListener("click", () => closeConfirm(true));
$("confirm-no").addEventListener("click", () => closeConfirm(false));

function closeAnimeDialog() {
  $("anime-dialog").classList.add("hidden");
}

function openAnimeDialog() {
  const grid = $("anime-grid");
  grid.innerHTML = "";
  ANIME_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn" + (cat.nsfw ? " anime-nsfw" : "");
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseAnime(cat, b));
    grid.appendChild(b);
  });
  $("anime-status").textContent = "";
  $("anime-dialog").classList.remove("hidden");
}

async function chooseAnime(cat, btn) {
  const status = $("anime-status");
  const grid = $("anime-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю тяночку…";
  try {
    const blob = await fetchAnimeBlob(cat.id);
    loadImageIntoEditor(blob, cat.id);
    closeAnimeDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-anime").addEventListener("click", openAnimeDialog);
$("anime-close").addEventListener("click", closeAnimeDialog);
$("anime-dialog").addEventListener("click", (e) => {
  if (e.target.id === "anime-dialog") closeAnimeDialog();
});
$("btn-anime-roll").addEventListener("click", async () => {
  if (editor.layers.length > 0) {
    if (!(await askConfirm("Сбросить все слои и загрузить новую картинку?"))) return;
  }
  if (editor.animeMode) rollAnime();
  else if (editor.natureMode) rollNature();
  else if (editor.catMode) rollCat();
});

$("btn-back").addEventListener("click", async () => {
  if (editor.layers.length > 0) {
    if (!(await askConfirm("точно вернуться?"))) return;
  }
  resetToWelcome();
});

// ---------- Природа ----------
const NATURE_CATS = [
  { id: "forests", label: "лес", cat: "Featured_pictures_of_forests" },
  { id: "mountains", label: "горы", cat: "Featured_pictures_of_mountains" },
  { id: "lakes", label: "озеро", cat: "Featured_pictures_of_lakes" },
  { id: "flowers", label: "цветы", cat: "Featured_pictures_of_flowers" },
  { id: "sunsets", label: "закат", cat: "Featured_pictures_of_sunsets" },
  { id: "landscapes", label: "пейзаж", cat: "Featured_pictures_of_landscapes" },
];

async function fetchNatureBlob(catId) {
  const cat = NATURE_CATS.find((c) => c.id === catId) || NATURE_CATS[0];
  const title = encodeURIComponent("Category:" + cat.cat);
  const api = "https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=" + title +
    "&gcmtype=file&gcmlimit=30&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1600&format=json&origin=*";
  const data = await fetch(api, { cache: "no-store" }).then((r) => r.json());
  const pages = Object.values((data.query && data.query.pages) || {});
  const files = [];
  pages.forEach((p) => {
    const ii = p.imageinfo && p.imageinfo[0];
    if (ii && /image\/(jpeg|png)/.test(ii.mime) && ii.width >= 800 && ii.height >= 600) files.push(ii);
  });
  if (!files.length) throw new Error("empty");
  const pick = files[Math.floor(Math.random() * files.length)];
  const src = pick.thumburl || pick.url;
  const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(src.replace(/^https?:\/\//, "")) + "&w=1600";
  const imgRes = await fetch(proxy, { cache: "force-cache" });
  if (!imgRes.ok) throw new Error("proxy");
  return await imgRes.blob();
}

function preloadNextNature() {
  if (!editor.natureMode) return;
  const cat = editor.natureCategory;
  const token = ++editor.natureToken;
  fetchNatureBlob(cat).then((blob) => {
    if (token === editor.natureToken && editor.natureMode) editor.natureNext = blob;
  }).catch(() => {});
}

async function rollNature() {
  if (!editor.natureMode) return;
  const label = $("roll-label");
  const cat = editor.natureCategory;
  if (editor.natureNext) {
    const blob = editor.natureNext;
    editor.natureNext = null;
    loadImageIntoEditor(blob, null, cat);
    return;
  }
  if (label) label.textContent = "загружаю…";
  try {
    const blob = await fetchNatureBlob(cat);
    loadImageIntoEditor(blob, null, cat);
  } catch (e) {
    if (label) label.textContent = "ролл";
  }
}

function closeNatureDialog() {
  $("nature-dialog").classList.add("hidden");
}

function openNatureDialog() {
  const grid = $("nature-grid");
  grid.innerHTML = "";
  NATURE_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseNature(cat, b));
    grid.appendChild(b);
  });
  $("nature-status").textContent = "";
  $("nature-dialog").classList.remove("hidden");
}

async function chooseNature(cat, btn) {
  const status = $("nature-status");
  const grid = $("nature-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю природу…";
  try {
    const blob = await fetchNatureBlob(cat.id);
    loadImageIntoEditor(blob, null, cat.id);
    closeNatureDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-nature").addEventListener("click", openNatureDialog);
$("nature-close").addEventListener("click", closeNatureDialog);
$("nature-dialog").addEventListener("click", (e) => {
  if (e.target.id === "nature-dialog") closeNatureDialog();
});

// ---------- Котики ----------
const CAT_CATS = [
  { id: "any", label: "любой", breed: null },
  { id: "main", label: "мейн-кун", breed: "main" },
  { id: "beng", label: "бенгал", breed: "beng" },
  { id: "sphy", label: "сфинкс", breed: "sphy" },
  { id: "pers", label: "перс", breed: "pers" },
  { id: "abys", label: "абиссинец", breed: "abys" },
];

async function fetchCatBlob(catId) {
  const cat = CAT_CATS.find((c) => c.id === catId) || CAT_CATS[0];
  const params = "limit=10&size=full&mime_types=jpg,png" + (cat.breed ? "&breed_ids=" + cat.breed : "");
  const arr = await fetch("https://api.thecatapi.com/v1/images/search?" + params, { cache: "no-store" }).then((r) => r.json());
  if (!arr || !arr.length) throw new Error("empty");
  const good = arr.filter((x) => x.width >= 800 && x.height >= 800);
  const pool = good.length ? good : arr;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(pick.url.replace(/^https?:\/\//, ""));
  const imgRes = await fetch(proxy, { cache: "force-cache" });
  if (!imgRes.ok) throw new Error("proxy");
  return await imgRes.blob();
}

function preloadNextCat() {
  if (!editor.catMode) return;
  const cat = editor.catCategory;
  const token = ++editor.catToken;
  fetchCatBlob(cat).then((blob) => {
    if (token === editor.catToken && editor.catMode) editor.catNext = blob;
  }).catch(() => {});
}

async function rollCat() {
  if (!editor.catMode) return;
  const label = $("roll-label");
  const cat = editor.catCategory;
  if (editor.catNext) {
    const blob = editor.catNext;
    editor.catNext = null;
    loadImageIntoEditor(blob, null, null, cat);
    return;
  }
  if (label) label.textContent = "загружаю…";
  try {
    const blob = await fetchCatBlob(cat);
    loadImageIntoEditor(blob, null, null, cat);
  } catch (e) {
    if (label) label.textContent = "ролл";
  }
}

function closeCatsDialog() {
  $("cats-dialog").classList.add("hidden");
}

function openCatsDialog() {
  const grid = $("cats-grid");
  grid.innerHTML = "";
  CAT_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseCat(cat, b));
    grid.appendChild(b);
  });
  $("cats-status").textContent = "";
  $("cats-dialog").classList.remove("hidden");
}

async function chooseCat(cat, btn) {
  const status = $("cats-status");
  const grid = $("cats-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю котика…";
  try {
    const blob = await fetchCatBlob(cat.id);
    loadImageIntoEditor(blob, null, null, cat.id);
    closeCatsDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-cats").addEventListener("click", openCatsDialog);
$("cats-close").addEventListener("click", closeCatsDialog);
$("cats-dialog").addEventListener("click", (e) => {
  if (e.target.id === "cats-dialog") closeCatsDialog();
});

// ---------- Сохранение ----------
let toastTimer = null;
function toast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function dataURLtoBlob(dataURL) {
  const parts = dataURL.split(",");
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/png";
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function dataURLtoFile(dataURL, filename) {
  return new File([dataURLtoBlob(dataURL)], filename, { type: "image/png" });
}

function downloadBlob(dataURL, filename) {
  try {
    const url = URL.createObjectURL(dataURLtoBlob(dataURL));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch (e) {
    return false;
  }
}

async function tryShareFile(file) {
  if (!navigator.canShare || !navigator.share) return "unsupported";
  try {
    if (!navigator.canShare({ files: [file] })) return "unsupported";
  } catch (e) {
    return "unsupported";
  }
  try {
    await navigator.share({ files: [file] });
    return "ok";
  } catch (err) {
    if (err && err.name === "AbortError") return "cancelled";
    return "failed";
  }
}

async function copyImage(dataURL) {
  try {
    if (!navigator.clipboard || typeof ClipboardItem === "undefined") return false;
    const blob = dataURLtoBlob(dataURL);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
    return true;
  } catch (e) {
    return false;
  }
}

async function saveAction(dataURL, filename) {
  if (isIOS) {
    const file = dataURLtoFile(dataURL, filename);
    const r = await tryShareFile(file);
    if (r === "ok" || r === "cancelled") return;
    downloadBlob(dataURL, filename);
    return;
  }

  if (isAndroid) {
    if (downloadBlob(dataURL, filename)) return;
    const file = dataURLtoFile(dataURL, filename);
    await tryShareFile(file);
    return;
  }

  if (await copyImage(dataURL)) return;
  downloadBlob(dataURL, filename);
}

function celebrateHearts() {
  const wrap = document.createElement("div");
  wrap.className = "celebrate-hearts";
  document.body.appendChild(wrap);
  for (let i = 0; i < 26; i++) {
    const h = document.createElement("span");
    h.className = "celebrate-heart";
    h.textContent = "♥";
    h.style.left = (Math.random() * 100) + "%";
    h.style.fontSize = (14 + Math.random() * 22) + "px";
    h.style.animationDelay = (Math.random() * 0.5) + "s";
    h.style.animationDuration = (1.1 + Math.random() * 0.8) + "s";
    wrap.appendChild(h);
  }
  setTimeout(() => wrap.remove(), 2800);
}

function setSaveLabel() {
  const btn = $("btn-editor-save");
  if (btn) btn.textContent = isMobile ? "Сохранить" : "Копировать";
}

$("btn-editor-save").addEventListener("click", async () => {
  if (!editor.image || editor.mode === "crop") return;
  await saveAction(editorCanvas.toDataURL("image/png"), "picture.png");
  celebrateHearts();
});

// ---------- Инициализация ----------
async function init() {
  try {
    if (document.fonts && document.fonts.load) {
      await document.fonts.load('400 100px "Anton"');
      await document.fonts.ready;
    }
  } catch (e) { /* ignore */ }

  $("editor-size").max = String(SIZE_STEPS.length - 1);
  buildTicks($("size-ticks"), SIZE_STEPS.length);
  buildTicks($("stroke-ticks"), STROKE_STEPS.length);
  const choose = $("btn-choose-center");
  if (choose) {
    choose.addEventListener("click", () => {
      const wrap = $("orbit-wrap");
      if (!wrap) return;
      wrap.classList.add("fade");
      setTimeout(() => {
        if (!editor.image) wrap.classList.remove("fade");
      }, 1600);
    });
  }
  setSaveLabel();
  syncEditorUI();
  randomizeTopbar();
  startMarquee($("decor-track"));
  startMarquee($("decor-track-bottom"));
  requestAnimationFrame(marqueeTick);
}

init();
