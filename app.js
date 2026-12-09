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

function applyTgMode() {
  const app = window.Telegram && window.Telegram.WebApp;
  if (!app) return;
  const platform = (app.platform || "").toLowerCase();
  const android = platform === "android";
  const desktop = ["tdesktop", "macos", "web", "win"].indexOf(platform) !== -1;
  const vh = app.viewportStableHeight || 0;
  const screenH = (window.screen && window.screen.height) || 0;
  const dpr = window.devicePixelRatio || 1;
  const screenCssH = screenH / dpr;
  const contentTop = (app.contentSafeAreaInset && app.contentSafeAreaInset.top) || 0;
  document.documentElement.style.setProperty("--tg-content-top", contentTop + "px");
  const screenRef = screenH > vh * 1.8 ? screenCssH : screenH;
  const fullscreenLike = vh > 0 && screenRef > 0 && vh >= screenRef * 0.95;
  const fs = !!app.isFullscreen || contentTop >= 40 || fullscreenLike;
  document.body.classList.toggle("tg-android", android);
  document.body.classList.toggle("tg-desktop", desktop);
  document.body.classList.toggle("tg-fullscreen", fs);
  document.body.classList.toggle("tg-sheet", !fs);
}
if (tg) {
  applyTgMode();
  setTimeout(applyTgMode, 250);
  setTimeout(applyTgMode, 1200);
  window.addEventListener("resize", () => setTimeout(applyTgMode, 100));
  try {
    if (tg.onEvent) {
      tg.onEvent("fullscreenChanged", applyTgMode);
      tg.onEvent("viewportChanged", applyTgMode);
      tg.onEvent("safeAreaChanged", applyTgMode);
      tg.onEvent("contentSafeAreaChanged", applyTgMode);
    }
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
  const el = document.activeElement;
  if (el && /INPUT|TEXTAREA/.test(el.tagName)) return;
  lockAppHeight();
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
  effects: { aberration: 0, jpeg: 0, negative: false, compress: 0 },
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
  editingLayerIndex: null,
  formatEditIndex: null,
  menuPage: 0,
  watermarkPreview: "",
  watermarkSize: 14,
  demoTitle: "",
  demoCaption: "",
  demoApplied: false,
  pickerToken: 0,
  blurStrength: 60,
  blurRadius: 35,
  blurTransition: 25,
  blurCenter: { x: 0.5, y: 0.5 },
  blurDragging: false,
  blurDragOffset: { x: 0, y: 0 },
  blurDragBase: null,
  blurAdjusting: false,
  pendingTextEdit: null,
  imageLoading: false,
  zoomScale: 1,
  zoomX: 0,
  zoomY: 0,
  zoomHoldMoved: false,
  expandSide: "top",
  expandHeight: 10,
  expandColor: "#ffffff",
  expandBase: null,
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
  if (op.type === "demotivator") return "Демотиватор";
  if (op.type === "watermark") return "Вотермарка";
  if (op.type === "blur") return "Размытие";
  if (op.type === "expand") return "Расширить";
  return "Пустой слой";
}

function syncLayerLimitUI() {
  const full = editor.layers.length >= 8;
  ["btn-editor-edit-text", "btn-editor-effects", "btn-editor-adjust", "btn-editor-format", "btn-editor-add-text", "btn-demotivator", "btn-watermark", "btn-blur", "btn-expand", "btn-layer-insert"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.disabled = full;
    el.classList.toggle("disabled", full);
  });
  const bf = $("layers-butterfly");
  if (bf) bf.classList.toggle("hidden", !full);

  const ins = $("btn-layer-insert");
  if (ins) {
    const noop = editor.activeLayer < 0 || editor.activeLayer >= editor.layers.length;
    ins.disabled = noop;
    ins.classList.toggle("disabled", noop);
  }
  const del = $("btn-layer-delete");
  if (del) {
    const empty = editor.layers.length === 0 || editor.activeLayer === -2;
    del.disabled = empty;
    del.classList.toggle("disabled", empty);
  }
}

function addLayer(op) {
  if (editor.layers.length >= 8) return false;
  let at = editor.layers.length;
  if (editor.activeLayer === -2) at = 0;
  else if (editor.activeLayer >= 0 && editor.activeLayer < editor.layers.length) {
    at = editor.activeLayer + 1;
  }
  editor.layers.splice(at, 0, op);
  editor.activeLayer = at;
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
  return true;
}

function hasPendingAdjust() {
  const a = editor.adjust;
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0 || a.warmth !== 0 || a.grain !== 0;
}

