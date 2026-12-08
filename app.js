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

// ---------- Константы ----------
const FONT_STACK = '"Anton", "Impact", "Arial Black", "Arial", sans-serif';

const FONTS = {
  impact:     { label: "Impact",       weight: 400, css: '"Impact", "Anton", "Roboto Condensed", "Arial Narrow", "sans-serif-condensed", "Arial Black", sans-serif', load: '400 100px "Impact"' },
  arial:      { label: "Arial",        weight: 700, css: '"Arial Black", "Arial", "Helvetica", sans-serif', load: null },
  comic:      { label: "Comic",        weight: 700, css: '"Comic Neue", "Comic Sans MS", "Comic Sans", cursive', load: '700 100px "Comic Neue"' },
  gnomoria:   { label: "Gnomoria",     weight: 400, css: '"Gnomoria", "Impact", "Anton", sans-serif', load: '400 100px "Gnomoria"' },
  tahoma:     { label: "Tahoma",       weight: 400, css: '"AppUI", Tahoma, Verdana, sans-serif', load: '400 100px "AppUI"' },
  cour:       { label: "Courier",      weight: 400, css: '"AppMono", "Courier New", Courier, monospace', load: '400 100px "AppMono"' },
  roboto:     { label: "Roboto Cond",  weight: 700, css: '"Roboto Condensed", "Arial Narrow", sans-serif', load: '700 100px "Roboto Condensed"' },
  lobster:    { label: "Lobster",      weight: 400, css: '"Lobster", "Anton", cursive', load: '400 100px "Lobster"' },
};

const SIZE_STEPS = [2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10, 10.5, 11, 11.5, 12, 12.5, 13, 13.5, 14, 14.5, 15, 15.5, 16, 18, 20, 23, 26, 30, 34, 38];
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
  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
  ctx.restore();
  return c;
}

function flipComposite(cv) {
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(cv.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(cv, 0, 0);
  ctx.restore();
  return c;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  words.forEach((word) => {
    const test = cur ? cur + " " + word : word;
    if (ctx.measureText(test).width <= maxWidth || !cur) cur = test;
    else { lines.push(cur); cur = word; }
  });
  if (cur) lines.push(cur);
  return lines;
}

function demotivatorComposite(cv, op) {
  const pad = Math.round(cv.width * 0.05);
  const border = Math.max(4, Math.round(cv.width * 0.01));
  const titleSize = Math.round(cv.width * 0.075);
  const captionSize = Math.round(cv.width * 0.038);
  const maxW = cv.width - pad * 2;
  const probe = document.createElement("canvas").getContext("2d");

  probe.font = "bold " + titleSize + 'px "Times New Roman", Times, serif';
  const titleLines = op.title ? wrapCanvasText(probe, op.title.toUpperCase(), maxW) : [];
  probe.font = captionSize + "px Arial, Helvetica, sans-serif";
  const capLines = op.caption ? wrapCanvasText(probe, op.caption, maxW) : [];

  const titleH = titleLines.length * titleSize * 1.15;
  const capH = capLines.length * captionSize * 1.35;
  const outW = cv.width + pad * 2 + border * 2;
  const outH = cv.height + pad * 2 + border * 2 + titleH + capH + pad;

  const c = document.createElement("canvas");
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, outW, outH);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(pad, pad, cv.width + border * 2, cv.height + border * 2);
  ctx.drawImage(cv, pad + border, pad + border);

  let y = pad + border + cv.height + border + titleSize;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "bold " + titleSize + 'px "Times New Roman", Times, serif';
  titleLines.forEach((line) => { ctx.fillText(line, outW / 2, y); y += titleSize * 1.15; });
  y += captionSize * 0.35;
  ctx.font = captionSize + "px Arial, Helvetica, sans-serif";
  capLines.forEach((line) => { ctx.fillText(line, outW / 2, y); y += captionSize * 1.35; });
  return c;
}

function watermarkComposite(cv, op) {
  if (!op.text) return cv;
  const size = Math.max(10, Math.min(28, Number(op.size) || 14));
  const tmp = document.createElement("canvas");
  const tctx = tmp.getContext("2d");
  tctx.font = size + "px Arial, Helvetica, sans-serif";
  const tw = Math.ceil(tctx.measureText(op.text).width) + 8;
  const th = Math.ceil(size * 1.4) + 4;
  if (tw < 1 || th < 1) return cv;
  tmp.width = tw;
  tmp.height = th;
  const ctx2 = tmp.getContext("2d");
  ctx2.font = size + "px Arial, Helvetica, sans-serif";
  ctx2.textAlign = "left";
  ctx2.textBaseline = "top";
  ctx2.lineJoin = "round";
  ctx2.lineWidth = Math.max(2, size * 0.3);
  ctx2.strokeStyle = "#000000";
  ctx2.fillStyle = "#ffffff";
  ctx2.strokeText(op.text, 4, 2);
  ctx2.fillText(op.text, 4, 2);

  const c = copyCanvas(cv);
  const ctx = c.getContext("2d");
  const scale = Math.min(2, (cv.width - 20) / tmp.width);
  const dw = Math.round(tmp.width * scale);
  const dh = Math.round(tmp.height * scale);
  const pad = Math.max(6, Math.round(size * 0.5));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, cv.width - dw - pad, cv.height - dh - pad, dw, dh);
  ctx.restore();
  return c;
}