function hasPendingEffects() {
  const f = editor.effects;
  return f.aberration !== 0 || f.jpeg !== 0 || !!f.negative || f.compress > 0;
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
    compress: params.compress || 0,
  };
  applySurfaceEffects(ctx, W, H);
  editor.effects = saved;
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
  if (op.type === "demotivator") {
    return demotivatorComposite(cv, op);
  }
  if (op.type === "watermark") {
    return watermarkComposite(cv, op);
  }
  if (op.type === "blur") {
    return backgroundBlurComposite(cv, op);
  }
  if (op.type === "expand") {
    return expandComposite(cv, op);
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

  let layers = editor.layers;
  let pendingInserted = false;
  if (editor.pendingFormat.length && editor.mode === "format") {
    const insert = editor.formatEditIndex != null
      ? editor.formatEditIndex
      : (editor.activeLayer === -2 ? 0 : editor.activeLayer >= 0 ? editor.activeLayer + 1 : editor.layers.length);
    layers = editor.layers.slice();
    layers.splice(insert, 0, { type: "format", ops: editor.pendingFormat.slice() });
    pendingInserted = true;
  }
  const end = pendingInserted ? layers.length - 1 : (limit == null ? editor.layers.length - 1 : limit);
  for (let i = 0; i <= end && i < layers.length; i++) {
    const op = layers[i];
    if (onlyFormat && ["text", "adjust", "effects", "empty", "watermark", "blur"].indexOf(op.type) !== -1) continue;
    if (skipHeavy && (op.type === "adjust" || op.type === "effects" || op.type === "blur")) continue;
    cv = applyOpToCanvas(cv, op);
  }

  ctx = cv.getContext("2d");
  if (!onlyFormat && editor.mode === "adjust" && hasPendingAdjust()) {
    applyAdjustTo(ctx, cv.width, cv.height, editor.adjust);
  }
  if (!onlyFormat && editor.mode === "effects" && hasPendingEffects()) {
    applyEffectsTo(ctx, cv.width, cv.height, editor.effects);
  }
  if (!pendingInserted) {
    for (let i = 0; i < editor.pendingFormat.length; i++) {
      cv = applyOpToCanvas(cv, editor.pendingFormat[i]);
    }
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
  const totalH = lines.length * lineH;
  const h = (lines.length - 1) * lineH + fontSize;
  const cy = item.y * H;
  const align = item.align || "center";
  const left = align === "left" ? item.x * W : (align === "right" ? item.x * W - w : item.x * W - w / 2);
  return { cx: item.x * W, cy: cy, w: w, h: h, left: left, top: cy - totalH / 2, fontSize, lineH, lines };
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

const DCT_COS = [];
for (let u = 0; u < 8; u++) {
  DCT_COS[u] = [];
  for (let x = 0; x < 8; x++) DCT_COS[u][x] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
}
const JPEG_Q = [
  16, 11, 10, 16, 24, 40, 51, 61,
  12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77,
  24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];

function fdct1d(src, out) {
  for (let u = 0; u < 8; u++) {
    let s = 0;
    for (let x = 0; x < 8; x++) s += src[x] * DCT_COS[u][x];
    out[u] = s * (u === 0 ? 0.353553 : 0.5);
  }
}
function idct1d(src, out) {
  for (let x = 0; x < 8; x++) {
    let s = 0;
    for (let u = 0; u < 8; u++) s += (u === 0 ? 0.353553 : 0.5) * src[u] * DCT_COS[u][x];
    out[x] = s;
  }
}

function jpegQuantizeChannel(arr, W, H, quality) {
  const block = new Float32Array(64);
  const tmp = new Float32Array(64);
  const coef = new Float32Array(64);
  const rowIn = new Float32Array(8);
  const rowOut = new Float32Array(8);
  for (let by = 0; by < H; by += 8) {
    for (let bx = 0; bx < W; bx += 8) {
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const yy = Math.min(H - 1, by + y);
          const xx = Math.min(W - 1, bx + x);
          block[y * 8 + x] = arr[yy * W + xx];
        }
      }
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) rowIn[x] = block[y * 8 + x];
        fdct1d(rowIn, rowOut);
        for (let u = 0; u < 8; u++) tmp[y * 8 + u] = rowOut[u];
      }
      for (let u = 0; u < 8; u++) {
        for (let y = 0; y < 8; y++) rowIn[y] = tmp[y * 8 + u];
        fdct1d(rowIn, rowOut);
        for (let v = 0; v < 8; v++) coef[v * 8 + u] = rowOut[v];
      }
      for (let v = 0; v < 8; v++) {
        for (let u = 0; u < 8; u++) {
          const q = JPEG_Q[v * 8 + u] * quality;
          coef[v * 8 + u] = Math.round(coef[v * 8 + u] / Math.max(1, q));
        }
      }
      for (let u = 0; u < 8; u++) {
        for (let v = 0; v < 8; v++) rowIn[v] = coef[v * 8 + u] * JPEG_Q[v * 8 + u] * quality;
        idct1d(rowIn, rowOut);
        for (let v = 0; v < 8; v++) tmp[v * 8 + u] = rowOut[v];
      }
      for (let y = 0; y < 8; y++) {
        for (let u = 0; u < 8; u++) rowIn[u] = tmp[y * 8 + u];
        idct1d(rowIn, rowOut);
        for (let x = 0; x < 8; x++) {
          const yy = Math.min(H - 1, by + y);
          const xx = Math.min(W - 1, bx + x);
          arr[yy * W + xx] = rowOut[x];
        }
      }
    }
  }
}

function compressCtx(ctx, W, H, level) {
  if (!level) return;
  const t = Math.min(1, level / 100);
  const baseH = Math.min(H, 480);
  const targetH = Math.max(144, Math.round(baseH - (baseH - 144) * t));
  if (targetH >= H) return;
  const targetW = Math.max(1, Math.round((W * targetH) / H));

  const small = document.createElement("canvas");
  small.width = targetW;
  small.height = targetH;
  const sctx = small.getContext("2d");
  sctx.drawImage(ctx.canvas, 0, 0, targetW, targetH);
  const img = sctx.getImageData(0, 0, targetW, targetH);
  const d = img.data;

  const Y = new Float32Array(targetW * targetH);
  const Cb = new Float32Array(targetW * targetH);
  const Cr = new Float32Array(targetW * targetH);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    Y[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    Cb[p] = -0.168736 * r - 0.331264 * g + 0.5 * b + 128;
    Cr[p] = 0.5 * r - 0.418688 * g - 0.081312 * b + 128;
  }

  const q = 0.65 + t * 9.5;
  jpegQuantizeChannel(Y, targetW, targetH, q);
  jpegQuantizeChannel(Cb, targetW, targetH, q * 1.8);
  jpegQuantizeChannel(Cr, targetW, targetH, q * 1.8);

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const y = Y[p], cb = Cb[p] - 128, cr = Cr[p] - 128;
    d[i] = Math.max(0, Math.min(255, y + 1.402 * cr));
    d[i + 1] = Math.max(0, Math.min(255, y - 0.344136 * cb - 0.714136 * cr));
    d[i + 2] = Math.max(0, Math.min(255, y + 1.772 * cb));
  }
  sctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(small, 0, 0, W, H);
  ctx.restore();
}

function applySurfaceEffects(ctx, W, H) {
  const fx = editor.effects;
  if (!(fx.aberration > 0 || fx.jpeg > 0 || fx.negative || fx.compress > 0)) return;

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
  if (fx.compress > 0) {
    compressCtx(ctx, W, H, fx.compress);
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
function textPixelBounds(item, W, H) {
  const s = 0.25;
  const sw = Math.max(1, Math.round(W * s));
  const sh = Math.max(1, Math.round(H * s));
  const c = document.createElement("canvas");
  c.width = sw; c.height = sh;
  const x = c.getContext("2d");
  x.save();
  x.scale(s, s);
  renderText(x, item, W, H);
  x.restore();
  const d = x.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let xx = 0; xx < sw; xx++) {
      if (d[(y * sw + xx) * 4 + 3] > 12) {
        if (xx < minX) minX = xx;
        if (xx > maxX) maxX = xx;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    const m = textMetrics(x, item, W, H);
    return { left: m.left, top: m.top, right: m.left + m.w, bottom: m.top + m.h };
  }
  return { left: minX / s, top: minY / s, right: (maxX + 1) / s, bottom: (maxY + 1) / s };
}

function trimTextEnd(t) {
  if (!t) return;
  const v = String(t.text || "").replace(/\s+$/, "");
  if (v !== t.text) {
    t.text = v;
    if (editor.selectedId === t.id) $("editor-text-input").value = v;
  }
}

function drawTextSelection(W, H) {
  if (editor.mode === "format" && editor.pendingFormat.length) return;
  if (editor.selectedId == null) return;
  const sel = editor.texts.find((t) => t.id === editor.selectedId);
  if (!sel) return;
  const limit = previewLimit();
  const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(sel.id) !== -1);

  let bounds;
  let M;
  if (li >= 0 && li <= limit) {
    const info = stageInfo(li, limit);
    bounds = textPixelBounds(sel, info.W, info.H);
    M = info.M;
  } else {
    bounds = textPixelBounds(sel, W, H);
    M = matIdentity();
  }
  const pad = 2;
  const pts = [
    [bounds.left - pad, bounds.top - pad],
    [bounds.right + pad, bounds.top - pad],
    [bounds.right + pad, bounds.bottom + pad],
    [bounds.left - pad, bounds.bottom + pad],
  ].map((pt) => matApply(M, pt[0], pt[1]));

  editorCtx.save();
  editorCtx.beginPath();
  editorCtx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) editorCtx.lineTo(pts[i][0], pts[i][1]);
  editorCtx.closePath();
  editorCtx.lineWidth = 6;
  editorCtx.strokeStyle = "rgba(0,0,0,0.55)";
  editorCtx.setLineDash([]);
  editorCtx.stroke();
  editorCtx.lineWidth = 3;
  editorCtx.strokeStyle = "#ff4fa3";
  editorCtx.setLineDash([9, 5]);
  editorCtx.shadowColor = "#ff4fa3";
  editorCtx.shadowBlur = 6;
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
  if (editor.mode === "demotivator-preview" && !editor.demoApplied) {
    const baseLimit = editor.editingLayerIndex != null ? editor.editingLayerIndex - 1 : previewLimit();
    let cv = buildComposite(baseLimit);
    cv = demotivatorComposite(cv, { title: editor.demoTitle, caption: editor.demoCaption });
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.mode === "expand") {
    const cv = expandComposite(editor.expandBase || buildComposite(previewLimit()), {
      side: editor.expandSide,
      height: editor.expandHeight,
      color: editor.expandColor,
    });
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.mode === "blur") {
    const baseLimit = editor.editingLayerIndex != null ? editor.editingLayerIndex - 1 : previewLimit();
    let cv;
    if ((editor.blurDragging || editor.blurAdjusting) && editor.blurDragBase) {
      cv = copyCanvas(editor.blurDragBase);
    } else {
      cv = buildComposite(baseLimit);
      cv = backgroundBlurComposite(cv, {
      strength: editor.blurStrength,
      radius: editor.blurRadius,
      transition: editor.blurTransition,
      cx: editor.blurCenter.x,
        cy: editor.blurCenter.y,
      });
    }
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    const minSide = Math.min(cv.width, cv.height);
    const r = editor.blurRadius / 100 * minSide;
    editorCtx.save();
    editorCtx.strokeStyle = "#ff4fa3";
    editorCtx.lineWidth = 2;
    editorCtx.setLineDash([8, 6]);
    editorCtx.beginPath();
    editorCtx.arc(editor.blurCenter.x * cv.width, editor.blurCenter.y * cv.height, Math.max(4, r), 0, Math.PI * 2);
    editorCtx.stroke();
    editorCtx.globalAlpha = 0.55;
    editorCtx.setLineDash([4, 6]);
    editorCtx.beginPath();
    editorCtx.arc(editor.blurCenter.x * cv.width, editor.blurCenter.y * cv.height, Math.max(6, r + editor.blurTransition / 100 * minSide), 0, Math.PI * 2);
    editorCtx.stroke();
    editorCtx.restore();
    return;
  }

  if (editor.mode === "watermark") {
    const baseLimit = editor.editingLayerIndex != null ? editor.editingLayerIndex - 1 : previewLimit();
    let cv = buildComposite(baseLimit);
    if (editor.watermarkPreview) cv = watermarkComposite(cv, { text: editor.watermarkPreview, size: editor.watermarkSize });
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.mode === "format-crop" && editor.crop) {
    renderCrop();
    return;
  }

  if (editor.mode === "format-stretch" && editor.stretchPreview) {
    let cv = buildComposite(previewLimit());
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
    drawCenterGuides(cv.width, cv.height, editor.texts.find((x) => x.id === editor.selectedId));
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
  const rollEl = $("btn-anime-roll");
  if (rollEl) { rollEl.disabled = !!editor.imageLoading; rollEl.classList.toggle("disabled", !!editor.imageLoading); }
  const roll = $("btn-anime-roll");
  const rep = $("btn-replace-photo");
  if (!roll || !rep) return;
  const active = !!(editor.animeMode || editor.natureMode || editor.catMode);
  roll.classList.toggle("hidden", !active);
  rep.classList.toggle("hidden", active);
  const label = $("roll-label");
  const bf = $("roll-butterfly");
  if (active) {
    if (label) label.textContent = "Ролл";
    if (bf) bf.classList.toggle("hidden", editor.layers.length > 0);
  } else if (bf) {
    bf.classList.add("hidden");
  }
}

function positionOrbit() {
  const wrap = $("orbit-wrap");
  const orbit = wrap && wrap.querySelector(".orbit");
  const choose = $("btn-choose-center");
  if (!wrap || !orbit || !choose) return;
  const wr = wrap.getBoundingClientRect();
  const cr = choose.getBoundingClientRect();
  if (!wr.width || !cr.width) return;
  const R = 140;
  orbit.style.left = (cr.left + cr.width / 2 - wr.left - R) + "px";
  orbit.style.top = (cr.top + cr.height / 2 - wr.top - R) + "px";
  orbit.style.right = "auto";
  orbit.style.bottom = "auto";
  orbit.style.width = (2 * R) + "px";
  orbit.style.height = (2 * R) + "px";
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
  toggle("editor-demotivator", has && m === "demotivator-preview");
  toggle("editor-watermark", has && m === "watermark");
  toggle("editor-blur", has && m === "blur");
  toggle("editor-zoom", has && m === "zoom");
  toggle("editor-expand", has && m === "expand");
  toggle("editor-crop", has && m === "crop");
  toggle("text-toolbar", has && m === "text");
  toggle("editor-row-save", has && !m);
  toggle("bottom-bar", !has);
  $("editor-empty").classList.toggle("hidden", has);
  editorCanvas.classList.toggle("hidden", !has);
  toggle("btn-back", has);
  toggle("btn-zoom", has && m !== "zoom");
  updateAnimeRoll();
  updateDims();
  if (!has) setTimeout(positionOrbit, 0);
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
  $("fx-compress").value = Math.round(fx.compress || 0);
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
  editor.imageLoading = true;
  updateAnimeRoll();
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
    editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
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
    editor.menuPage = 0;
    setMenuPage(0, false);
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
    editor.imageLoading = false;
    editor.zoomScale = 1;
    editor.zoomX = 0;
    editor.zoomY = 0;
    editorCanvas.style.transform = "";
    updateAnimeRoll();
    openHearts();
    hapticSeries("open");
  };
  img.onerror = () => { editor.imageLoading = false; URL.revokeObjectURL(url); updateAnimeRoll(); };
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
  if (editor.layers.length >= 8) return false;
  const layer = { type: "text", textIds: [t.id] };
  editor.textSession = layer;
  addLayer(layer);
  return true;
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
  if (!startTextSession(t)) { editor.texts = editor.texts.filter((x) => x.id !== t.id); return; }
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
  trimTextEnd(editor.texts.find((x) => x.id === editor.selectedId));
  const t = createText(DEFAULT_TEXT);
  editor.texts.push(t);
  addTextToSession(t);
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id, false);
});