function boxBlurCanvas(cv, radius) {
  const w = Math.max(1, Math.round(cv.width * 0.32));
  const h = Math.max(1, Math.round(cv.height * 0.32));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.drawImage(cv, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < 3; pass++) {
    const tmp = new Uint8ClampedArray(d.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          if (xx < 0 || xx >= w) continue;
          const i = (y * w + xx) * 4;
          sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
        }
        const o = (y * w + x) * 4;
        tmp[o] = sr / n; tmp[o + 1] = sg / n; tmp[o + 2] = sb / n; tmp[o + 3] = 255;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          if (yy < 0 || yy >= h) continue;
          const i = (yy * w + x) * 4;
          sr += tmp[i]; sg += tmp[i + 1]; sb += tmp[i + 2]; n++;
        }
        const o = (y * w + x) * 4;
        d[o] = sr / n; d[o + 1] = sg / n; d[o + 2] = sb / n; d[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = document.createElement("canvas");
  out.width = cv.width; out.height = cv.height;
  const octx = out.getContext("2d");
  octx.imageSmoothingEnabled = true;
  octx.drawImage(c, 0, 0, cv.width, cv.height);
  return out;
}

function backgroundBlurComposite(cv, op) {
  const strength = op.strength || 0;
  if (!strength) return cv;
  const W = cv.width, H = cv.height;
  const t = Math.max(0, Math.min(1, strength / 100));

  const blurRadius = 1 + t * Math.max(3, Math.round(Math.min(W, H) * 0.025));
  const blurred = boxBlurCanvas(cv, blurRadius);

  const minSide = Math.min(W, H);
  const cx = (op.cx != null ? op.cx : 0.5) * W;
  const cy = (op.cy != null ? op.cy : 0.5) * H;
  const r = Math.max(0, (op.radius != null ? op.radius : 35)) / 100 * minSide;
  const tr = Math.max(0, (op.transition != null ? op.transition : 25)) / 100 * minSide;

  const mask = document.createElement("canvas");
  mask.width = W; mask.height = H;
  const mctx = mask.getContext("2d");
  if (r <= 0.5 && tr <= 0.5) {
    mctx.fillStyle = "#ffffff";
  } else {
    const grad = mctx.createRadialGradient(cx, cy, Math.max(0, r), cx, cy, Math.max(r + 1, r + tr));
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(1, "rgba(255,255,255,255)");
    mctx.fillStyle = grad;
  }
  mctx.fillRect(0, 0, W, H);

  const bg = copyCanvas(blurred);
  const bgc = bg.getContext("2d");
  bgc.globalCompositeOperation = "destination-in";
  bgc.drawImage(mask, 0, 0);

  const out = copyCanvas(cv);
  out.getContext("2d").drawImage(bg, 0, 0);
  return out;
}

function expandComposite(cv, op) {
  const h = Math.max(0, Math.round(cv.height * (op.height || 0) / 100));
  if (!h) return cv;
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height + h;
  const x = c.getContext("2d");
  x.fillStyle = op.color || "#ffffff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(cv, 0, op.side === "top" ? h : 0);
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
const DEFAULT_TEXT = "ТЕКСТИК<3";

const WM_KOTO = "Котоматрица - kotomatrix.ru";
const WM_LLUN = "Ллунькартинка - t.me/llunlane";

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
const NSFW_URLS = {
  explicit: [
    "https://cdn.nekosapi.com/nekos-api/images/original/013117e7-2a90-4f93-9478-171b5beb2dbc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/655eeba7-5eb5-450a-aa67-cf706a081733.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/55c63bf3-ca67-461a-ba54-a25355bc7cbb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a8f5ade2-8645-413a-a422-5711a281be64.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3240bd59-4e50-4e09-a294-6626927aac55.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b778bc2f-76aa-457a-9c18-3156415a52a4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/671f7c5b-8a13-49fa-9dfc-e88d4df6ccc6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/131d7eed-a1c1-49bc-89d4-5fa137e62b06.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a8e6547e-4805-4388-a96b-8ee8d565b1de.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/da91b58d-98f1-4ae9-9409-0e71d8ead8f3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07c80950-75ba-4871-9b7a-19720041f380.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/50490407-58bd-40e2-9a17-eeee6268eb05.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c6963f72-d5ab-42ea-aa3b-cbaad2adfbf5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/487ad909-96b4-42a0-abc9-1582598bbc77.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/821289d7-f90b-4b45-88b4-7d77bbae1dfc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5f33b3d8-f1cb-4a88-b3d2-5838e980fa5f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e49651c7-9468-4b01-baa0-85969eb3c950.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/64444819-46f3-4eaa-ace6-7572edd2f02f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/00898b7b-926c-4853-adaa-624e91a7dfd7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f5ef4f01-7648-4736-a90a-2043249c313e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ffb6833-b160-41b0-9ca3-bb14fb82e388.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dbf4cd6e-e0c4-49be-b9f4-3969317ece7c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07fbc20b-baae-4f1d-a160-89fdd27f055c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fa51c0af-fc46-4d92-8cd3-8defeb08e20f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d0437c44-3a9d-4e6d-9b4b-6b9bd3654a38.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa66784d-bd40-4b1b-9676-fdaef8c385f9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ab5dcb54-f5d7-4c5e-b44c-035090123ef4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9e05b87f-6c22-4449-8ef9-3728eed72f1d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/14ef5eba-fc32-42c3-be07-847fc9eef17f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/30b031c7-4b59-4a93-b46c-e58299dda572.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/72646c19-90c9-4d7a-9d5b-799a0a7ecb53.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/617d8248-cb3b-4fe2-9779-2cb64ba08ac8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7ba15f50-1b3f-4699-a6b0-83801982cc63.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/407d2d6a-ab70-4ed3-9016-a25cd17790d7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b434581b-063a-4bba-9f8c-04bccadc00bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/77a5e60e-a88d-42d1-b1ba-34769c6606f4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/033dc0f4-f65d-4c9f-9cb9-75c0c9dd4643.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/94df8dea-4e61-4a84-9271-d0378f2aaefe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ca5be13-9d06-4c2c-87ca-07d9ba19dbdf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5996322e-8dbc-4329-bd6d-bbc40af50458.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/176e7fa4-34ac-438d-bec8-6b6d50a984dd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e31c7458-ae51-42b9-81e2-7845fe07f8c7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4ecb9ed5-22ac-44ee-9e2a-934dca109459.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ef11a228-bb21-45b8-8ec1-0c1577e2e496.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/362011a8-f284-4336-9f61-5ca3b0ebe618.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f056c088-d2ed-4370-a975-e80cb5487d96.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5087747e-e493-4f38-996e-05a4ea41e125.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fb088ed4-d9cd-4080-b69e-c833b14835e3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e70b15b9-24ef-4117-8872-37993479eeed.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6d540a55-8c15-4ef2-bcbe-86e636895f2f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5e573cd9-e320-431b-a8f8-2186f39c449b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aea091ed-10c4-45e8-990d-9ed7019477ed.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7ac591ab-d6ad-4ca2-a098-d239a8a5e59f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9507dd54-5d8a-4474-a2f3-ef9b2d9ec666.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7bb81766-3b0a-456c-99f2-d272bd7676cc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/abf3663f-fc0b-4dfe-b017-4d140274db6d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e5dcd8e6-7b34-4850-ac92-f663d58349c2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2cff997c-2b92-43a7-bedd-e2af37c79962.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/54f05e52-db5e-41bd-ac26-7ab46cca666c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74e431fb-aae9-4efa-b515-343302406f9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/508e62af-8543-474c-8987-7b6976053fcf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf117380-9c43-4f72-b5d2-79e61d91ab8a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8d26a86a-767e-40e6-993a-f40570e77534.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a8f7b248-7954-42b2-bf12-253be29ab808.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c54a068c-8a3d-42ab-ae90-99a24f359cb3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2f6f8e6c-580c-4545-b293-fd80fc23974e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0941a01-75cd-4ce3-8bf9-be80a61c312a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cb4d21d4-f103-40bf-9376-338fbc6d6c13.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1abd836e-9ee6-4f47-8f53-a26ab43f4941.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d70f818b-5e4a-4a43-b13b-f3e5922d18de.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/85a24dcd-1aad-4d80-9687-26088d2014a5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f5fb4f3-9db3-4f75-9df9-625d5e9e9740.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/343de274-cae7-406d-a531-a6add3dbb812.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/30d10574-a384-4ac4-91dc-c56052e0ddac.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1472262c-7e72-4487-8558-661a0d5dbd3e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7ac141b0-1238-41e7-a7c4-95bc09a21f05.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e5170173-cd9c-40b9-a99f-6a0621c238a4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f84dad34-f72f-49ec-b6a1-bbb86e8c050b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/15a1b39b-50c7-4420-a144-ad66db56b2c4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a1fc891-3c59-4465-b800-705bbcf58624.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7cba5609-cbdc-48de-a702-cc3d56220e26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7d24661-f53f-4622-a5ab-bca097e60e33.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1965c426-3fe7-4147-a9a4-7d4bbec89f10.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d9a9e001-131d-4cd4-baf9-1675f57098f2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d90ae656-72ea-49a2-bc29-fddfbe04d80e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a6807b27-23d2-4955-a4de-59c713eb6b72.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/17f722da-9d9e-4bc3-92c4-4a0c1c5f4a72.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7c2df558-84fe-4a0b-b330-527f33e55207.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fa0453ff-304b-4623-8446-8bc9951ad6db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eadc9879-0704-4dc2-aa2d-36412055e472.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07c608e6-599a-4df1-be61-b1fa86cb5bff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d7d3fbd-f001-4af0-9da2-f3ec6a01f911.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e97b3814-9231-484e-a837-32e88ee737dd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6de045ab-d06a-409e-9fff-cb7a80f19438.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5a7af0ad-237c-4909-bf52-05aba98dc3a8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b10cabc0-1fdb-4a2d-b7d2-56b73d9623f0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8f244f7c-eff3-4085-b5d1-441a8ece8707.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ccc9f3db-c7e9-450b-9bdd-2b1dab94ec22.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d1db0a1b-af52-4219-8874-003cf2e7138e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/293db401-3ac3-4cbe-b798-0306671b4630.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a44063fb-b82b-41a4-9eff-d7a32fb87cc4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5e1ef168-816f-4b07-a81c-093570bba4e9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cc2fc144-4fea-41fd-951b-341b54a161f3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fd471f8b-834d-4794-9bee-0ffaa71cb9bd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5bd3beb5-a091-4624-ace1-9df60232a38d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71cc3794-f816-49c5-97d7-a7780f6a3082.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5885628a-1d74-4b83-bb62-ecef85a098d5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6a077200-485f-4796-a01c-d5a311830b2b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/faef285b-8fe9-41d8-82d1-8f858791ebca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/925b2dcb-716c-4bdb-8eb0-9303ec271cea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11391f25-b079-481b-9679-17b69fb03472.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a4a2590-e67b-4dae-8d3e-1b23b78f4278.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/218d741f-cee6-4965-b0f0-4de276b0dace.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0dc5cb34-9e33-4f3a-bf43-32303051b381.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf9073a4-f4b4-4c3c-9db7-80991cd69e88.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5be89cf2-003d-419b-895d-ca079a4f34ec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ab9039f5-b2de-42ba-b08b-dc73100e8391.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f2b17a4-30a8-48db-81e9-24a96c852b22.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4aaced1a-9bcb-4763-9968-243d3c24a4eb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0f8cba57-dbfa-4d95-9ae4-cac27483e13d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a4ee9964-9dbb-4baa-8522-1668c58099f8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/31bfe7b9-49be-4239-a55b-4ae7fc1e04f5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e2d9b6aa-1c39-43c7-881e-e26dfe768afa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ffb17eb1-22ba-45c7-ba93-5fd5b2e32c53.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/27a645dd-18da-4a93-8943-956bec72040c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b3aeb4e9-c122-447f-9f95-1fd6216f6d54.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b4a4e7f1-e76e-4940-89f3-ea5490f51177.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d684e346-dcc8-45ab-b47f-34f24ab18401.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/59c6b4f9-30bc-499d-95b7-2049396c21ec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/95f9acea-0b0e-45ba-a651-cf1b6ebbbf80.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/887cbca3-2fd5-4eb5-b052-6cdaa9b350a2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5c70f95b-0ff2-4a2f-ba15-f412221bc2f1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f8186f67-9469-4f89-8387-c03b32549dab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/adf4c84e-b6f3-4b24-8d7d-71d52188a812.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9b50a0a6-1481-4d33-b760-bd6c634e6eea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ec2fbf66-58fa-4f3c-8ece-90d8b885a086.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1264e666-c8fc-47eb-9ef6-9d7a6a748e93.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/489cefbe-6d14-4761-a920-6dcb620ec371.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0469f478-7887-4198-93be-23de954444d6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0a5b0469-6bf1-4aac-823c-1c8b39d3891c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f7e15fbe-0b69-48c6-96aa-3a50fe77c7f7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5c52f742-c39d-4ce7-a65c-66cc4051b522.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/701a05a6-d69e-4eef-ad68-3cea7c0f3acc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/467006b4-d650-4efe-ac14-0f27787c7fd0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cb8a3e23-02b3-4d5d-8c29-cc5f60d0067a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c8f6a45-cc2d-4f37-8f1b-cdca129b1907.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/83804b79-6efc-46f5-9cb6-11174b415ba8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/16872b56-b07b-49d1-b678-b7b539bfbb9f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f58246df-a7fe-4031-acb8-bad12aeab65b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9cd9e3ea-d59d-45e0-89a5-001d189504c1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/43c1656f-1171-4560-8a84-118699f1aaaf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/550a423c-fb50-4ac6-8020-ab6518369986.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f13518f3-6efb-43cb-b6e3-66becf90b5d4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fc7af253-14ef-49e8-badc-867c2f0e2625.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/55d2747e-094a-4858-b0f9-1bffbf3677bc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fb097006-46ee-4667-8917-be51e44983cb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ae48a2fa-ffa7-4a29-a2c4-e90d144ec2b2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e9cd8cb2-d1e7-4e98-9aa8-956ec6cd54da.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2f78c4f1-2287-46d9-adf8-8d032d7ebbc1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c2b344c3-2e9a-4fba-b429-401a5c0d7b1f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/53dd0fc9-1f09-44c4-a33a-49b285f900d8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/28ede62d-1b10-48af-bbc7-9c48d7749d37.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6c48b35b-b9d9-4eaf-8bb3-162c97a85b8e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f68c67c3-1811-43c9-8992-de9ff7c27420.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/062dc389-1d14-4d15-ac2c-1f3a0294cb73.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1cdef2ed-7d11-4466-b10c-58850ec34bbb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/81ac3478-b678-40e6-a8cd-0162d240670d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7403c00a-6a60-4e5b-8e9b-2d4f191f2ea8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7d3a16d4-6e4a-467b-a669-b794629b0ada.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d3fe31c7-c31b-45a7-9e1b-e28e25a7fc16.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7c9e3b15-ce26-4da6-ae7a-2c205e687e7a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/33649968-22a8-41b0-a8a7-0bf8c26c3191.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5a327af0-ecec-4c9d-a352-bb1e55cd1f93.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5ef59663-59b0-400f-92c6-4e5dcf819d96.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9d8b8ccd-b611-4f97-acb6-8a4158d2c99b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ad73e67e-a62d-44e2-af6c-a7da18de31ec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e11a4a68-b588-4d37-9dd7-6aa0ac703276.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/abe7027c-204c-4c09-8fe7-6a47be25651f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7f3fb70-0304-4d83-a04f-0419607dc28c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/819e57b9-5521-4c74-aa99-c77fdc93b057.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71c0ece8-9a24-4a89-9132-0b7b796a104f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/af0eadfc-9f79-4d40-a487-6cf0830e3bc8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e2b9eaec-63fd-4cba-a5d6-8089cf8d0d9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2c2b87bf-7e03-49c5-be74-d1612f301798.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11e50fed-a3fd-4302-8941-47c6c85c3e6f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/481a5c83-7c7b-4463-a29e-12f2758d1c8e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0164e2aa-0913-4061-839d-fa45c90f1123.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7c0cfc73-f505-4c5d-9030-a9ecfa1cc39e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa9221e6-aeea-44cd-b9e4-ee7c97c777da.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a5932f9b-7b6a-4ff4-a4db-e17aeb3ee882.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/769799d4-0be4-4d6d-9a50-c8e0d2eb36b9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/229808f4-f620-47bf-9f51-f8de7a1a2b7e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2d6c95cb-826d-4a6a-a925-1ed3fee7b4ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a99dcc9-cd05-494e-8f35-35f31e3cb62c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4060bfa6-837c-4a4c-b201-0612ee9849e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d8fb7d44-0ff3-4f5a-9b92-2cc4a2deb1f2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/36d5f6a7-093f-456d-bd77-f11794005dc5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ce312a6-97aa-4b16-b339-fdbc6d781475.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ceeceba-1c1a-41d1-a107-894308bcd5bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1860375a-4a9f-4996-a666-09db1423026e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/00757648-b94e-494d-9d3b-6a8a56b0ac08.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2998f91e-e1b7-403c-9546-14c589ec5329.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/289681b8-7a75-4fb7-b56f-773e83714758.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d1c9d4c-1a90-420e-8255-860d4725103b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/baba60bc-9c52-440e-a992-5e3a398f7cb4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/31a9889d-4509-461c-8e64-b82c3838a479.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c671a0a-7824-4782-aab1-3f14d25105af.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9db2efaa-0d02-4da9-81b5-0f1d649d8500.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/47d67c21-724d-4fe5-b330-adce2be698f1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5539a1fd-4b04-4e64-a888-1dab667a7d7e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6fdd96ca-b9ba-492c-beae-0b65cff71b5e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1d7e8ece-e231-4bc8-b261-b36981364850.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4735cbbb-10f0-4016-9f8f-56e87fcbced6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4661a976-81b5-4366-8db0-8bb4f6fd6bf0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f4845766-1e51-4080-89e8-70e880b89ec2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0e998d78-5acd-4adc-9bfa-01d4d41b0538.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cbb3f205-a015-48c5-a661-e3b11fac2883.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d98c302f-00a5-4452-8313-238de72f200d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cb91c8f1-a74a-435c-92fa-591439013256.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0c7db551-f43a-40bd-aaad-94f4b4029a9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a8eed552-eb81-4288-8f67-552dceefe6bb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4da66379-cf4d-49d3-bd8d-40fefb12ac7b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d5f55d76-0aec-48f1-b4aa-6738d1cf9bad.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07608292-d493-4e17-9006-1aee5904241b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/084a990d-0072-4122-a0e7-181b0ef8ee83.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9a7f7cba-30f9-4d6a-96c3-fbe0e2c4b385.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd5500aa-9228-4135-aee8-cca95e8b3a0a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/39ff3d1e-4ee7-4c4a-b842-9b03476149d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8166dc14-507f-4290-9c90-bc42c22b8936.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/48238c92-d44c-4624-a90a-45a7364dd983.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3c36840e-a410-4354-8c95-86d5b70d24be.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/69d2a7aa-9764-4a8e-8d63-62e8f1998bdd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2139be96-e9cc-48e3-9496-f29c188fc6d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7691f0d-7990-4cf8-afc6-d96091123da8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b01de7f5-56e9-4c4c-aefd-2f8521e90ce2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8b1d94a9-a212-4fd3-9b0b-e05e6873384a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e912cae-e941-4b9f-bb7d-7840a9759533.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c08e8ea3-166d-45ca-8b42-e4220a165a5a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c541bf26-11a7-4b13-8eb5-2ed24d27afb0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ccc63235-7a1e-4899-a018-11f24975a244.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/48e8a3b2-8ff2-4d74-9f15-520604b5cbad.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3e9d08ab-57ec-4c05-8507-398e73a8d3ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/93c23ede-a733-4cea-8b15-9ee577b01230.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ab2f0675-b5a4-4ece-8cbc-1b95a1144a7d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e6865df2-8901-4ba0-b911-5ff680652d4b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2d46d8b8-c3dd-4169-926c-82afde405713.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ecb7ab7-d5e8-41ac-b167-d3c911bfb5ef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/196f186d-e9a4-45ab-a0f7-1f2d07279c6d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7cc852b0-8875-475b-b7dc-439e9c0a6ba1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bf0a654e-5b3f-4252-a744-11d0392a94db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d6ee052e-4c80-4cd4-a017-428fe46a6305.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f745b147-e8fa-4525-b24d-8f5b0640a0a7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6ff24209-7579-4656-bb80-5da4e979d420.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/03d70bf3-2c51-4009-9295-ea601aab1873.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0d7f0b48-993f-4306-a879-7627f07d6491.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bd85c1f0-2d32-4626-b0fd-e73c30557576.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/18a8b898-beac-4aec-80f1-65a66793d316.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e221bb7-2e86-46fe-bca0-61dd79652561.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3cf2b49a-af63-445a-b2b1-abab140e16cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f1e7cbc0-121c-4ec9-b66d-4c8bf5ee0723.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4bf2825e-d907-4f0a-aa47-73eaeacb228f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/97827c95-7aea-41e3-a433-4dd6ddfbfa06.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9642044b-e6c8-48b3-8689-344d9b96f2cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6d864fd8-61ae-49e4-b553-de6fd45f4193.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fb91bfbf-7f7d-4802-9fee-68561c7774dc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/899ae7c1-8973-4024-bd9c-1d389b8ae633.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d065dc9d-957e-43dd-90a4-6475102844b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/04795453-5813-4b30-95c8-a5519a363e30.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/78c0bef4-8c81-4136-8856-4f61a8a956c8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/20db8f58-9af7-44c8-9e45-ad20f038665f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c5b16ec3-38dd-487f-8a37-8ca8c54f938b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e19858f0-d988-4f96-94af-962be9b14371.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e68533cb-3879-4078-936f-4f7a7d44ceb0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9460636e-a2ee-4364-8405-8788c04a7229.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/05a32fdc-9234-489d-a578-63d1a3a8c278.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/192d9f71-d890-472e-b91e-e3a1dfdbb947.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/092f588d-e82b-478d-b465-4f6d164e6b6f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b0a1b054-3915-4a27-876b-265653a356e3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4b383f7b-fadf-46ec-ae60-e6cee5b6aae0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f122f3aa-e145-435f-a803-6a283af87b6f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/027ef6fc-88e7-44f8-9f8f-6fb1bb3435c8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f9d4b1ab-ace2-4ae5-ab2e-52c352b13d77.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7277c499-7e96-486c-a55b-e4368da952ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/383b52c5-f18d-401a-8ac8-7cd8cd360e44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ad26badb-6eca-4e7f-be26-bbd14b1c88ae.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/56ab72ba-d7d2-4ca4-a87c-829d26e856a6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/97677915-fc67-4c98-bd8e-58ad034fd751.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/68b2d11d-dfd0-4d4e-bfe3-262fdb098e34.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/875c2a34-7bbf-4475-b2ad-0333469faf50.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1dde8a6f-25a2-48af-9776-6934c9749aeb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2affbb64-a3e1-4b14-9715-550474ec60b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d825ada-a3ad-4973-92ea-e5abd2d401b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/042c29eb-9f4f-434b-bf4c-c65a7c57b38f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c641263c-4029-4832-b6bf-819268eed6b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ba0ca0fa-c1e8-4b41-8615-eb506eadac19.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5a11ea25-ef8f-45f4-a40c-6116c519fe91.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0b19c259-dda3-4a3c-8e79-2db956f28fc6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/153e8370-959c-4e29-be09-1362145ef49d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8738d0c2-713a-428c-a994-86c782137432.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8e264208-5017-442c-9950-a2383ccbe755.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e591e71a-2582-42c6-9d9a-d73180af1a63.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6da3b951-80a1-4eec-8d24-7140558844a2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d353be6d-bd09-4be3-a0dd-5708d66328eb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19c6a012-1909-42df-bf12-a60eb5a4b495.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d56f0029-3c5c-4e1c-9aa9-7a07e651769c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ce49bdf4-cffe-40c3-922d-64854fb86d07.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3205e9a9-c3f5-4f1e-9aff-4f2072e7f9b2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd1ea8d0-505e-4ead-b54d-afbbce703f00.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9bfe8225-ca9e-473b-bc9c-c7f76ff1b8d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a6812e38-71e6-4647-a76f-6f3aa181524a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9950560f-0417-4d45-a6b5-b76ddcb16a13.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b7567517-731e-4c5a-b481-ba1b74ecfcff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1859223b-1c24-4418-8523-94ec1877e577.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8bce95c1-8278-4b4f-9c93-44a2a9c704ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1773e28a-25f4-42f2-8bf0-aeff0c42fa17.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/50731b16-c21e-4441-a57b-449abe6bcb90.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/700f0dd2-1018-4e5d-b4a0-d8f18b7b6e3c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4b6cf362-2861-482e-a1e9-dfae0db996ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0790bff2-d5e5-4708-9501-b231f33043e8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7df441c6-1309-461d-a551-a3b8f14e6d7f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d804a81b-e65d-4e31-a56b-726f20792779.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9b8bc19f-d1b1-4855-b5db-c68d4bad7095.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ed826a7e-11dd-4a41-8fd7-dd24633424ee.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9e22e9b8-3c93-4f3b-9f8d-ead0548be6e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4343153a-459b-4109-b073-887cd881d804.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b6e299e-e8be-4dad-b1b8-28854fbd010c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e715fe46-4db1-46d7-bde7-068d3c7ab351.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e1e32a20-b546-487c-b891-a065a9ee1f9d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fd4d7de8-9d3a-463d-b599-c67b8a95920b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/530e5cd7-f90f-4a1f-acbd-61530ce55356.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c39545ac-57f7-4e99-b5ea-f6f2cc195f87.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b87c20e9-c524-4054-a5a1-9f66c041ba82.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b0fe3c61-c429-4e02-a3fb-b212f284ae7e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/06d619db-e97b-4b74-8875-6a3d965fc26c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7e1942c9-1ad1-4885-a431-6274f699b4f5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ca44b40-0670-470a-94e7-12e89dca9dce.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c88da28b-2100-4b8c-980c-fba35a499484.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e794faec-92f2-434a-bba6-e8910f43921c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c881f19d-2a14-4757-85c3-bece666e2466.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c0fbe47b-11b5-4383-a9d6-9ade48a2bcc3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b05623b0-35d3-4975-8bac-379694d95e15.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e68380ec-ea6a-4429-9a21-75ed93abac74.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4ddbbfb8-b852-4bb9-86e3-768013eb722c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08e5c396-bb33-44d1-914c-99776a1574cc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4fe3828a-e5e3-469d-9c8c-fb8490895e37.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a6c5065-6eaa-4605-afbd-7e942c9be9d7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/345f30c5-33cc-47dc-b60c-a71ea1e8fe6d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d760903e-02b3-4f4c-a6b2-9838ea36370e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bb4a140e-5faa-44e0-9256-10e2fa0a3444.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e1cc3857-8d3b-48cc-8afd-21e7fdc23b59.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/240d4924-9d3c-4740-9e0e-8ab97ef7eac4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a0aabb9a-ca17-45ba-ad72-5b34bea76dfe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e96511c3-c0f4-4b0f-b43d-1a62b88a84d0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/59357892-ca18-4393-9c55-40fd1baab7e2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0c1feda6-bf4b-4342-8303-3caf9339baf3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/feb8732c-a633-49be-8111-e9bf54065fc6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08d7d749-09d0-4b19-9616-fc03f3337a43.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1c3801bc-9c1d-43d5-bc0a-fe7e02a30e9b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/856c4a8b-db2e-4c09-a09a-d34aa5df5861.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/73e106d1-da2e-4438-8dfe-f9a94239b8ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/692c010e-61ce-413a-9214-4b8b14f2e91f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7ebdac7-0a2f-41f4-8b19-94319dfb8de0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/170f0c0d-ef67-4da8-b893-2c4bde255e0b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/02e4c1a7-128e-416c-bcae-033d3e4f7b83.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0f1b90ee-fe2e-4891-b28c-0583fa9c534c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fccdacc5-f7d4-4191-8355-59b0d4351049.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42f83e40-22d3-4f9a-ac2c-68da1c303277.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/402a3b5e-b22a-4a43-a6ee-9acdd9061cb4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c853ea3-f169-4e8c-8e2a-703ce3d95a79.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/38a5427c-b815-476f-ae2b-3f34ae002a73.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/67f86446-09d0-4a4b-b98b-991a70d33e89.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8e8e743f-06e5-41a6-8e4f-c921e90ee24b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/533f94b0-fdee-4635-8bdc-fd0bad1c821d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1207543b-1879-42f5-bf37-ccab5efefcd4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b9ac9d5a-9582-4926-baf7-0287940e8317.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7dde336-ad10-4a46-b398-0ffba1981bde.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b9b7a0b5-b8fc-4446-a649-31be1554e91d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b0bfc2e7-4d1b-4478-8ff7-0cf163cb240a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9f8467e1-b91a-42c0-9f0c-ca12f538984d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2108e480-048e-48e0-84f9-0522bafc40cb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2bc7280a-1df2-44e4-8ad7-b2d93662f150.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c377833b-f133-4003-ab91-79585f570b7e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9cbeb000-9ceb-436f-bb5e-867570133f65.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/441e2b63-3873-443c-afbb-0795d23c259a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b6ff282b-1b00-445c-847e-a66609cf92e7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/66ef0bc3-6a61-4b0a-a66c-48af6773ab6b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ae15987b-2670-4a31-a107-236c87225d00.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21ff25f4-2ede-47ae-aa5d-77813c886571.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e0216a35-adf8-42ca-86f3-26f254af3566.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/25230d2f-2a03-435e-8ca9-decde0533a68.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1ca562bb-ead2-4630-9f8a-8bbbec94fbff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a80fa145-901a-41e6-a093-2cff9c149f00.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6530c133-46fb-4e02-a29f-44408e1a4026.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d67bef3-3b84-4998-a473-5245ec546fa4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ccf58163-8d36-4e3a-a8f4-6ad0df8ebfab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7617e350-f5a2-441b-9bdb-3506fc1d8fbe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e94f86e8-14d3-4df1-8a43-35ac81ce6c09.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1d5a7347-bd42-487c-9b11-e9a5550dbb3b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/da96a3a6-dff3-44db-8200-b38f77141f03.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aaf7e08c-1352-4247-95d2-8ac50640b877.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/20080642-60e8-4328-8cdb-b59756cd5742.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d89f320b-cc82-4339-beff-cd7b0585dbe6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ddfb5549-8e97-4881-9a59-934eeb6b42f8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c10f5bc3-d40b-428c-87d2-bc25c646e6ac.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6dc2ff53-a16b-4acb-a2d0-66f1039bdeec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08ad7ce6-3b3b-406a-b761-57b2cbfaaee8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ac02e39e-fa32-496d-a9c1-b586fbcd398c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/076cedc5-24c4-4938-b3d7-420d2faa39c7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/feeddbdb-bc9c-419c-bfae-8b3cf2dc5e38.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8b24f1df-7f67-4215-a1d2-a12bd00d97a9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6103eb33-c2bb-40e4-be2c-2f6a7127d593.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3c9f751c-119d-4534-a59f-c61328566007.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/30619bb3-b33c-4d25-82de-f9ab35adb2db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/82b20afc-0dae-4a21-bfe5-e2dcec58b012.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0b76fa60-7680-43ba-920d-55d83175b857.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/282798fa-dc1d-47e0-ba45-7580ac4d28e4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/83317831-c516-4341-b999-145536366a37.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0acd676-53b1-4272-9bde-3c089bc2b7c3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3dcd2cc2-0231-49e6-ab97-755b150d56bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9a1797f9-4a84-40d5-9b48-ed07e0de0f82.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/88fa0946-1f99-442b-8efd-1532fce48ff1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/14d0d7cc-df5c-43cc-b265-266c10aaacbe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/025fabe4-ccc9-4d54-9e79-e51473ab343c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/afabf940-5136-4d24-8d01-cee2435095f5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/668fcffb-9adf-46d5-97be-0e730510c19b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c609d7b5-a352-4de5-8440-3f1067a735a9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0674840a-f9cd-4595-90f6-6114528ab2b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b6cc5151-d4e2-432c-a1cf-b506046ce8fa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e34f472f-a1e9-45f9-a09d-3275734e022a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0bae065-7fdb-43ab-b72e-e9a5cc7f04c6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/38faa4bf-d36b-426c-be18-c470defa7ca0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/558c60e7-69fc-43ed-a356-854f8f0442a6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c4ec5ea-c3a1-419e-b3b4-58595cffd11b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b99efbb5-fd21-49a9-81cc-29c508594419.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/13e0cb08-78df-4310-ad33-01815a9e2adb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1a17586a-3fce-414d-8e20-2359b0930143.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/86375294-be83-4fdf-b298-516c5cd3bb5b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d110f9cb-f5a6-4ab1-ad6b-4958132baf59.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f1ce34f1-1e7c-4f10-a9ac-81d689a2c47f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/91d7bc0b-12fe-4422-ad0b-73972183d4fc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/97655af4-98fb-4f01-b50c-4dc0b749e7a7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ee03c281-6df5-4d85-94aa-3cf7982803bb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4eb78359-c042-4743-a2cc-4e0cb69b72c1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/965ef9e4-1d0a-43f7-817e-4f18affbca96.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11169ae3-44ee-4b5c-8056-042dd48bdf47.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cdbd9ee5-a8a8-4908-86ef-cfccb11e6b0d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5abade98-e63f-434e-90cc-6df1297bcd8e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/580d315b-116e-4441-9696-49e7a97fd7d9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a81cda57-311f-4b66-b4d8-5313b9e52808.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19be9bcd-ed12-4dda-a2e8-29acb6034e88.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/167c03c1-daa7-4968-b588-b0301cbe9df6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b8885e26-f034-486a-ad88-cb17f2d76a37.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8f2c9108-0e16-46ca-b986-54604ddf2991.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1a27f92b-b5b1-4517-a577-772e407a231b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ebbceb4d-3afc-407d-a9d7-6f899fb1b129.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5f44f279-62e4-4086-8612-ff1a9f0421c5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ec1f30d9-53a5-4247-aa88-cea4f3da9f0a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/603589d6-659e-4e24-bdbf-b6a9decc924d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71cb5ce3-9daf-42f0-bc15-5615d6d4439e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/78666451-c953-4442-9be3-3c965e2555e0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c3ac9437-0a89-4ddb-9819-c7d85e9c4146.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d0f285c2-7009-43f1-958b-5162b4423130.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8dbaa627-6153-4d05-8369-44b70cf8654e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42086d83-76c1-46a1-b3f4-cd22b729b6cb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/efbca4eb-7ecc-42cb-9fab-4d238b90bcbc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7a93ab03-4c6b-4977-af82-2ef46ed43c30.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5bad695f-8f19-44e2-a89d-eddfe67bad3d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/91c31e48-0391-4ad1-9029-217215f9b5c1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/70889b84-15f9-4cef-885f-64853338cc5e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/18cc5b4c-e12c-452f-8aef-e97296c42a61.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e08b610-dbc5-4da0-b5d9-77b0e6b0c199.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2cc6fd2b-bd6d-457f-9694-4dc5fd2d322f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/908d6236-1067-4612-94d5-92813e843600.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8da6cfd9-2e67-4ec9-871c-b1dc16b47237.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/94203e10-09fa-4f20-8770-98002ffa6b04.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/39b3d2ab-dc28-443e-990c-32a0e6fcc08c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b1c020f7-5d3f-4337-9c3e-7dc23762c433.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b3ac2646-f5d4-430f-8032-35a361989c1b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/88488876-e60e-4419-a6cd-fda1c6f9d10a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/996e8f5a-5256-46ac-9591-0a38879c39ae.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8163cc20-dda3-4365-91bd-5f94b35122c9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/40936260-4554-472f-b851-450b2b26cde4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/64feb30c-1fa7-4253-8014-3d0a664b7ce7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/04210d43-47eb-4681-bf35-c10087282ca3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/521e2d21-5930-4ab2-9f2d-ef665a03d9b3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/39597375-9944-4d00-91c7-45cff78f4560.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42656f1a-30f9-48ab-951f-9265dc600e3e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/34910f11-00fa-4cd0-908e-c723b0a29972.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/facbe799-e866-43f3-9a07-92a5bdd7341a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/01a1e1ca-6209-4ea8-819b-7e7ea32fe263.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/af4a28c2-1c17-46b9-931b-7c1c3a444924.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a68f4534-d329-4f18-869f-eee54653fc62.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2b36cd25-0387-4764-89ad-d7f131e88ec1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/04ed8ac0-3881-42c1-b65a-56572d68be9e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/becb5248-f2ad-49d1-a038-e54316dba8cd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2d41d312-a1a6-48fd-86b4-a6deb95c9750.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c42feedf-64a3-4799-b5d5-12da9d336b6b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a09da308-0c53-4d8e-af0a-386f40a81a48.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b4fc2eb2-ed7d-4fde-9a2b-0dd0d51bb988.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dc54412d-5016-4500-b165-083efe0cc7df.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b1c61289-e12a-4837-8f5b-5d0f5ba127e8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e269e84a-08d2-43a3-84cb-6dfb1c9a7777.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7057ad13-29e5-406c-a899-0419825147be.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8e477029-2d9e-4373-a95a-66a885d8147d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7407904b-1c24-4b8c-a030-b3c7b8312a7f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c956c6b7-fdea-4753-b570-86d88fcce8e9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/677903c1-f903-43a1-a1de-7416c6084920.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/702f2c1d-b2de-45a6-8a79-13b857e46b66.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5be8194d-fcf4-4d56-a717-4d5cd18106e5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c05d38a2-ef77-4335-8f5c-bcc5d73c1b3d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5f1d9d9e-dba2-4209-af44-57189e491f45.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2b196029-2527-430a-8835-07867333ec51.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/43844df3-f881-49ea-8832-19cb60d0ae44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7cd8e86-ed99-4069-bbab-61419c4c42c4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/09d138a2-ac98-411e-bcb0-cdb9acc64fec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/514615c8-b3d3-4458-a14a-49793f74e33d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/46a96867-51bc-4fea-b012-f265fdd7c7a7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7a615e01-cd5a-427f-af31-5353a4fb967d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c5eb3e1b-9561-4ba3-b86b-a36d597e3c3d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b5a3d60d-efa9-4fd6-ac2d-0141398dbc5c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/93b37c65-a659-4092-918a-11d8ef417c64.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/395d6086-0c39-418d-9fd6-3abb65ef4563.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/56f8a129-3395-46b5-aab7-3ada1e71d61e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d5eac306-fcbf-4a49-a16c-f2346faf8b4f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/94b32ba0-86c3-41d7-b077-b16326d9ac7d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0e17a149-e394-44b7-b7b9-0e84f4b983b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/294c6a32-3456-4aed-8bf4-408315a39947.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f11ec77e-f3ed-44db-b362-cb1612aaeab1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/93f02f6f-5b5c-423a-bb89-2750df00173d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f8835412-10cf-45b8-83ab-3d383e411f42.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a5d12b90-03fe-458d-8a64-d4d6f229c3ad.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/480460c5-fea2-48da-9980-21cf05c7f581.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74f595f7-956d-4992-8275-24a29b5a00a9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11b0672a-fb4b-498d-af31-9110597aa306.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/887fea79-c57f-466d-92a4-51cf52a46410.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/703aa784-6d80-44f0-bf70-63bce99e1d64.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/04b7f83c-3583-408f-948d-41083ba001c7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8ca8acfc-69e0-492c-8298-5c352941d3c8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/53a5bb40-e29f-47ae-81b3-c3c6dd5a9f04.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4315971d-202a-41bc-b1c1-bf66945d3da7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/964194db-0e1c-45fc-bcf9-73a9efa9a311.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b5e6330-8f14-46d3-b4b8-4c7c34bb0d33.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ee6df6c-987e-496b-9da5-42bc679378ef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f574eacc-b39e-471d-b604-c52cc9c400e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8ebe91b6-5e70-4528-ad63-f40b298798ca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/64aeddb6-2ac2-407d-8d2b-4c1bcba194c6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/23692500-6257-4dd6-b3d8-b141adda5234.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/685773f3-2aff-4a09-8c77-a15b60ee4814.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd34e7a5-b3f4-4f4c-8c8c-50f49e122c2d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/78d86ac7-8726-43c8-a486-856b5d984b2c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7645bca5-0b96-4746-9860-6f9a550ab643.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/abbb8441-66f4-44bc-ae83-1f013a550902.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7e960d0-db63-4c69-8e7b-3cb63cc96e2a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a77ae3b0-e424-4906-b3c6-46ff7314b093.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3227465d-3e99-470d-ad04-73688e4aea28.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d27ddba2-15a4-4f91-b42f-d88febc8ba08.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f366b841-5e53-467a-a80c-eca5d24d2061.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/06061465-128a-4057-8bf6-a91b99f3e1ec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/907a78f4-821f-4b5a-9ba0-7dd2729b8ac4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7d22175-bc21-4ded-8fe9-4a135b49ba9f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/817dec5a-55fe-4a28-8643-ec9dd55c86a7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/541095c3-30c8-44fc-b9d1-d51760390434.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2c4250cc-f6d0-4c68-a11f-22b703213f01.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/af3a5f9e-0b71-417f-ba86-96aa4da8fe20.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/23626719-1667-40d0-b22f-71aa0b793f1b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2bb6ae03-8a5e-4889-92a0-a61cfe5544ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/db88f17a-9c4c-43d0-9bc5-31f77be9ca8d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e2d7ece4-30cd-4662-805e-a032d1fa9047.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1fdb648c-5ac8-4c10-9d91-dd4024250b58.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/28a486c3-237b-4b29-b2e6-393a1ffd6eac.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/020c5af8-0aac-499e-9b79-b8e327da8226.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ebb24066-5926-47c9-b971-c0b4266b1761.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d280841f-573e-40b6-bbd2-bbaed9369fe3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d6cc7cbc-f683-42f0-a9dc-a902bf023622.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d74a4ca6-c634-4cde-a0c9-adff528b3f0d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/96f7ba5b-9c31-4445-8375-cd8d3ddd75b0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3b324159-10cf-4263-b079-71303a859d82.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/69c0c60c-4fbf-4b67-ba03-b4d6d35054c8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c0fdc3a0-4465-4dca-b1c7-bba93ec14088.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/88c920cf-0c60-4fc8-ada3-43b43d23b9d8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8aeb22b7-a745-4bf5-9cf3-ad521a800224.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dcbbe7bb-17d3-41a9-8d15-6ea7922a627a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8477ba38-bd29-4410-a016-90c129e2c56c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4517f2d3-9aae-4973-83c4-be4bc1a62d55.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cdcab836-4c8c-44a0-9df8-94cf29ab8c26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e0170bc3-8d44-4456-8af1-3c30b524e592.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f3664c8b-c0ba-46f6-aa77-ea640c264b47.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ff36a618-8f18-43a6-834f-0e6a0036dd53.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/50d9f02b-f451-43d2-bb79-e9b583af5aea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b020e24e-79a9-4785-8041-3a96b451703b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/274e602c-6725-4399-ade7-5855dbb340b0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/675803fb-9378-47f7-9cc7-3056251c2f5a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ec8e168b-3887-4828-9dc1-2e4c34c1e97b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3414e26b-884c-4b73-89ee-fe5ad34a6a15.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/01e5b296-dbb8-4269-9ccb-af972528378c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1cd3b6b2-931f-4af7-85c7-41fffcce736c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3cb5a727-71a4-4e41-bf83-0af3ec879462.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e47ca0de-bafc-4beb-a90a-b0324e74c453.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eaf26ee5-a8c7-43c1-83c2-e912f0a920f7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6ac176a8-5405-43d3-9e9d-0212dfdc1d0b.webp",
  ],
  suggestive: [
    "https://cdn.nekosapi.com/nekos-api/images/original/6493e52a-8002-44fb-9c8e-ebc1f72ad0e7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7b0243db-06a8-487a-a50a-58359ed80b14.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b7ea3435-6692-4f67-ae63-07e16e50c8d3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/756cb91c-23b5-4dfe-9801-7563fa6c2682.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/100f8c66-c38e-4f19-8c20-6fc96436ec26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1d6767c9-f255-45ea-9fd5-bdc7d50023a4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b78a30cf-621c-4d58-867b-e03aca4eae6d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b0512fa3-5fa7-438c-be6b-e06127313c58.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e75d5019-27bb-4ad5-88c0-0a72d153d2c1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f489388d-5ae5-4b05-b7b4-ee0fe03b2cf1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bbf46b14-5993-43fa-b804-cce2d1ba272e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/23ed9c71-6e65-48f8-8f62-7939c959a6d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4c5d1dbc-ce67-47f8-ab30-7af253b366cd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/05a1138c-1904-47f2-a3fd-3561518db0ae.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0118bc38-99e7-4b95-bb35-76e84c6e54eb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1fe9f81b-ce89-4364-9391-9c37e5f6a5d5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f3069cc-4d07-4945-be03-143e0f66bd3b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e17c10a5-ec6f-4857-a45f-521ea01fdabf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d5e3cc51-b2d5-4355-9c28-e451da297c4e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/efe03f0a-4c49-4ef0-99c6-a1cad7ce2d79.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/404201af-80aa-461b-9de6-216f779dbf94.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/981d6926-a4bc-41b5-9e51-7fcf6a6d9a6a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ca40ce23-2971-4dac-871f-7a9bd3b83f68.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21d6f3b7-e756-433d-af8f-a24e73d32e4d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9f6e3707-1963-4dc3-acd4-65d4e6ae338e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ddb382bb-0610-431c-a643-5063a35561f2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7bbce37-09d0-4595-be14-df791cafc8e3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/20570282-3bc4-4ef0-be64-3ed72683b882.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e5d5cda8-2993-4030-a33c-e95c1fe6bf48.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/94138a9d-d7a0-487d-b15e-5c5135a156b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9143ff16-a52c-4087-ade9-0fdcdbb139d4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/de928b9e-ac92-40d6-8c16-98336ba82722.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dbeda045-e1c2-4d05-9cea-c7ac9af75a9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7fd3ce5b-cdd6-46a5-9354-9514b88e5d46.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/68e386dc-6be8-4e18-81f6-1bbefe74c049.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd01da73-1de8-4476-887c-3c61aedd2677.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f48dfe3d-4173-4867-9118-9f941cc7cfcb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/423b7b2d-4ce3-44d3-8f63-73adc8e2b024.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41bebe33-b311-4ae2-be9d-81103b5f5eca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9a7d0526-c61d-4b5b-99a2-dd0a01872fc0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/22db1b60-4d5a-486b-8039-d5fef8e3b899.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf1853a2-7491-49f7-bf8c-d06defb49ed5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/461f5751-f7d2-4ab5-b177-daa6dc0041e7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5b450571-7aa6-4f8c-8fb2-7061a018fcd7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8d3776b9-fdf7-4b30-ba84-1587633d3232.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ee6ab2bb-955d-4046-8591-2d7f4f9af595.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dab58ca9-2299-46a7-a4dd-3ee6cb67023c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ad3c676c-7e64-4a96-aba1-b565de93c7f4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/834c8402-28c7-4500-a1c9-8c328d146ebc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/adc3d2ff-3378-4c57-92f2-a472497f335e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ade53733-8565-40bf-828f-959c014c4e5a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d9854862-71db-4036-8533-fa9d209895f6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7b78fc61-5f65-411a-b175-f502a6616f28.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4700f203-6ce9-4c1a-96b8-7e163dc0d41a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7cf16fb6-8a20-4612-b65c-2f9da91c5801.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8ccdd0fe-f543-4257-b85a-1df68a63e4f1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d5dd9d2f-bbb9-4c58-b793-1162fb0db069.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d9b1dd62-055b-4d37-b166-bf62bffeaf58.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c523715f-b264-49b5-9f38-25691ad96580.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4d4cdffd-e55b-4b63-b7df-d30b2418c65e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9e8f7f3f-d160-4907-967f-67993763d289.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d6ba681e-4010-4f2a-b276-1ab460a902e4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/acb6e42d-0524-4b36-84bb-819d733a16bd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ac10dfdf-3439-453e-b554-88c56965b5ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2b5b1abe-6e05-43be-9c90-d6f1611ae962.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a42b745e-22c7-4e80-946c-3076a0526906.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4180974f-f13f-40ff-9e7b-47c70ac1b0ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/11acf6dc-024c-4bbb-89ba-a956a3985cad.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5b6ddf6c-f6f2-4f00-86e3-3a277634744b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7bb8d0b6-5adf-49c5-a76c-b44b073cf145.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/79dda2b3-dd04-4e3c-aff3-4558c60536b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0f5bc260-87a7-402a-8af0-6fc4c0c554bd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07af8638-5b96-490c-a3ec-e0861c19f022.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/170bf8ed-e8c6-413a-b5c8-5e82a155c8ac.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e23db46-66f7-439c-8d71-a8ed14690d5b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/afcea6b9-2293-4ac8-8791-195febe9b3ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6e9f8373-9ef4-40d6-b057-51f3799c3f20.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74b5f3c5-0f9c-4615-87db-01ea387a3138.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7114806-031c-4530-9cff-6706791efdc7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1706dd9c-5366-4761-a436-99bfd3f9cf6b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf712a8c-155a-444e-88d6-a1cb9bdf896b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e71a9c31-862b-42cb-8cb4-3a2cf4301d09.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d1fcb8e7-d258-45fd-883d-19336659912e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8d8154f6-bd97-4ceb-a61c-ef45c9143d5d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b3143249-437e-4b8d-a2fe-58969a9797d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d256441-4ce7-4629-8e72-dd747e602315.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8f07ea69-9cdf-4ec9-9a81-da5a14dec162.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e57b1c8d-dec6-4743-9cec-0c988585fb5d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5172f9d8-47ff-461e-8a95-36ef55d8a95e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/258067fd-3ee3-423e-9b79-7a6bb78753d0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/29839f49-3ded-44e1-9954-be7a9ea3d2f2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a034b7d9-e471-4759-86a2-b0294f758d46.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1ed6ef9b-3c0e-4f11-bb44-f446274e8e93.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/98115ef6-2942-4861-82f2-5905b62b31ce.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d575da19-245b-417c-97e4-9bde9ce69afa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5431c0a8-ffe2-42f1-8fee-69a1853f75fb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/116aaaa8-fa09-4c5b-ab02-b614d6f53d5a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ec528ec3-5a1a-4857-b3dd-6c793e633dfe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5d96f591-a78b-40c8-b373-50b979026c08.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/06e47af3-277b-4e9b-8ff4-5f5933a60493.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/317e41e5-4d4e-42f3-9000-4f1ecb4ddc23.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6bef5e91-b689-46be-a086-1940fd143d50.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d24f4fc5-61d7-4d98-b376-74afdb18c5bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/605bcd3d-54fb-4069-a139-814b677eb4ba.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9862c928-e1d2-402c-a58d-ee01d058aea8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e87dd964-95c9-45a8-a260-71f175901201.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c8675b51-ff4b-4fa6-867c-a479f75f1c33.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41ee2b97-d666-43d8-aa34-ef5c5883dae6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d85b5afa-99b2-4b1e-89b7-2ef4f15ac7d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9334fc15-b735-4706-b39e-0c5795c5f39c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1c123f92-7c39-469a-b33f-bc79721c42e4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a12b0e74-98fc-41ef-a89a-33d10b5466be.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/05d96c03-fc26-4cc4-bf39-bd58f56075c9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/67c972be-3dd3-46ff-ba0c-36c51f9782e0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/70049273-e4c3-4bcb-8ad9-09bae51c882c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8a2236ba-a9f6-460e-8273-fd6596243ee0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/65133cfd-d686-46ea-83f3-7a45dcea838b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6d933d36-5b84-448d-937a-e58dd71722a7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1150e646-15a5-4ec1-bf0a-5733d9576a8c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e930812a-24e5-4146-8d76-db160d1f3646.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c19d3873-83c7-41d9-996d-d7f22dfb6023.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b1a61d68-7265-4b78-b763-481608f8a00b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f497fd4b-c1ba-4cfd-97f7-96a7a9974434.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e670a5d9-c39a-4bf4-8646-4fbc6bc406cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/02a9acb0-1d48-4dc1-a77f-c57a2d511afe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/efe4679c-272d-4dcf-b4b1-4172e5df1c02.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ecf5171-879a-4dcf-b3f9-8c659979aecc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1e6e0304-56d0-4777-96f2-74476a4b9157.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ab3f81d-ba65-4535-8437-830c1e97372c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6c049528-7068-477a-8ef5-784d79e2b91a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/90ab8986-0bb6-463f-99b3-83e58c74c5a4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/23db955a-d8cb-4316-b224-1f24cb0f25b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/02616cd0-0ee1-4212-a9fd-76a00863b404.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19c585e7-b48c-4550-91d4-99da61f523ee.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bab654c3-0ffb-4f10-ae3b-c72e8d1e228e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b020cf28-4863-4d3c-b976-5f721a3939e3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4d812718-2b96-4195-848b-f99ae9f7e006.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd797dd2-e8ef-4451-8480-e44e858b8f72.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cdd04541-9af3-4e00-af40-7381b42afcbe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/60c48951-2203-4d04-a126-ad099e9a589b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e4bfb0e-48d6-4484-b936-e4fe2f72e2ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/312a6b53-fd37-4d98-867a-8ae22c80571f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7f8f9778-195b-4ece-8c0a-08cb4209641d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/394c0cca-a291-436d-8ffb-391163346e06.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a1498a4d-2b97-4d3a-96e6-f154d5b66f14.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ba7385b-bcc8-4fce-97c5-5a0e38bed0ce.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7ddd695-6b4a-4aa5-a5e4-7f2f8a70eeba.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c5888f28-5e3d-43db-8410-5f4955bb0726.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8ef32ad2-8ec6-41fd-971b-c1e8e5e2451d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/64331154-c948-43f3-b0de-49f5303eaeab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bbfeaa46-9f1e-4b2e-bcc2-f95bddab77a9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dc3efb35-7bc0-4479-8d5b-ee846fd998f6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/131011ec-183b-40ea-83d9-a794a4e9e3cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f7beb30d-1acd-4b98-96fd-820b0b3466c9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/838b37c0-38d2-40e7-97bf-b14f18069444.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8652a3b7-7b62-4b64-ac59-0c258a279b85.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e9b65ef6-31b1-4bed-819f-81cd2067dd67.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5afaaa68-868e-486d-b42a-4313f9a8b6ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0d08ceca-2f9f-4fce-aa58-b2dcc320a917.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0bf01555-8b2d-4c9d-a47c-a4c2959aae06.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/226d7676-3bab-4283-b6fb-0807310aefe6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7e734f23-5bb9-431c-98c7-6172de0db765.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4f12dd01-51bc-459d-885b-a593458efefb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/70c63c0d-fb55-4e09-bef1-5372aec03876.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c3177d1c-f1eb-4322-850f-b6fdf9778416.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/36e1ba0a-787c-465e-8fe6-574d2df6a2c8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c4ac919-bcea-40e6-85e8-5b086fc423c5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b57d761e-22b3-46c8-a85c-f2eafc47cc9b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4c1cc14d-e0f1-4f11-9e6a-a2e85c8cde44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/414519f4-2788-4593-91bf-47afac80b178.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/041e23b8-86fa-49a9-87c6-9c6b78b49ad5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b359ce70-ddad-4392-a926-a58a3a3eacfd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/87c945ff-c919-4014-92f4-7a8055296188.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fb51fe4e-d524-415c-b610-97bee9da881c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2fb288d9-cd86-4fdc-9010-01da1920c5de.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/917c347d-fb90-4678-b5f1-f8687da3b437.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ef33e44d-d0d9-4bc6-8520-4eb2df9cfd55.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9b17a480-7e69-4813-a5fc-ee2f28108db1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a19ed8ee-de17-4e01-ad09-962c1fb46ad5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bc9a8a9a-05ae-459b-b7c4-fa84d6919ab4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/200f3653-5cbb-44c7-aca0-65992325cebf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f61526c8-0e5f-43d6-bf76-3e71b76a8866.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6ef33322-b3d7-491f-b484-c0b9f4702ba5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c45621fa-5119-42bf-82cd-fdcf19e6a857.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/193e211c-2027-473f-ba71-b83fbf7820ec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/53b81251-7570-4c64-a279-57bcf6c59bba.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b84c5d29-9221-4322-9e2e-744d62344b85.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/56124ab8-d197-4bee-864b-d59d71455747.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/64d0e836-5e26-4c95-a7bb-e116659dc942.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e0b4aa17-d29d-4d19-a9c1-0affaa2dfc1e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e86e743c-8231-480d-a233-03b212b19321.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d852141a-a60f-4d39-a450-7483769be3da.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9fa7a2d3-1ec0-494d-aeb7-429485f37d4c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/953f278a-db6f-46c4-b185-b123e68f3d3b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa46e009-23b6-4282-8edd-891fa3919097.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9d8af344-39db-4f7f-a0db-054dcb676de8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08ef9bcb-10aa-4a95-8aca-33c743ff55a2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e552245d-b0ed-4d03-b0d2-27bf0de14548.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/85242c75-4cf9-4f84-8d63-2ed30772af63.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e9377336-e488-4bb2-b622-408e4e444ccf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/62985da0-b465-4708-9bbf-f7dbb3779619.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7ddb02ea-1e3b-4ef0-9ec7-95aa0499f223.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9dcc6940-f7a9-4e2f-9308-e8723a665bdd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08aa6e49-c646-41a3-b46b-95c47868154f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/156e4b0e-1543-44f2-bdbe-d53294b142bd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/802a905e-8942-4cec-9519-68866ca4506a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f5f04d67-2cbe-48ce-8363-ae3ec13a52a4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/37b2dcad-9870-43ac-ab20-65bc62d5223c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4b05c505-e4cd-47e2-aeb9-60f01bd666db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5bfbf80f-9468-41c6-ac58-1dc67bd9e58d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/baa82f08-9332-465e-9d9f-ad21ba7e14e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f5b91a85-5d9f-4afe-9334-bc9f7b4b4137.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2f8cc9ed-fb15-4235-afeb-0391c0a9558a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71f5c206-63cb-4842-9b0e-5f93a8a414a8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/edeafd98-0c09-4a4a-8903-e09f4b7042b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/712300a9-c3ae-4d34-b6e5-96de6fdec870.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a2392f0e-bd10-4a9b-9389-ed9354922612.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/57c3256a-bd0a-4b80-9771-31dfeb6531bc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5da24205-cc3a-460d-adb8-8871fe65b4c5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cb9eccb8-647a-4e91-b4f5-fa5964ba8cca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5a6e910b-e29c-48d3-9f53-817988ebe5af.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bd88ce14-8a32-45e2-804b-202e54c4c206.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ded03f4b-e730-4517-a91d-68603d6518d3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b015b0e-f460-4c2e-b69a-842eca5c1825.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fe5cf5d6-a477-426b-952e-62633be24494.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8b30d4ac-46be-458e-9905-903615fbfafc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5917224d-99af-4f5f-b63d-3c0ee7044700.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d93cdf4c-2ea0-4781-9c32-bc3f580cd4a6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f44b9780-6600-473f-b223-218e1a5b5287.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6a9dc5c5-1cb8-4d87-8ac8-d0989215fd38.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e8b3a190-bb45-40ce-8442-22b81d18bb1a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d9d7b85d-5e49-4f4a-9ccb-6908ffc7a777.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/af785b17-1285-4b8f-8a77-54ff425d55f1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b8a46c60-706e-4035-a01d-37cef6b0920c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/096b70fc-6a81-44b2-86f7-f7f8b62edb8a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d8f52a76-223d-4d72-bf05-27464b207695.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/102505c3-5f56-4c77-bc29-12448ce610f7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6f0d594f-be5c-4ab1-abe9-202146fe5ea1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d554734b-f5fa-4f2a-9fb5-0d89290fa0fb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d8e74a27-09bd-47e4-ad5a-8337aba01630.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0cc63e2-03cc-4df1-bbf4-714f0564ce26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/31fec4d9-792d-4df4-96f7-dec4c4946d9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fd6202c5-3b4e-4b40-b747-fc8ce4a82c72.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/79799253-a61d-44a7-8a66-3273367b381a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/638d0d4d-15c2-4c9d-973f-8837d2c4c9ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b36f85c0-8971-4185-99bd-8a6caa1f239b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a326268e-7c95-4cb1-bca8-c3c56d942a55.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e1a3e1ca-e985-41c1-87b2-db690610bde5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9c164d51-99e4-47b1-949f-10da4e0c503a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f773e9c0-8a69-454c-aa57-de0c4cb30c9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6b18ee68-7ea5-4282-9055-85f74f7c6d37.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ed65ce4-1c54-4881-963b-7dd9acf710dc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/05411d88-b820-4ee8-aebf-f13e42ec38d4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/effa3c8e-ec88-40c6-a327-904336227a9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3e84cf63-9098-4041-b9a8-6012d9abb400.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0fa63bfb-45b0-4051-83d2-02b73a5a2476.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1662b525-f74f-442e-9f3e-fa9612ae7a2a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/53b5a7e2-d8f7-4721-96a3-4bfabc8bdb97.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/54ed1e6e-e266-4ae9-9dcd-8a822329f48b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5027b17a-b135-486f-be5a-f340d5ca570f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e1615f4a-eba3-4ddf-aab1-b386741dfab1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e37136f-ecfb-4c95-b135-833f5e8d5a2a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0a0288a1-9033-4ee9-bbda-50396ea04f0d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3b97d79c-5fe2-4e23-8cdd-f4dc7a38930a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4a96b360-fec4-4966-a0a9-95b90275c529.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/32a23eb4-2c60-4caa-9c66-327afd1093b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/54baf22b-34cd-4ef3-9a64-e79c36440127.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/69feff02-27e2-42a0-8443-4214b007fe71.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2b87eb94-4901-42ed-935f-6f0747e0c8d1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/34e256e5-021b-4b40-b2cf-4be389d3d833.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ff811677-0963-40e1-8af9-7d679ba7a25c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5fd3a761-9130-4765-8ae5-97b07ebffe57.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ac18424c-b26b-4a1c-bb2c-4a617f741177.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e8c37c6b-c91f-4699-b4b3-753bd7ab4544.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e300a4f-5030-4ac7-8c42-4842534c6d46.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4148ef53-9023-474b-858c-4c4d6dcc247f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf5d0972-6b74-4901-adbe-766be264843d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19cd21b3-1321-455b-ac44-f5d173bc13cc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/09d0a64d-c663-42c9-b161-142326e06446.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e44e531f-2c12-47ec-9eda-f0a1b2c5f63b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/29f8280c-38e5-4aa3-9f78-3e32781195f1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4e154fc9-490c-4c50-bfcc-08a119549d3c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/88d7c557-3ace-4f82-98f3-545ee603b4bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/015239c4-8bb2-428e-aa4e-3940bac12a93.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e8defb7b-aad8-4c3e-9ec6-d86d6a1c3b08.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8dedc281-1dc9-4147-8fee-ce9f048683e7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7243e416-ccf9-4cc2-9eaa-74754e5870d3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/51d09477-323a-4c43-9b42-75d0b39bda68.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/75b53b9b-9565-405e-99e6-1995fbbe3eed.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/637b0aa2-1dd5-4829-b303-b0cb54a4d426.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8e0455e4-bdef-4421-9d87-bfedb3dc24f8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c66f9c7b-7e8f-4ab6-9cb5-d52fd3166040.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fab91aff-d6a0-42b5-8bbd-6fdf52eeb24f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/238f302e-2252-4fe4-bc6e-9bffe5187ce0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bdb97ee8-d19b-4f97-a0f9-91bd9c3c710f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ae0a34f-b189-4be6-b3a3-60c150e394b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a9bf76f7-6825-407d-94b8-4c35e3a4e8f9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0fda7c83-b74b-4335-9673-50c4fedc08d3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1c9df981-2098-492e-85e5-83106d51b8f4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5f8ea626-ddd3-4f6d-b69f-b921079e3d04.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1d118e38-e0eb-4367-8292-7e48a050bbca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ba0b58e7-3524-4008-8b59-afea68827e4b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41971b37-f4b5-4eb9-8084-3cdb96011578.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/37506594-a962-48c4-91d6-9097beef91b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1144d4ac-eb98-4de2-bbc2-d2dd153ae007.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7e032732-4d09-4617-9823-ea43db14fbd3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c948f203-784f-4cae-b7dd-56b86cd81cff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2739b6a6-9283-411b-bd62-4db128e5ff26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7ba4bc7e-d9a2-4139-971f-766634a49896.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1d7f4b6a-0109-4a82-8380-acccabfee4ab.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d39740b7-07ce-4ced-a68d-433025c77fa3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e757b32e-ee44-4fb2-a4a0-dd400c3d98eb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dc5ca1d7-de7c-4cf2-9fa6-cf3cdd03ad0d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0a8987dc-a213-427a-b4de-3917ee415dd7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/58024df8-56e5-403b-b3d0-857519982189.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f1a076f5-3f2b-4b38-ba65-9820ac874fcb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fbbae721-2e24-4b96-908e-418ab3ecb59c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e772986a-2d71-47f7-aad0-df117f3f4340.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/67606623-0b3a-47bf-a480-831649ff947c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0beb1c78-8962-4685-8f6e-a27b2efaeefb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1a87d491-9e21-4013-9f4a-5f819318153e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e52cd366-f1d5-4618-abe5-77c5212a28ba.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/118690f6-dcd8-4f66-8478-95a812be4d4f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8920e83b-7e4a-4e68-b984-6acb40048fd8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4c163084-6193-4787-8ea5-76eff5f55d95.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/db352135-36d6-46cc-b803-d688ab1ac6bf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21d7a227-7746-4bf7-8be4-4275fb6f0601.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/97986ccc-b8a8-4742-aff0-ab9d24475b5d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ddcdf9f6-f96c-4020-ad03-2c418a53bb60.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74bf71d8-0aa8-4ea7-bb6c-e1f5e805a9f7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f4dd58fd-70de-446a-963b-33d2ec0f29db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e9be0d7c-69fc-4bac-94ba-19e8ddcd8639.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d0fa105-dd9b-4aeb-a5b7-c722fdeccaef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c8e6960c-306a-4ade-9c57-977a5cb320a0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/df630067-595f-4881-adaf-52d919816a4c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/365fc125-710d-47ab-9c4a-ba61c7af515e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4ee8508e-85de-4a34-b6b4-e70e9d928c10.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a08a49d-0c2a-4059-9905-4fc521e2d0aa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d6310bb7-f91f-4c48-b0fd-d66dee9b25cb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f2da3bb6-ab89-41e4-be93-32d72b1da096.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07c26593-6065-422c-9b07-12633ae8f750.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/728a67a3-2fd7-47e2-a7c5-ba929683e101.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5de9cfcd-629a-4fb7-94ad-c16982ac697f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2e8a5277-fc51-45b5-93a3-81bce350faba.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74e47e1b-fc43-4af4-a0ed-b817c268d89c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d7b26df5-3f44-4b97-89ab-e5a10a6273e8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/51913240-d130-4238-ad79-33ef1cac50ff.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fcfd8629-45b6-4518-9ba4-f554f2ad2b26.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e9924305-748c-41a8-86de-4653cdf4ebe2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ab3c2551-4a34-4619-af19-a13439bc4698.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2cea480a-2116-4fa4-8837-972d47e739fc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7b66a5f-f815-4756-b3f1-241971661126.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/346eabec-202f-4fb0-bfe1-7b735add0960.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b348e592-97c0-46c8-8e78-1d649656e20c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/231740c9-acb8-41cf-abba-157ef490b576.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/22c529ce-dca0-4c29-a174-a199b692ec83.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/31538cbe-e66f-4c84-ac6d-6161dcdf4842.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d461b4a-b59f-4acf-95fb-257bf5841327.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/07117a90-4d07-4e21-9a02-5e0c361270a2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eb753ac5-8492-4cbf-877b-b89a1366c3ef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ace9088b-5b60-416a-9c7b-43613c32b081.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9ae7d93e-75f0-4fce-9286-7d8c15ada0d3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b95c4574-07b8-4dba-bdc6-7bb47b9cc69a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8b914b51-00ea-4e08-b24a-0db67dc1bf09.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fe581c7d-7de9-4a94-ad24-426ee64f96cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1775ce83-17f7-44bc-8ea4-df071d563c5f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/047d7b1c-32d4-4e41-abfd-12ff6ca3c144.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7d874c74-9d3e-4ffe-800b-53c41b386665.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7588f0b9-9c46-457f-98cb-4f2bdfac33d8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e63147ac-bf45-488d-b37b-5da94f431d2d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d66ec4c2-f05b-4664-b334-caf7a67ee734.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f8ee33c1-beb2-4c2a-9581-0440658a84de.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/645b3a97-aad2-4a14-a1e8-3f1befe03b39.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f298c0b-b26c-442c-b042-5b83874a78f6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4dffce47-7be9-498c-bce7-137185525302.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0f3d27d2-c009-4237-b2b2-22a91f5dbd99.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cc67653a-d2ba-499e-9700-d75a8a50e0d5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/390ff25f-7bc3-43e0-b0eb-138c364299e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b6573e18-1858-4417-9846-fb7397bd645e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eb3dbd14-6083-47f6-9370-a4a836638c23.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a7c73bd4-1f24-4dfd-bd11-c78ad38a5ba4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/82a20964-fd05-4daf-988f-293bcf3e5dec.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/124af48b-65a6-4c99-a4c0-7d4c44d275d2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cf40f289-29c6-4534-8696-685f184a0c21.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1969f33e-4c44-4760-a0f0-ec7d41e597df.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bb29dedb-53d0-4254-acc2-1b13a4174caa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9f83028e-53cc-47ba-940f-45936c12a41c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/720ebed7-fdb5-4675-ac7a-965756934c62.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1bb4a9e8-da27-4b23-a6b3-2b5a1a8c7d82.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c4f34e85-d0c4-45bd-88b7-bdc9d4a6cbe3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a4c56029-bf05-4360-8cc8-29de6a89583c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d7934eda-8630-446f-9dc0-27a5d74a1c0b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/db7a7bec-10ed-42b4-ab71-56e84848bb25.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3cd5043d-f808-4a80-807f-498199bc1f9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dd82e6f4-5baa-40e5-a99c-e1f428be8502.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cefcfc82-7311-4ba5-9869-2445a7e32e51.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2cb78c68-42df-4561-b282-2a454a2777ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0c92cda5-cdff-485d-a0a1-52268c43e659.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5317c12b-ea12-4634-bc6d-fe8d28c0c957.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa88c998-df00-489f-a344-cf04c67eeebf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d86a17e2-20f0-4b93-9bd3-b7d2de3b5066.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dd7ecfd7-8a89-4708-baeb-b5bf3110d35b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/05091a61-f59f-4f88-a170-d0ed78ba1e3e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6173b8d6-13a7-43d0-899e-af522920ba83.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/96587e43-a0e6-4b86-8656-3815ecfed97b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/74e9d912-065a-4f5c-bfa9-a3218b7f023c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08e37789-158e-43ad-8fd5-3e6c41c3ed20.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71334bb5-fa04-46d9-83b7-a44276108632.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ac78129f-a04a-41e9-bb70-99f95b99a3bb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bb4450a1-d721-4b4e-a001-5b94ad15b496.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/63cd3f1d-6ea5-4ff2-b4f0-60a6d60eb68c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/51cd8ea0-ee5b-492c-afed-55f0ca805dc3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5be0ddb7-418a-4e98-8069-3b7a62513477.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19824952-01c3-458f-8333-10658a990394.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/91980e35-bd99-461f-a7cc-99bc2783a149.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a249c313-4a6a-405c-9878-287999e88d6a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9bcf7957-592e-48ef-9a5e-1c37c7d504b8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1f366970-ace5-416a-bc09-03464ab26163.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c8303756-7847-4774-9f29-a5e12dc0c773.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f6a44949-1d63-4d3a-a344-d0ea7d8f9302.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/311bf94e-5907-4a3e-97fb-0e3e46cae3ef.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c766baf4-cad1-4e0e-a63f-fd85a1ef3e01.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0df4b2be-2f82-477a-85d2-66fdf3bd7745.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42950e0d-5c91-4c21-9726-d1b9166e942e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/063e3aff-bf0c-42c1-b991-8f38fe7bd1a3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f90ce211-d194-41a4-bfe9-4113abba1e62.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9e8580fe-1591-4c91-b330-a1584ec2bad4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/27d0077b-9918-475a-ac62-190ad798660c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8efe8752-844b-4c4e-a353-8e68f41dc664.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8d78f667-9f53-4068-8088-74f7e35139b4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a79dd1d1-59df-4ddd-8642-d9e582925de7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c2d31d00-3da7-4644-902e-c911bd307bc6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f04be71c-7d0f-4319-bc72-e55bc7008da4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/27da85c3-a052-4f2c-a6e7-eab5cae29e85.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/032ca16e-ae3f-4d2e-b671-fd5b118344ac.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/714df0ff-bbe2-42dd-9f64-da28add8fdfe.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3e0a1b0a-1055-45a6-b219-a4c05b27dd61.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4fe814fa-b1b4-4216-b542-b19d42c4a513.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e064e90d-22a0-4455-bc06-f90544b55cf9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/719a0505-dc53-496c-9774-c7ab574c9d09.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/60de6c86-070f-498d-a8a5-50a325e840f3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b69ddad2-0a46-486a-9ce0-fca0e25d678f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d08ec1a8-f08c-4934-b783-8f37b0b5032e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0b29beb-e28d-4c41-87b3-384c19a54fca.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7807e49d-62fc-42b6-b217-0df71cc006b6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/66ad3658-3531-4849-b89f-3a4e2cba1ec8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3e02e486-ff32-473e-81b2-fc18fd436f16.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c997eb6e-c26c-4cfd-baf9-2e0ef3417dd1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b716fc74-cc8c-4444-b3d5-3ac9d46daedd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/685a5c90-e392-43a9-ad29-ca0a71e36a00.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f03845ef-57b8-4bdd-9938-a5296f5e3f0b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/08c64d35-f41b-4d59-a074-3fd34684afc1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c28614e0-4639-4652-a7f8-2c49154fc0b3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5de5eeb0-a29b-42d2-903f-7f95f40e46bc.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/71a2a8b8-aabc-46b4-b763-bda8cccd6c8e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ed31f0a0-b62e-484c-b3d8-89615afccc16.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c2983d20-a02d-4f04-a4e4-d3f1df2cb07d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8f4040fa-edf8-435f-9c31-83cd8405f44c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ecdde7c1-9257-4f77-bde5-383666da464c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a3137e8d-829a-47b1-8485-f702e6c082c4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bbb8bfd3-75ee-44a2-a0e5-944460f8ac58.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/706b668a-6f99-43fc-af51-83a7269b2dda.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4b6bdcca-2388-4178-be20-98ef17e42694.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21331d3c-f83a-46de-927c-7c1ee3e383d8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd09f168-f5c4-47f3-87ae-eb9464511ff7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/19f8641d-ff30-43cb-8e98-d05a90420af2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8a437869-5eb2-4a3b-97d3-b711b99123e4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/af1e46d3-7c2c-4af0-b5a1-3e95a41d596e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3bdc31fc-88c0-4f6b-8385-a432edb64276.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ce123784-4dab-47c4-a905-06fb89cc7425.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/76a89551-622b-489a-8334-9a885e8afd11.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b8a064f4-b061-4edb-a5f8-6e5e3267d90f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e5c50792-16df-4646-9aaf-148a31a5b3d7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c20de8ca-bd1d-4a6d-b27a-1e35511a1a64.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f9af679f-2ab3-4ed7-ad58-0fe5e185284d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/4496d0ba-625b-49e8-bb46-43fd36d42ee0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42b227f1-e884-4fc8-9a3c-71b4ba5b8663.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6c9bcdb9-f139-4960-8521-0e2c1edb1db6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/580f39ff-c43b-49f8-981b-46b54df61932.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eb4599aa-d6c2-496e-a434-d84428d04fd7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/90780d3a-0e6a-4c96-bcda-652c6f5fbbdd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/01978902-8a08-43c0-bc92-472edd86323d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a6c99c98-3881-4f3e-b4b0-a898edf8aabd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e1803e2c-a95f-4298-b824-cb2f10c2c345.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e391d7f4-07fd-40fe-9461-bd2d130c32e3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1be26873-7f21-423b-9d15-0d47998f70f3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/77afabf3-11ee-4e8f-9402-3e143e0ad720.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/385b568c-2aa0-4bc7-bb97-591b7ffdbc08.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7ba347b-3a91-4e40-97ae-53e95729be9e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0caca81c-889a-41c6-8375-3ce35118d608.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1ad834d6-6407-4024-bb96-035c22030f51.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/2ffb4eba-ce8c-4e84-a015-f0a43fa927b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c0688cd9-9dc2-4b1a-a720-b774554c44b6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dd996b69-c547-43aa-a999-c9e1fef88cf9.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bb06a2d5-353f-4dec-9071-727d6f140fe5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/42b2b4c7-e322-4a26-8e91-3cd3c178eded.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7503d6ed-7f51-4023-86d9-b011fb41ec23.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ca73d6d8-6597-4147-ab3c-4ff5b18006b6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0ccdd99f-cc9c-433f-a37e-9cd20263ea24.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bdf01460-e8f7-426d-8798-091ff324af43.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6e7d46f9-a8bf-40f6-9785-ba6d5ec8b7ad.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0760bdb0-6111-4d1c-9d1b-faf9ae01f214.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f1f23947-3746-42ef-813a-372fc2e77b98.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9fd40d3a-daab-4e89-af4b-957fef921b05.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fca25efb-9467-4a85-a1ee-a728817c326b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/deeaac8a-1ceb-4907-873a-b803fb62fb76.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/be1707e9-107c-48fc-9a59-b987a970271d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8ab815c8-5ed0-4818-a799-281e75261cd7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/80575ce0-5c81-4f6d-999a-37ccd65caee4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/217c4a83-ed51-44a6-af69-a034b47fc1f6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/10275f37-ce56-4dd8-81e8-7f001015d9a3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b5ebab93-9624-40cc-9cf2-74c2f019a68a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/eb525d9d-1526-43f3-9053-aa2a0f2da2a8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5524444e-7ddf-4db3-aa6c-76a97fa01a5e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41e2f6e1-5804-459a-91e0-dab41ee41b44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a5cd4cb-e67c-4f95-9d3c-a864bb1d6d44.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0e953fea-c423-46ba-82dc-38ed0470b5aa.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/346c2fb6-4280-4eab-88f6-d2d37d1708e5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/39385921-4f00-4c98-b018-19165511092d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f00c26f8-b015-4c4d-9982-1cd951cec652.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6e63d8dc-053b-4477-9e4e-fedb756f03f0.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9ba59513-7632-4c99-bd12-2fcee8cfcebd.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c7951c37-bd82-4b57-9531-1588bc268462.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/7b77a62a-8180-4429-89b3-7f1f8b2aadc6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/96ea76f9-4d02-4310-bc99-c7952f335b8f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/88a83110-384e-4408-bda6-a6e241dc79db.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0bfa55e2-1d43-4658-aff7-c43f7595a92e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/20d85a02-30a2-4152-aa18-9f5e79968e9c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/83d597eb-8cd5-47c4-94ea-335f3cc2abe8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0b854f7e-1b1e-4dc7-8ad8-86b9c9ba4048.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dc80bf12-1586-4b40-ba8a-26a47e8f54b7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/fbbc9904-5613-4e00-9adb-3bcbc8c2eda3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/91824476-ffbc-449c-8a66-91c7cba17d28.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/21164980-909c-45b2-9fb6-0f7e22aac172.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6886b80d-983e-480c-9084-7a63b07ad699.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ae4bf44f-d872-4164-9dfc-93134c2717ea.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/84e84f9e-a511-45f5-9cc3-1a5ba76ae217.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c4acbd0b-7a2a-49fd-82c0-7f5b65f09157.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/1559ded3-a27a-470b-aa8d-0e2456c1d5cf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d10b6950-68f4-42e3-a94d-bfdfedde69a2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3d061351-f9ec-43f6-838a-7d7bcb67b2f6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41a0c333-03d3-4095-b685-4305c1ccb56b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6c45d25d-121e-4967-b658-f14fedb6a5d7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/caca3279-7b22-44d2-9468-7d228e098022.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e2adec4b-8303-4893-9930-3a8300f5aa96.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b72d0dc7-12da-48b3-8622-c344cf332c29.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f782b65-0232-41be-915d-8a70f26ea947.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/315ff4a3-b516-402c-b6d2-af1ceb4ff068.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/54456b0e-f6ff-4805-914c-a7f9532a8ccf.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/60949b45-cb7f-4210-8773-c63a248a5c2e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e8fa2601-99ec-41e7-b054-7175825116d8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/24766c0d-7628-4291-89c4-227e15385395.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d21be704-ae66-43a2-bc93-def6207cace7.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a2586ac2-0abd-4f09-a518-4b369649a3b1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/320e2bd3-5d8d-4bc7-b74c-9a8f2709db50.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41e1a452-412d-43cf-b3e6-a3b811fd03f8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a55755c2-fccd-45a1-851e-39f65ec69b7c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/41cc96be-a000-4843-b80a-b86b70afba71.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8e1867a4-f498-4d34-a697-1305c92a2264.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/53a11a91-910a-49ac-b793-5e434cce72e2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/9367a9fe-ad73-42b8-a568-1d294d4a92c4.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a7fe0751-13c8-4df6-baa8-cfcd3607ef6a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3ce46a56-5bb9-42c5-b3bf-443919b9e637.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e7139ae1-17a1-42a3-a7d6-18e308143d18.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/5fba9acb-a7e3-4a51-b427-aedf346d201f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/13ad7ad8-7923-4a49-9fc6-74f5ade6905f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bd9e5978-0744-4e71-93b7-65943b4ee1e6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e33d1771-7c8f-48fb-97ea-11822d010866.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/dde47c4e-8b71-4f61-b5af-713a20afa456.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/b6a865dd-dc6b-40a8-960e-839a349e73e2.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3f63e1aa-6f15-4c15-83bb-043f04534354.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3a2a4b3c-04af-4373-a57b-5ae934fbacb6.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/17098a55-c074-4321-b706-fbaf5b83b0e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/12e2318a-4148-4016-986b-ae91cf21e6b8.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/938a2b0a-3f3e-45a0-a0a2-186e8c69470b.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ffcacfc8-545d-4167-bd2e-16de2ee6a05d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/8d4cc858-e6ab-44c6-94c1-195083cdce83.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a33481e8-fe87-4656-94b8-fe3726b89592.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/a4d2484a-a093-4bb7-826c-72cd0cdc25f3.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c2c08c40-2f1b-40c7-bbde-293e94713010.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/bd18f499-d002-4a58-a123-67e016e6367a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/0c3250a7-a92e-446e-9a88-22d7ac921990.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/63cd367a-630c-432b-93f6-4409f86c3e27.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/aa8f1f38-6e7e-419e-b43a-9b4f610e865a.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/32b2366e-8725-46c6-85f8-3a5e2bc8372f.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6c346427-0b14-4b95-8839-d6786f348fc5.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/c772a121-9788-4a1a-a4ba-484e00596089.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e2f2db41-0ef6-45fb-8b4a-6595689053de.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/49d8675e-96e3-4fe8-a03c-fd406889bf45.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f0b254a1-f373-4e09-889e-9b48ff5ace04.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/49a5dc1f-daf4-4c25-b4f9-57d8db60c22d.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/cd025aea-d6fe-4110-8070-440368f767e1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/ae08af8c-f2b3-47d2-85c2-2c98b263a1bb.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/f4d48633-721c-4f5e-8ab7-a8eb045cff2c.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/6133b862-fe91-410e-8151-bf30855faa3e.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/06c6900d-75b5-4ef3-957c-1b8779afdda1.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/d09abdd1-ccd9-4682-b514-8d7a56148e59.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/e46fbade-f6e4-49fa-a404-5bc525cd36af.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/22e9349f-ca03-4cb1-a823-5a6736765243.webp",
    "https://cdn.nekosapi.com/nekos-api/images/original/3060e1b6-0ae9-4a4d-be16-7a080588312c.webp",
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
const NATURE_CATS = [
  { id: "forests", label: "лес", cat: "Featured_pictures_of_forests" },
  { id: "mountains", label: "горы", cat: "Featured_pictures_of_mountains" },
  { id: "lakes", label: "озеро", cat: "Featured_pictures_of_lakes" },
  { id: "flowers", label: "цветы", cat: "Featured_pictures_of_flowers" },
  { id: "sunsets", label: "закат", cat: "Featured_pictures_of_sunsets" },
  { id: "landscapes", label: "пейзаж", cat: "Featured_pictures_of_landscapes" },
];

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
const CAT_CATS = [
  { id: "any", label: "любой", breed: null },
  { id: "main", label: "мейн-кун", breed: "main" },
  { id: "beng", label: "бенгал", breed: "beng" },
  { id: "sphy", label: "сфинкс", breed: "sphy" },
  { id: "pers", label: "перс", breed: "pers" },
  { id: "abys", label: "абиссинец", breed: "abys" },
];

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

let saveFallbackData = null;
let saveShareFile = null;

function prepareSaveShareFile() {
  saveShareFile = null;
  const btn = $("save-share");
  if (btn) { btn.disabled = true; btn.classList.add("disabled"); }
  if (!editorCanvas || typeof editorCanvas.toBlob !== "function") return;
  editorCanvas.toBlob((blob) => {
    if (!blob) return;
    try {
      saveShareFile = new File([blob], "image.png", { type: "image/png" });
      if (btn) { btn.disabled = false; btn.classList.remove("disabled"); }
    } catch (e) {
      saveShareFile = null;
    }
  }, "image/png");
}

async function sharePreparedFile(file) {
  if (!file) return "unsupported";
  if (!navigator.share) return "unsupported";
  if (!navigator.canShare) return "unsupported";
  try {
    if (!navigator.canShare({ files: [file] })) return "unsupported";
  } catch (e) {
    return "unsupported";
  }
  try {
    await navigator.share({ files: [file], title: "Изображение" });
    return "shared";
  } catch (e) {
    if (e && e.name === "AbortError") return "cancelled";
    return "error";
  }
}

function showSaveFallback(dataURL) {
  saveFallbackData = dataURL;
  $("save-image").src = dataURL;
  $("save-dialog").classList.remove("hidden");
  prepareSaveShareFile();
}

function openSaveWindow(dataURL) {
  let url = null;
  try { url = URL.createObjectURL(dataURLtoBlob(dataURL)); } catch (e) { /* ignore */ }
  if (!url) return;
  setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* ignore */ } }, 300000);
  try {
    window.location.assign(url);
  } catch (e) {
    try { window.open(url, "_self"); } catch (err) { /* ignore */ }
  }
}

$("save-share").addEventListener("click", async () => {
  if (!saveShareFile) return;
  const status = await sharePreparedFile(saveShareFile);
  if (status === "shared") toast("изображение отправлено");
  else if (status === "cancelled") toast("поделиться отменено");
  else if (status === "unsupported") toast("системное «Поделиться» недоступно — используй «Открыть» или «Копировать»");
  else toast("не удалось поделиться");
});
$("save-close").addEventListener("click", () => {
  $("save-dialog").classList.add("hidden");
  saveFallbackData = null;
  saveShareFile = null;
});
$("save-open").addEventListener("click", () => {
  if (saveFallbackData) openSaveWindow(saveFallbackData);
});
$("save-copy").addEventListener("click", async () => {
  if (!saveFallbackData) return;
  const result = await copyImage(saveFallbackData);
  if (result === "full") toast("картинка скопирована — вставь её в чат");
  else if (result === "small") toast("скопирована уменьшенная картинка — вставь её в чат");
  else if (result === "html") toast("скопировано как HTML-картинка");
  else if (result === "exec") toast("скопировано через execCommand");
  else toast("не удалось скопировать");
});
$("save-dialog").addEventListener("click", (e) => {
  if (e.target.id === "save-dialog") {
    $("save-dialog").classList.add("hidden");
    saveFallbackData = null;
    saveShareFile = null;
  }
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

  const androidLike = isAndroid || !!(tg && tg.platform === "android");
  if (androidLike) {
    showSaveFallback(dataURL);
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
}

init();