$("editor-text-input").addEventListener("blur", () => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  trimTextEnd(t);
  renderEditor();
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
  const chosen = FONTS[e.target.value] ? e.target.value : "impact";
  e.target.value = chosen;
  t.font = chosen;
  editor.lastFont = chosen;
  const f = FONTS[chosen];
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
  const current = editor.texts.find((x) => x.id === editor.selectedId);
  trimTextEnd(current);
  editor.editingLayerIndex = null;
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
  editor.editingLayerIndex = null;
  editor.formatEditIndex = null;
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  editor.sliderBase = buildComposite(previewLimit());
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
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "adjust") op.params = Object.assign({}, editor.adjust);
    editor.editingLayerIndex = null;
  } else if (hasPendingAdjust()) {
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
  const base = buildComposite(previewLimit());
  editor.mode = "format-crop";
  editorCanvas.width = base.width;
  editorCanvas.height = base.height;
  editor.format = "original";
  editor.crop = {
    rect: initialCropRect(base.width, base.height, base.width / base.height),
    ratio: base.width / base.height,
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
  if (editor.formatEditIndex != null) {
    const idx = editor.formatEditIndex;
    if (editor.pendingFormat.length) {
      editor.layers.splice(idx, 0, { type: "format", ops: editor.pendingFormat.slice() });
      editor.activeLayer = idx;
    } else {
      editor.activeLayer = Math.min(idx, editor.layers.length - 1);
      if (editor.activeLayer < 0) editor.activeLayer = -2;
    }
    editor.pendingFormat = [];
    editor.formatEditIndex = null;
    syncLayerLimitUI();
  } else if (editor.pendingFormat.length) {
    addLayer({ type: "format", ops: editor.pendingFormat.slice() });
    editor.pendingFormat = [];
  }
  editor.editingLayerIndex = null;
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
  editor.editingLayerIndex = null;
  editor.formatEditIndex = null;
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
  if (editor.activeLayer === -1 || editor.activeLayer >= editor.layers.length) {
    editor.activeLayer = editor.layers.length ? editor.layers.length - 1 : -2;
  }
  syncEditorUI();
  syncLayerLimitUI();
  renderLayersUI();
  renderEditor();
});

$("btn-layers-done").addEventListener("click", () => {
  editor.mode = null;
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
  const idx = editor.activeLayer;
  if (idx < 0 || idx >= editor.layers.length) return;
  const op = editor.layers[idx];
  editor.editingLayerIndex = idx;
  if (op.type === "adjust") {
    editor.adjust = Object.assign({}, op.params);
    editor.sliderBase = buildComposite(idx - 1);
    editor.mode = "adjust";
    syncAdjustUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "effects") {
    editor.effects = Object.assign({}, op.params);
    editor.sliderBase = buildComposite(idx - 1);
    editor.mode = "effects";
    syncEffectsUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "text") {
    const id = (op.textIds || [])[0];
    if (id != null) selectText(id, false);
  } else if (op.type === "demotivator") {
    openDemoDialog(op.title || "", op.caption || "", idx);
  } else if (op.type === "expand") {
    editor.expandSide = op.side || "top";
    editor.expandHeight = op.height != null ? op.height : 10;
    editor.expandColor = op.color || "#ffffff";
    editor.expandBase = buildComposite(idx - 1);
    editor.mode = "expand";
    syncExpandUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "blur") {
    editor.blurStrength = op.strength || 60;
    editor.blurRadius = op.radius != null ? op.radius : 35;
    editor.blurTransition = op.transition != null ? op.transition : 25;
    editor.blurCenter = { x: op.cx != null ? op.cx : 0.5, y: op.cy != null ? op.cy : 0.5 };
    editor.blurDragBase = null;
    editor.blurAdjusting = false;
    editor.mode = "blur";
    syncBlurSliders();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "watermark") {
    editor.watermarkPreview = op.text || WM_KOTO;
    editor.watermarkSize = op.size || 14;
    editor.mode = "watermark";
    syncWatermarkUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "format" || op.type === "stretch" || op.type === "crop" || op.type === "rotate" || op.type === "flip") {
    editor.layers.splice(idx, 1);
    editor.formatEditIndex = idx;
    editor.activeLayer = idx - 1;
    editor.pendingFormat = [];
    editor.stretchPreview = null;
    editor.crop = null;
    editor.mode = "format";
    syncLayerLimitUI();
    syncFormatUI();
    syncEditorUI();
    renderEditor();
  }
});

// ---------- Эффекты ----------
$("btn-editor-effects").addEventListener("click", () => {
  editor.editingLayerIndex = null;
  editor.formatEditIndex = null;
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  editor.sliderBase = buildComposite(previewLimit());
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
$("fx-compress").addEventListener("input", (e) => {
  editor.effects.compress = Number(e.target.value);
  scheduleRender();
});

$("btn-fx-reset").addEventListener("click", () => {
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  syncEffectsUI();
  renderEditor();
});
$("btn-fx-done").addEventListener("click", () => {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "effects") op.params = Object.assign({}, editor.effects);
    editor.editingLayerIndex = null;
  } else if (hasPendingEffects()) {
    addLayer({ type: "effects", params: Object.assign({}, editor.effects) });
    editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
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

function handleBlurDown(e) {
  const p = canvasPoint(e);
  const W = editorCanvas.width, H = editorCanvas.height;
  const cx = editor.blurCenter.x * W;
  const cy = editor.blurCenter.y * H;
  const r = Math.max(30, editor.blurRadius / 100 * Math.min(W, H));
  if (Math.hypot(p.x - cx, p.y - cy) > r + 20) return;
  editor.blurDragging = true;
  editor.blurDragOffset = { x: p.x - cx, y: p.y - cy };
  const baseLimit = editor.editingLayerIndex != null ? editor.editingLayerIndex - 1 : previewLimit();
  editor.blurDragBase = buildComposite(baseLimit);
  try { editorCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
}

function handleBlurMove(e) {
  if (!editor.blurDragging) return;
  const p = canvasPoint(e);
  editor.blurCenter.x = clamp((p.x - editor.blurDragOffset.x) / editorCanvas.width, 0, 1);
  editor.blurCenter.y = clamp((p.y - editor.blurDragOffset.y) / editorCanvas.height, 0, 1);
  renderEditor();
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

  const rangeX = W * 0.35;
  const rangeY = H * 0.35;
  const ax = clamp(1 - Math.abs(c[0] - W / 2) / rangeX, 0, 1);
  const ay = clamp(1 - Math.abs(c[1] - H / 2) / rangeY, 0, 1);

  editorCtx.save();
  editorCtx.lineWidth = 3;
  editorCtx.setLineDash([10, 6]);
  editorCtx.shadowColor = "rgba(255,79,163,0.9)";
  editorCtx.shadowBlur = 8;
  if (ax > 0.01) {
    editorCtx.strokeStyle = "rgba(255,79,163," + (0.25 + ax * 0.75).toFixed(2) + ")";
    editorCtx.beginPath();
    editorCtx.moveTo(W / 2, 0);
    editorCtx.lineTo(W / 2, H);
    editorCtx.stroke();
  }
  if (ay > 0.01) {
    editorCtx.strokeStyle = "rgba(255,79,163," + (0.25 + ay * 0.75).toFixed(2) + ")";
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
  if (editor.mode === "expand") {
    const cv = expandComposite(editor.expandBase || buildComposite(previewLimit()), {
      side: editor.expandSide,
      height: editor.expandHeight,
      color: editor.expandColor,
    });
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.mode === "blur") { handleBlurDown(e); return; }
  if (editor.mode === "crop" || editor.mode === "format-crop") { handleCropDown(e); return; }
  if (editor.mode === "zoom") {
    if (longPressTimer) clearTimeout(longPressTimer);
    editor.zoomHoldMoved = false;
    longPressTimer = setTimeout(() => {
      longPressTimer = null;
      if (!editor.zoomHoldMoved && !editor.dragging) {
        editor.compareOriginal = true;
        renderEditor();
      }
    }, 270);
    return;
  }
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
      const wasText = editor.mode === "text";
      selectText(hit.t.id, false);
      if (wasText) {
        editor.pendingTextEdit = hit.t.id;
        openTextEditor(hit.t);
      }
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
    }, 270);
  }
});

editorCanvas.addEventListener("pointermove", (e) => {
  if (editor.mode === "expand") {
    const cv = expandComposite(editor.expandBase || buildComposite(previewLimit()), {
      side: editor.expandSide,
      height: editor.expandHeight,
      color: editor.expandColor,
    });
    editorCanvas.width = cv.width;
    editorCanvas.height = cv.height;
    editorCtx.clearRect(0, 0, cv.width, cv.height);
    editorCtx.drawImage(cv, 0, 0);
    return;
  }

  if (editor.mode === "blur") { handleBlurMove(e); return; }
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
  const wasBlur = editor.blurDragging;
  editor.blurDragging = false;
  editor.blurAdjusting = false;
  editor.blurDragBase = null;
  if (editor.crop) editor.crop.action = null;
  lockVerticalSwipe(true);
  if (wasDragging || mainMode || moved || wasCompare || wasBlur) renderEditor();
  if (editor.pendingTextEdit != null) {
    const t = editor.texts.find((x) => x.id === editor.pendingTextEdit);
    editor.pendingTextEdit = null;
    if (t) openTextEditor(t);
  }
}
editorCanvas.addEventListener("pointerup", endDrag);

editorCanvas.addEventListener("click", () => {
  if (editor.pendingTextEdit != null) {
    const t = editor.texts.find((x) => x.id === editor.pendingTextEdit);
    editor.pendingTextEdit = null;
    if (t) openTextEditor(t);
  }
});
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
  const shade = $("kbd-shade");
  if (shade) {
    shade.style.top = safeTop;
    shade.style.bottom = "auto";
    shade.style.height = "58px";
  }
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
async function fetchAnimeOnce(catId) {
  const cat = ANIME_CATS.find((c) => c.id === catId) || ANIME_CATS[0];
  if (cat.src === "best") {
    let tag = cat.tag;
    if (tag === "mix") tag = ["neko", "waifu", "kitsune"][Math.floor(Math.random() * 3)];
    const data = await fetch("https://nekos.best/api/v2/" + tag, { cache: "no-store" }).then((r) => r.json());
    const url = data.results && data.results[0] && data.results[0].url;
    if (!url) throw new Error("no url");
    const proxy = "https://wsrv.nl/?url=" + encodeURIComponent(url) + "&w=900&output=webp&q=82";
    try {
      const imgRes = await fetch(proxy, { cache: "force-cache" });
      if (imgRes.ok) return await imgRes.blob();
    } catch (e) { /* direct fallback */ }
    const direct = await fetch(url, { cache: "force-cache" });
    if (!direct.ok) throw new Error("image");
    return await direct.blob();
  }
  const list = NSFW_URLS[cat.tag] || NSFW_URLS.explicit;
  const url = list[Math.floor(Math.random() * list.length)];
  const proxy = "https://wsrv.nl/?url=" + encodeURIComponent(url) + "&w=900&output=webp&q=82";
  try {
    const imgRes = await fetch(proxy, { cache: "force-cache" });
    if (imgRes.ok) return await imgRes.blob();
  } catch (e) { /* direct fallback */ }
  const direct = await fetch(url, { cache: "force-cache" });
  if (!direct.ok) throw new Error("image");
  return await direct.blob();
}

async function fetchAnimeBlob(catId) {
  let last;
  for (let i = 0; i < 4; i++) {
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
    if (lbl) lbl.textContent = "Ролл";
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
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  editor.format = "original";
  editor.fit = "crop";
  syncAdjustUI();
  syncFormatUI();
  syncEffectsUI();
  const orbitWrap = $("orbit-wrap");
  if (orbitWrap) orbitWrap.classList.remove("fade");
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
  editor.pickerToken++;
  $("anime-dialog").classList.add("hidden");
}

function openAnimeDialog() {
  editor.pickerToken++;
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
  const token = ++editor.pickerToken;
  const status = $("anime-status");
  const grid = $("anime-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю тяночку…";
  try {
    const blob = await fetchAnimeBlob(cat.id);
    if (token !== editor.pickerToken) return;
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
  if (editor.imageLoading) return;
  if (editor.layers.length > 0) {
    if (!(await askConfirm("Сбросить все слои и загрузить новую картинку?"))) return;
  }
  if (editor.animeMode) rollAnime();
  else if (editor.natureMode) rollNature();
  else if (editor.catMode) rollCat();
});

$("btn-back").addEventListener("click", async () => {
  if (editor.mode === "zoom") {
    editor.mode = null;
    resetZoomView();
    syncEditorUI();
    renderEditor();
    return;
  }
  if (editor.layers.length > 0) {
    if (!(await askConfirm("точно вернуться?"))) return;
  }
  resetToWelcome();
});

// ---------- Природа ----------
async function fetchNatureOnce(catId) {
  const cat = NATURE_CATS.find((c) => c.id === catId) || NATURE_CATS[0];
  const title = encodeURIComponent("Category:" + cat.cat);
  const api = "https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=" + title +
    "&gcmtype=file&gcmlimit=500&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1600&format=json&origin=*";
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

async function fetchNatureBlob(catId) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fetchNatureOnce(catId); } catch (e) { last = e; }
  }
  throw last;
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
    if (label) label.textContent = "Ролл";
  }
}

function closeNatureDialog() {
  editor.pickerToken++;
  $("nature-dialog").classList.add("hidden");
}

function openNatureDialog() {
  editor.pickerToken++;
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
  const token = ++editor.pickerToken;
  const status = $("nature-status");
  const grid = $("nature-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю природу…";
  try {
    const blob = await fetchNatureBlob(cat.id);
    if (token !== editor.pickerToken) return;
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
async function fetchCatOnce(catId) {
  const cat = CAT_CATS.find((c) => c.id === catId) || CAT_CATS[0];
  const params = "limit=100&size=full&mime_types=jpg,png" + (cat.breed ? "&breed_ids=" + cat.breed : "");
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

async function fetchCatBlob(catId) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fetchCatOnce(catId); } catch (e) { last = e; }
  }
  throw last;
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
    if (label) label.textContent = "Ролл";
  }
}

function closeCatsDialog() {
  editor.pickerToken++;
  $("cats-dialog").classList.add("hidden");
}

function openCatsDialog() {
  editor.pickerToken++;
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
  const token = ++editor.pickerToken;
  const status = $("cats-status");
  const grid = $("cats-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю котика…";
  try {
    const blob = await fetchCatBlob(cat.id);
    if (token !== editor.pickerToken) return;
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

function setMenuPage(page, animate) {
  editor.menuPage = page;
  const el = $("menu-pages");
  const label = $("menu-page-label");
  const left = $("menu-arrow-left");
  const right = $("menu-arrow-right");
  if (label) label.textContent = page ? "Обратно" : "Дальше";
  if (left) left.classList.toggle("hidden", !page);
  if (right) right.classList.toggle("hidden", !!page);
  if (!el) return;
  el.classList.remove("anim-to2", "anim-to1");
  if (!animate) {
    el.classList.toggle("page2", page === 1);
    return;
  }
  el.classList.toggle("page2", page === 1);
  void el.offsetWidth;
  el.classList.add(page ? "anim-to2" : "anim-to1");
  if (el._menuTimer) clearTimeout(el._menuTimer);
  el._menuTimer = setTimeout(() => {
    el.classList.remove("anim-to2", "anim-to1");
    el._menuTimer = null;
  }, 620);
}

function hapticTap() {
  try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light"); } catch (e) { /* ignore */ }
}

$("btn-menu-page").addEventListener("click", () => {
  hapticTap();
  setMenuPage(editor.menuPage ? 0 : 1, true);
});

function positionDemoDialog() {
  const dlg = $("demo-dialog");
  if (!dlg || dlg.classList.contains("hidden")) return;
  const card = dlg.querySelector(".demo-card");
  if (!card) return;
  const vv = window.visualViewport;
  const oy = vv ? vv.offsetTop : 0;
  const vh = vv ? vv.height : window.innerHeight;
  const fullscreen = document.body.classList.contains("tg-fullscreen");
  const top = oy + (fullscreen ? 110 : 70);
  card.style.position = "fixed";
  card.style.left = "50%";
  card.style.top = top + "px";
  card.style.bottom = "auto";
  card.style.transform = "translateX(-50%)";
  card.style.maxHeight = Math.max(120, vh - (fullscreen ? 122 : 82)) + "px";
  card.style.overflowY = "auto";
}

function openDemoDialog(title, caption, editIndex) {
  editor.demoTitle = title || "";
  editor.demoCaption = caption || "";
  editor.demoApplied = false;
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  $("demo-title").value = editor.demoTitle;
  $("demo-caption").value = editor.demoCaption;
  $("demo-dialog").classList.remove("hidden");
  editor.mode = "demotivator";
  requestAnimationFrame(positionDemoDialog);
  syncEditorUI();
}

function applyDemo() {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "demotivator") {
      op.title = editor.demoTitle;
      op.caption = editor.demoCaption;
    }
  } else if (editor.demoTitle || editor.demoCaption) {
    const ok = addLayer({ type: "demotivator", title: editor.demoTitle, caption: editor.demoCaption });
    if (ok) editor.editingLayerIndex = editor.activeLayer;
  }
  editor.demoApplied = true;
}

$("btn-demotivator").addEventListener("click", () => {
  openDemoDialog("", "", null);
});

$("btn-demo-cancel").addEventListener("click", () => {
  $("demo-dialog").classList.add("hidden");
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});

$("demo-title").addEventListener("focus", positionDemoDialog);
$("demo-caption").addEventListener("focus", positionDemoDialog);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", positionDemoDialog);
  window.visualViewport.addEventListener("scroll", positionDemoDialog);
}

$("btn-demo-confirm").addEventListener("click", () => {
  editor.demoTitle = $("demo-title").value.trim();
  editor.demoCaption = $("demo-caption").value.trim();
  $("demo-dialog").classList.add("hidden");
  editor.demoApplied = false;
  editor.mode = "demotivator-preview";
  syncEditorUI();
  renderEditor();
});

$("btn-demo-edit").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});

$("btn-demo-apply").addEventListener("click", () => {
  $("demo-title").value = editor.demoTitle;
  $("demo-caption").value = editor.demoCaption;
  $("demo-dialog").classList.remove("hidden");
  editor.mode = "demotivator";
  positionDemoDialog();
  syncEditorUI();
});

$("btn-demo-done").addEventListener("click", () => {
  if (!editor.demoApplied) applyDemo();
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});

function syncWatermarkUI() {
  $("wm-koto").classList.toggle("active", editor.watermarkPreview === WM_KOTO);
  $("wm-llun").classList.toggle("active", editor.watermarkPreview === WM_LLUN);
  $("wm-size").value = editor.watermarkSize;
}

$("btn-watermark").addEventListener("click", () => {
  editor.editingLayerIndex = null;
  editor.watermarkPreview = WM_KOTO;
  editor.watermarkSize = 14;
  editor.mode = "watermark";
  syncWatermarkUI();
  syncEditorUI();
  renderEditor();
});

$("wm-koto").addEventListener("click", () => {
  editor.watermarkPreview = WM_KOTO;
  syncWatermarkUI();
  renderEditor();
});

$("wm-llun").addEventListener("click", () => {
  editor.watermarkPreview = WM_LLUN;
  syncWatermarkUI();
  renderEditor();
});

$("wm-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  syncEditorUI();
  renderEditor();
});

$("wm-size").addEventListener("input", (e) => {
  editor.watermarkSize = Number(e.target.value);
  renderEditor();
});

$("wm-apply").addEventListener("click", () => {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "watermark") {
      op.text = editor.watermarkPreview;
      op.size = editor.watermarkSize;
    }
    editor.editingLayerIndex = null;
  } else {
    addLayer({ type: "watermark", text: editor.watermarkPreview, size: editor.watermarkSize });
  }
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-blur").addEventListener("click", () => {
  editor.editingLayerIndex = null;
  editor.blurDragBase = null;
  editor.blurAdjusting = false;
  editor.blurStrength = 60;
  editor.blurRadius = 35;
  editor.blurTransition = 25;
  editor.blurCenter = { x: 0.5, y: 0.5 };
  editor.mode = "blur";
  $("blur-strength").value = 60;
  $("blur-radius").value = 35;
  $("blur-transition").value = 25;
  syncEditorUI();
  renderEditor();
});

function syncBlurSliders() {
  $("blur-strength").value = editor.blurStrength;
  $("blur-radius").value = editor.blurRadius;
  $("blur-transition").value = editor.blurTransition;
}

function beginBlurAdjust() {
  if (!editor.blurDragBase) {
    const baseLimit = editor.editingLayerIndex != null ? editor.editingLayerIndex - 1 : previewLimit();
    editor.blurDragBase = buildComposite(baseLimit);
  }
  editor.blurAdjusting = true;
}

["blur-strength", "blur-radius", "blur-transition"].forEach((id) => {
  const el = $(id);
  el.addEventListener("input", (e) => {
    if (id === "blur-strength") editor.blurStrength = Number(e.target.value);
    if (id === "blur-radius") editor.blurRadius = Number(e.target.value);
    if (id === "blur-transition") editor.blurTransition = Number(e.target.value);
    beginBlurAdjust();
    renderEditor();
  });
  el.addEventListener("change", (e) => {
    if (id === "blur-strength") editor.blurStrength = Number(e.target.value);
    if (id === "blur-radius") editor.blurRadius = Number(e.target.value);
    if (id === "blur-transition") editor.blurTransition = Number(e.target.value);
    editor.blurAdjusting = false;
    editor.blurDragBase = null;
    renderEditor();
  });
});

$("btn-blur-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.blurDragBase = null;
  editor.blurAdjusting = false;
  syncEditorUI();
  renderEditor();
});

$("btn-blur-apply").addEventListener("click", () => {
  const params = {
    type: "blur",
    strength: editor.blurStrength,
    radius: editor.blurRadius,
    transition: editor.blurTransition,
    cx: editor.blurCenter.x,
    cy: editor.blurCenter.y,
  };
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "blur") Object.assign(op, params);
    editor.editingLayerIndex = null;
  } else {
    addLayer(params);
  }
  editor.mode = null;
  editor.blurDragBase = null;
  editor.blurAdjusting = false;
  syncEditorUI();
  renderEditor();
});

function syncExpandUI() {
  $("expand-top").classList.toggle("active", editor.expandSide === "top");
  $("expand-bottom").classList.toggle("active", editor.expandSide === "bottom");
  $("expand-color").value = editor.expandColor;
  $("expand-height").value = editor.expandHeight;
}

function openExpandPanel(editIndex) {
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  if (editIndex == null) {
    editor.expandSide = "top";
    editor.expandHeight = 10;
    editor.expandColor = "#ffffff";
  }
  const baseLimit = editIndex != null ? editIndex - 1 : previewLimit();
  editor.expandBase = buildComposite(baseLimit);
  editor.mode = "expand";
  syncExpandUI();
  syncEditorUI();
  renderEditor();
}


function syncExpandUI() {
  $("expand-top").classList.toggle("active", editor.expandSide === "top");
  $("expand-bottom").classList.toggle("active", editor.expandSide === "bottom");
  $("expand-color").value = editor.expandColor;
  $("expand-height").value = editor.expandHeight;
}

function openExpandPanel(editIndex) {
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  if (editIndex == null) {
    editor.expandSide = "top";
    editor.expandHeight = 10;
    editor.expandColor = "#ffffff";
  }
  const baseLimit = editIndex != null ? editIndex - 1 : previewLimit();
  editor.expandBase = buildComposite(baseLimit);
  editor.mode = "expand";
  syncExpandUI();
  syncEditorUI();
  renderEditor();
}

$("btn-expand").addEventListener("click", () => openExpandPanel(null));

$("expand-top").addEventListener("click", () => {
  editor.expandSide = "top";
  syncExpandUI();
  renderEditor();
});
$("expand-bottom").addEventListener("click", () => {
  editor.expandSide = "bottom";
  syncExpandUI();
  renderEditor();
});
$("expand-color").addEventListener("input", (e) => {
  editor.expandColor = e.target.value;
  renderEditor();
});
$("expand-height").addEventListener("input", (e) => {
  editor.expandHeight = Number(e.target.value);
  renderEditor();
});
$("btn-expand-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.expandBase = null;
  syncEditorUI();
  renderEditor();
});
$("btn-expand-apply").addEventListener("click", () => {
  const params = { type: "expand", side: editor.expandSide, height: editor.expandHeight, color: editor.expandColor };
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "expand") Object.assign(op, params);
    editor.editingLayerIndex = null;
  } else if (editor.expandHeight > 0) {
    addLayer(params);
  }
  editor.mode = null;
  editor.expandBase = null;
  syncEditorUI();
  renderEditor();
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
  if (!navigator.share) return "unsupported";
  try {
    if (navigator.canShare && !navigator.canShare({ files: [file] })) return "unsupported";
  } catch (e) {
    /* try share anyway */
  }
  try {
    await navigator.share({ files: [file] });
    return "ok";
  } catch (err) {
    if (err && err.name === "AbortError") return "cancelled";
    return "failed";
  }
}

function execCopyImage(dataURL) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { host.remove(); } catch (e) { /* ignore */ }
      try { window.getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
      resolve(ok);
    };
    const host = document.createElement("div");
    host.contentEditable = "true";
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;";
    const img = new Image();
    img.src = dataURL;
    host.appendChild(img);
    document.body.appendChild(host);
    const doCopy = () => {
      if (done) return;
      try {
        const range = document.createRange();
        range.selectNodeContents(host);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const ok = document.execCommand("copy");
        finish(!!ok);
      } catch (e) {
        finish(false);
      }
    };
    img.onload = () => setTimeout(doCopy, 0);
    img.onerror = () => finish(false);
    setTimeout(doCopy, 120);
  });
}

function tryClipboardBlob(blob) {
  return new Promise(async (resolve) => {
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { resolve(false); return; }
    let file = null;
    try { file = new File([blob], "image.png", { type: "image/png" }); } catch (e) { file = null; }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file || blob })]);
      resolve(true);
      return;
    } catch (e) { /* try with text */ }
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "image/png": file || blob,
        "text/plain": new Blob(["картинка"], { type: "text/plain" }),
      })]);
      resolve(true);
    } catch (e) {
      resolve(false);
    }
  });
}

function downscalePng(dataURL, maxSide) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      if (scale >= 1) { resolve(null); return; }
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      c.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const x = c.getContext("2d");
      x.imageSmoothingEnabled = true;
      x.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => resolve(blob), "image/png");
    };
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
}

async function copyImage(dataURL) {
  const blob = dataURLtoBlob(dataURL);
  if (await tryClipboardBlob(blob)) return "full";
  for (const side of [900, 700, 500]) {
    const small = await downscalePng(dataURL, side);
    if (small && await tryClipboardBlob(small)) return "small";
  }
  if (navigator.clipboard && window.ClipboardItem) {
    try {
      const html = '<img src="' + dataURL + '">';
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob(["картинка"], { type: "text/plain" }),
      })]);
      return "html";
    } catch (e) { /* exec fallback */ }
  }
  return (await execCopyImage(dataURL)) ? "exec" : false;
}

function isAndroidPlatform() {
  return isAndroid || !!(tg && tg.platform === "android");
}

function showAndroidNotice() {
  const el = $("android-notice");
  if (el) el.classList.remove("hidden");
}

$("android-notice-close").addEventListener("click", () => {
  $("android-notice").classList.add("hidden");
});

async function saveAction(dataURL, filename) {
  if (isIOS) {
    let file;
    try { file = dataURLtoFile(dataURL, filename); } catch (e) { downloadBlob(dataURL, filename); return; }
    const r = await tryShareFile(file);
    if (r === "ok" || r === "cancelled") return;
    downloadBlob(dataURL, filename);
    return;
  }

  if (isAndroidPlatform()) {
    showAndroidNotice();
    return;
  }

  if (await copyImage(dataURL)) return;
  downloadBlob(dataURL, filename);
}

function makeHeartImage() {
  const img = document.createElement("img");
  img.src = "img/heart.png?v=1.54";
  img.className = "heart-pic";
  img.alt = "";
  return img;
}

function celebrateHearts() {
  const wrap = document.createElement("div");
  wrap.className = "celebrate-hearts";
  document.body.appendChild(wrap);
  for (let i = 0; i < 26; i++) {
    const h = document.createElement("span");
    h.className = "celebrate-heart";
    h.appendChild(makeHeartImage());
    h.style.left = (Math.random() * 100) + "%";
    h.style.fontSize = (14 + Math.random() * 22) + "px";
    h.style.animationDelay = (Math.random() * 0.5) + "s";
    h.style.animationDuration = (1.1 + Math.random() * 0.8) + "s";
    wrap.appendChild(h);
  }
  setTimeout(() => wrap.remove(), 2800);
}

let hapticTimers = [];
function hapticSeries(kind) {
  try {
    if (!tg || !tg.HapticFeedback) return;
    hapticTimers.forEach((t) => clearTimeout(t));
    hapticTimers = [];
    const duration = 380;
    const count = 16;
    for (let i = 0; i < count; i++) {
      const p = i / (count - 1);
      const delay = Math.round(duration * p);
      const type = i % 4 === 0 ? "light" : "soft";
      const timer = setTimeout(() => {
        try {
          tg.HapticFeedback.impactOccurred(type);
        } catch (e) {
          try { tg.HapticFeedback.impactOccurred("light"); } catch (err) { /* ignore */ }
        }
      }, delay);
      hapticTimers.push(timer);
    }
  } catch (e) { /* ignore */ }
}

function openHearts() {
  const wrap = document.createElement("div");
  wrap.className = "open-hearts";
  document.body.appendChild(wrap);
  const rect = editorCanvas.getBoundingClientRect();
  const cx = rect.width ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const cy = rect.height ? rect.top + rect.height / 2 : window.innerHeight / 2;
  for (let i = 0; i < 22; i++) {
    const h = document.createElement("span");
    h.className = "open-heart";
    h.appendChild(makeHeartImage());
    h.style.left = cx + "px";
    h.style.top = cy + "px";
    h.style.fontSize = (14 + Math.random() * 20) + "px";
    const ang = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 180;
    h.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    h.style.setProperty("--dy", Math.sin(ang) * dist + "px");
    h.style.setProperty("--rot", (Math.random() * 60 - 30) + "deg");
    h.style.setProperty("--delay", (Math.random() * 0.08) + "s");
    wrap.appendChild(h);
  }
  setTimeout(() => wrap.remove(), 1600);
}

function setSaveLabel() {
  const btn = $("btn-editor-save");
  if (btn) btn.textContent = isMobile ? "Сохранить" : "Копировать";
}

$("btn-editor-save").addEventListener("click", async () => {
  if (!editor.image || editor.mode === "crop") return;
  if (isAndroidPlatform()) {
    showAndroidNotice();
    return;
  }
  hapticTap();
  editor.texts.forEach(trimTextEnd);
  renderEditor();
  try {
    await saveAction(editorCanvas.toDataURL("image/png"), "picture.png");
    celebrateHearts();
    hapticSeries("save");
  } catch (e) {
    toast("не удалось сохранить, попробуй ещё");
  }
});

function applyZoomTransform() {
  if (editor.mode !== "zoom") { editorCanvas.style.transform = ""; return; }
  clampZoomPan();
  editorCanvas.style.transformOrigin = "center center";
  editorCanvas.style.transform = "translate(" + editor.zoomX + "px," + editor.zoomY + "px) scale(" + editor.zoomScale + ")";
}

function resetZoomView() {
  editor.zoomScale = 1;
  editor.zoomX = 0;
  editor.zoomY = 0;
  editorCanvas.style.transform = "";
}

$("btn-zoom").addEventListener("click", () => {
  if (!editor.image) return;
  editor.mode = "zoom";
  resetZoomView();
  syncEditorUI();
  renderEditor();
});

$("btn-zoom-close").addEventListener("click", () => {
  editor.mode = null;
  resetZoomView();
  syncEditorUI();
  renderEditor();
});

const zoomPointers = new Map();
let zoomStartDist = 0;
let zoomStartScale = 1;
let zoomStartCenter = null;
let zoomStartPan = { x: 0, y: 0 };
let zoomStartPoint = null;

function clampZoomPan() {
  const w = editorCanvas.clientWidth || editorCanvas.width;
  const h = editorCanvas.clientHeight || editorCanvas.height;
  const maxX = Math.max(0, (w * editor.zoomScale - w) / 2);
  const maxY = Math.max(0, (h * editor.zoomScale - h) / 2);
  editor.zoomX = Math.max(-maxX, Math.min(maxX, editor.zoomX));
  editor.zoomY = Math.max(-maxY, Math.min(maxY, editor.zoomY));
}

editorCanvas.addEventListener("pointerdown", (e) => {
  if (editor.mode !== "zoom") return;
  editor.zoomHoldMoved = false;
  zoomPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { editorCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (zoomPointers.size === 1) {
    zoomStartPoint = { x: e.clientX, y: e.clientY };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
  } else if (zoomPointers.size === 2) {
    const pts = Array.from(zoomPointers.values());
    zoomStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    zoomStartScale = editor.zoomScale;
    zoomStartCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
  }
});

editorCanvas.addEventListener("pointermove", (e) => {
  if (editor.mode !== "zoom" || !zoomPointers.has(e.pointerId)) return;
  if (zoomStartPoint && Math.hypot(e.clientX - zoomStartPoint.x, e.clientY - zoomStartPoint.y) > 8) {
    editor.zoomHoldMoved = true;
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  }
  zoomPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (zoomPointers.size >= 2 && zoomStartCenter) {
    const pts = Array.from(zoomPointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    editor.zoomScale = Math.max(1, Math.min(5, zoomStartScale * (dist / zoomStartDist)));
    editor.zoomX = zoomStartPan.x + (center.x - zoomStartCenter.x);
    editor.zoomY = zoomStartPan.y + (center.y - zoomStartCenter.y);
    clampZoomPan();
    applyZoomTransform();
  } else if (zoomStartPoint) {
    editor.zoomX = zoomStartPan.x + (e.clientX - zoomStartPoint.x);
    editor.zoomY = zoomStartPan.y + (e.clientY - zoomStartPoint.y);
    clampZoomPan();
    applyZoomTransform();
  }
});

function zoomPointerEnd(e) {
  if (editor.mode !== "zoom") return;
  zoomPointers.delete(e.pointerId);
  if (zoomPointers.size === 1) {
    const p = Array.from(zoomPointers.values())[0];
    zoomStartPoint = { x: p.x, y: p.y };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
    zoomStartCenter = null;
  } else if (zoomPointers.size === 0) {
    zoomStartPoint = null;
    zoomStartCenter = null;
  }
}
editorCanvas.addEventListener("pointerup", zoomPointerEnd);
editorCanvas.addEventListener("pointercancel", zoomPointerEnd);

editorCanvas.addEventListener("wheel", (e) => {
  if (editor.mode !== "zoom") return;
  e.preventDefault();
  editor.zoomScale = Math.max(1, Math.min(5, editor.zoomScale * (e.deltaY < 0 ? 1.08 : 0.92)));
  clampZoomPan();
  applyZoomTransform();
}, { passive: false });

// ---------- Инициализация ----------
async function init() {
  if (document.fonts && document.fonts.load) {
    Promise.race([
      Promise.all(Object.values(FONTS).filter((f) => f.load).map((f) => document.fonts.load(f.load).catch(() => null))),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]).then(() => Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 500))]))
      .then(() => { if (editor.image) renderEditor(); })
      .catch(() => {});
  }

  $("editor-size").max = String(SIZE_STEPS.length - 1);
  buildTicks($("size-ticks"), SIZE_STEPS.length);
  buildTicks($("stroke-ticks"), STROKE_STEPS.length);
  setSaveLabel();
  syncEditorUI();
  randomizeTopbar();
  startMarquee($("decor-track"));
  startMarquee($("decor-track-bottom"));
  requestAnimationFrame(marqueeTick);
  setTimeout(() => setMenuPage(editor.menuPage || 0, false), 60);
  setTimeout(positionOrbit, 50);
  window.addEventListener("resize", () => setTimeout(positionOrbit, 0));
  if (isAndroidPlatform()) setTimeout(showAndroidNotice, 250);
}

init();
