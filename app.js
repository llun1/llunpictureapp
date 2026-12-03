"use strict";

/* ============================================================
   ЛлуньСердечкоКартинки — Telegram Mini App
   ============================================================ */

// ---------- Telegram WebApp ----------
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  try {
    tg.ready();
    tg.expand();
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
  const dark = isDarkColor(p.bg_color);
  body.classList.add(dark ? "dark" : "light");
  const root = document.documentElement.style;
  root.setProperty("--bg", p.bg_color);
  root.setProperty("--text", p.text_color || (dark ? "#f3f4f6" : "#0f1113"));
  root.setProperty("--muted", p.hint_color || (dark ? "#9aa0a6" : "#5f666d"));
}

applyTheme();

// ---------- Константы ----------
const FONT_STACK = '"Anton", "Impact", "Arial Black", "Arial", sans-serif';

// Набор шрифтов. Impact по умолчанию = Anton (визуальный аналог).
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

// Фиксированные размеры текста (% от высоты кадра)
const SIZE_STEPS = [4, 6, 8, 10, 12, 14, 16, 18, 21, 24, 28, 33, 40];

const MAX_DIM = 1800;
const DEMO_SIZE = 1080;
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
  home: $("screen-home"),
  editor: $("screen-editor"),
  demo: $("screen-demo"),
};

const editorCanvas = $("editor-canvas");
const editorCtx = editorCanvas.getContext("2d");

const demoCanvases = [$("demo-canvas"), $("demo-canvas-2")].map((node) => ({
  node,
  ctx: node.getContext("2d"),
}));

// ---------- Состояние редактора ----------
const editor = {
  image: null,
  imgVersion: 0,
  srcW: 0,
  srcH: 0,
  format: "original",
  fit: "stretch",
  adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 },
  effects: { aberration: 0, jpeg: 0, dither: 0, negative: false },
  texts: [],
  selectedId: null,
  mode: null,        // null | text | adjust | format | effects | crop
  crop: null,        // { rect, action, startRect, startPoint, base }
  dragging: false,
  dragStart: null,
  lastFont: "impact",
  lastFontSize: null,
  lastStroke: 0.12,
};

let uid = 1;
function newText(text) {
  return { id: uid++, text: text, x: 0.5, y: 0.5, fontSize: 0.16, stroke: 0.12, font: "impact" };
}

// Размер по умолчанию: 20 символов по ширине кадра с небольшими отступами
function computeDefaultSize(fontKey) {
  const W = editorCanvas.width || 800;
  const H = editorCanvas.height || 800;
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
  return t;
}

function sizeIndexFor(fontSize) {
  const pct = fontSize * 100;
  let best = 0;
  let bestDiff = Infinity;
  SIZE_STEPS.forEach((s, i) => {
    const d = Math.abs(s - pct);
    if (d < bestDiff) { bestDiff = d; best = i; }
  });
  return best;
}

function syncSizeUI(fontSize) {
  const idx = sizeIndexFor(fontSize);
  $("editor-size").value = idx;
  $("size-val").textContent = SIZE_STEPS[idx];
}

function buildTicks() {
  const el = $("size-ticks");
  if (!el) return;
  el.innerHTML = "";
  SIZE_STEPS.forEach(() => {
    const s = document.createElement("span");
    el.appendChild(s);
  });
}

// ---------- Состояние демотиватора ----------
const demo = { image: null, layers: [{ id: 1, text: "" }], step: "image" };
let layerUid = 2;

// ---------- Навигация ----------
function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}

document.querySelectorAll("[data-nav]").forEach((btn) => {
  btn.addEventListener("click", () => showScreen(btn.dataset.nav));
});

$("btn-go-editor").addEventListener("click", () => {
  showScreen("editor");
  syncEditorUI();
});
$("btn-go-demo").addEventListener("click", () => {
  showScreen("demo");
  setDemoStep(demo.image ? "text" : "image");
});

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
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(fontSize * item.stroke, 2);
  ctx.strokeStyle = "#000000";
  ctx.fillStyle = "#ffffff";
  lines.forEach((line, i) => {
    const y = startY + i * lineH;
    ctx.strokeText(line, cx, y);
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
  return { cx: item.x * W, cy: item.y * H, w: maxW, h: lines.length * lineH, fontSize, lineH, lines };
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

// ---------- Коррекция (пиксельная — работает без canvas.filter) ----------
function hasPixelAdjust() {
  const a = editor.adjust;
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0;
}

function applyPixelAdjustToCtx(ctx, W, H) {
  const a = editor.adjust;
  const bright = a.brightness * 255;
  const contrast = 1 + a.contrast;
  const sat = 1 + a.saturation;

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

// ---------- Эффекты: аберрация, зашакаливание, dithering, негатив ----------
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

function hasPixelEffects() {
  const fx = editor.effects;
  return hasPixelAdjust() || fx.aberration > 0 || fx.jpeg > 0 || fx.dither > 0 || fx.negative;
}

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

function applyPixelEffects(ctx, W, H) {
  const a = editor.adjust;
  const fx = editor.effects;
  const bright = a.brightness * 255;
  const contrast = 1 + a.contrast;
  const sat = 1 + a.saturation;

  const levels = fx.jpeg > 0 ? Math.max(2, Math.round(16 - (fx.jpeg / 100) * 14)) : 256;
  const step = levels > 1 ? 255 / (levels - 1) : 255;
  const dith = fx.dither / 100;

  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;
  const total = W * H;

  for (let p = 0; p < total; p++) {
    const i = p * 4;
    let r = (d[i] - 128) * contrast + 128 + bright;
    let g = (d[i + 1] - 128) * contrast + 128 + bright;
    let b = (d[i + 2] - 128) * contrast + 128 + bright;

    if (sat !== 1) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * sat;
      g = gray + (g - gray) * sat;
      b = gray + (b - gray) * sat;
    }

    if (fx.negative) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    if (levels < 256) {
      if (dith > 0) {
        const px = p % W;
        const py = (p - px) / W;
        const t = ((BAYER[((py & 3) << 2) + (px & 3)] / 16) - 0.5) * step * dith;
        r += t;
        g += t;
        b += t;
      }
      r = Math.round(r / step) * step;
      g = Math.round(g / step) * step;
      b = Math.round(b / step) * step;
    } else if (dith > 0) {
      const t = (Math.random() - 0.5) * 60 * dith;
      r += t;
      g += t;
      b += t;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(imgData, 0, 0);

  if (fx.aberration > 0) {
    applyAberration(ctx, W, H, (fx.aberration / 100) * 10);
  }
}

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
  ctx.globalAlpha = Math.min(0.5, g * 0.5);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// Кэш базового изображения с коррекцией
let baseCache = { key: "", canvas: null };

function drawImageBase(x, W, H) {
  // Растягиваем на весь кадр: при смене формата фото «сжимается»,
  // а не обрезается. Обрезка — отдельный интерактивный режим.
  x.drawImage(editor.image, 0, 0, W, H);
}

function getBaseCanvas(W, H) {
  const a = editor.adjust;
  const fx = editor.effects;
  const key = [editor.imgVersion, W, H, editor.format, editor.fit,
    a.brightness, a.contrast, a.saturation,
    fx.aberration, fx.jpeg, fx.dither, fx.negative].join("|");
  if (baseCache.key === key && baseCache.canvas) return baseCache.canvas;

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d");
  drawImageBase(x, W, H);
  if (fx.jpeg > 0) pixelateCtx(x, W, H, 1 + Math.round((fx.jpeg / 100) * 24));
  if (hasPixelEffects()) applyPixelEffects(x, W, H);

  baseCache = { key: key, canvas: c };
  return c;
}

function drawBaseImage(ctx, W, H) {
  ctx.drawImage(getBaseCanvas(W, H), 0, 0);
  applyWarmth(ctx, W, H);
  applyGrain(ctx, W, H);
}

// ---------- Рендер редактора ----------
let renderPending = false;
function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    renderEditor();
  });
}

function renderEditor() {
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  if (!editor.image || !W || !H) return;

  editorCtx.clearRect(0, 0, W, H);
  drawBaseImage(editorCtx, W, H);
  editor.texts.forEach((t) => renderText(editorCtx, t, W, H));

  if (editor.selectedId != null) {
    const sel = editor.texts.find((t) => t.id === editor.selectedId);
    if (sel) {
      const m = textMetrics(editorCtx, sel, W, H);
      const pad = sel.fontSize * H * 0.1 + 6;
      editorCtx.save();
      editorCtx.strokeStyle = "#ffffff";
      editorCtx.globalAlpha = 0.8;
      editorCtx.lineWidth = 2;
      editorCtx.setLineDash([7, 5]);
      editorCtx.strokeRect(m.cx - m.w / 2 - pad, m.cy - m.h / 2 - pad, m.w + pad * 2, m.h + pad * 2);
      editorCtx.restore();
    }
  }
}

function applyFormat() {
  if (!editor.image) return;
  let W, H;
  if (editor.format === "original") {
    W = editor.srcW;
    H = editor.srcH;
  } else {
    const parts = editor.format.split(":");
    const a = Number(parts[0]);
    const b = Number(parts[1]);
    const long = Math.max(a, b);
    W = Math.round((FORMAT_LONG_SIDE * a) / long);
    H = Math.round((FORMAT_LONG_SIDE * b) / long);
  }
  editorCanvas.width = W;
  editorCanvas.height = H;
  renderEditor();
}

// ---------- UI ----------
function toggle(id, show) {
  const el = $(id);
  if (el) el.classList.toggle("hidden", !show);
}

function syncEditorUI() {
  const has = !!editor.image;
  const m = editor.mode;
  toggle("editor-row-photo", !has);
  toggle("editor-main", has && !m);
  toggle("editor-adjust", has && m === "adjust");
  toggle("editor-format", has && m === "format");
  toggle("editor-effects", has && m === "effects");
  toggle("editor-crop", has && m === "crop");
  toggle("editor-selected", has && m === "text");
  toggle("editor-row-save", has && m !== "crop");
  toggle("editor-hint", has && !m);
  $("editor-empty").classList.toggle("hidden", has);
  editorCanvas.classList.toggle("hidden", !has);
}

function syncAdjustUI() {
  $("adj-brightness").value = Math.round(editor.adjust.brightness * 100);
  $("adj-contrast").value = Math.round(editor.adjust.contrast * 100);
  $("adj-saturation").value = Math.round(editor.adjust.saturation * 100);
  $("adj-warmth").value = Math.round(editor.adjust.warmth * 50);
  $("adj-grain").value = Math.round(editor.adjust.grain * 100);
}

function syncFormatUI() {
  document.querySelectorAll("#format-chips .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.format === editor.format);
  });
  $("btn-fit-stretch").classList.add("active");
}

function syncEffectsUI() {
  const fx = editor.effects;
  $("fx-aberration").value = Math.round(fx.aberration);
  $("fx-jpeg").value = Math.round(fx.jpeg);
  $("fx-dither").value = Math.round(fx.dither);
  $("btn-fx-negative").classList.toggle("active", !!fx.negative);
}

// ---------- Загрузка фото ----------
function loadImageIntoEditor(file) {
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
    editor.fit = "stretch";
    editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
    editor.effects = { aberration: 0, jpeg: 0, dither: 0, negative: false };
    editor.texts = [];
    editor.selectedId = null;
    editor.mode = null;
    editor.crop = null;
    syncAdjustUI();
    syncFormatUI();
    applyFormat();
    syncEditorUI();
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
function selectText(id) {
  editor.selectedId = id;
  editor.mode = "text";
  const t = editor.texts.find((x) => x.id === id);
  if (t) {
    $("editor-text-input").value = t.text;
    $("editor-font").value = t.font || "impact";
    syncSizeUI(t.fontSize);
    $("editor-stroke").value = Math.round(t.stroke * 100);
    editor.lastFont = t.font || "impact";
    editor.lastFontSize = t.fontSize;
    editor.lastStroke = t.stroke;
  }
  syncEditorUI();
  renderEditor();
}

$("btn-editor-edit-text").addEventListener("click", () => {
  let t = editor.texts[editor.texts.length - 1];
  if (!t) {
    t = createText("ТЕКСТ");
    editor.texts.push(t);
    editor.lastFontSize = t.fontSize;
    editor.lastFont = t.font;
  }
  selectText(t.id);
  $("editor-text-input").focus();
  $("editor-text-input").select();
});

$("btn-editor-add-text").addEventListener("click", () => {
  const t = createText("ТЕКСТ");
  editor.texts.push(t);
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id);
});

$("editor-text-input").addEventListener("input", (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.text = e.target.value; renderEditor(); }
});

// ---------- Клавиатура: кнопка «Готово» и тап вне поля ----------
const textInputEl = $("editor-text-input");
const kbdClose = $("kbd-close");
const kbdDim = $("kbd-dim");

function positionKbdClose() {
  const vv = window.visualViewport;
  if (!vv) {
    kbdClose.style.top = "";
    kbdClose.style.bottom = "12px";
    return;
  }
  const h = 44;
  const top = vv.offsetTop + vv.height - h - 12;
  const maxTop = (window.innerHeight || vv.height) - h - 12;
  kbdClose.style.top = Math.max(12, Math.min(Math.round(top), maxTop)) + "px";
  kbdClose.style.bottom = "auto";
}

textInputEl.addEventListener("focus", () => {
  kbdClose.classList.remove("hidden");
  kbdDim.classList.add("show");
  positionKbdClose();
  setTimeout(positionKbdClose, 250);
  setTimeout(positionKbdClose, 500);
});
textInputEl.addEventListener("blur", () => {
  kbdClose.classList.add("hidden");
  kbdDim.classList.remove("show");
});
kbdClose.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  textInputEl.blur();
});
if (window.visualViewport) {
  const reposition = () => {
    if (document.activeElement === textInputEl) positionKbdClose();
  };
  window.visualViewport.addEventListener("resize", reposition);
  window.visualViewport.addEventListener("scroll", reposition);
}

// Тап в любом месте вне поля ввода закрывает клавиатуру
document.addEventListener("pointerdown", (e) => {
  // Не трогаем кнопку «Готово»: иначе blur закроет клавиатуру ещё до клика,
  // раскладка сместится и клик попадёт в кнопку под ней.
  if (e.target === kbdClose || kbdClose.contains(e.target)) return;
  if (document.activeElement === textInputEl && e.target !== textInputEl) {
    textInputEl.blur();
  }
}, true);

$("editor-size").addEventListener("input", (e) => {
  const idx = Number(e.target.value);
  const fontSize = SIZE_STEPS[idx] / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.fontSize = fontSize; renderEditor(); }
  editor.lastFontSize = fontSize;
  $("size-val").textContent = SIZE_STEPS[idx];
});

$("editor-stroke").addEventListener("input", (e) => {
  const value = Number(e.target.value) / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.stroke = value; renderEditor(); }
  editor.lastStroke = value;
});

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

$("btn-editor-text-back").addEventListener("click", () => {
  $("editor-text-input").blur();
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-editor-delete").addEventListener("click", () => {
  editor.texts = editor.texts.filter((x) => x.id !== editor.selectedId);
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

// ---------- Инструменты ----------
$("btn-editor-adjust").addEventListener("click", () => {
  editor.mode = "adjust";
  syncAdjustUI();
  syncEditorUI();
});

$("btn-editor-format").addEventListener("click", () => {
  editor.mode = "format";
  syncFormatUI();
  syncEditorUI();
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
  editor.mode = null;
  syncEditorUI();
});

// ---------- Эффекты ----------
$("btn-editor-effects").addEventListener("click", () => {
  editor.mode = "effects";
  syncEffectsUI();
  syncEditorUI();
});

$("fx-aberration").addEventListener("input", (e) => {
  editor.effects.aberration = Number(e.target.value);
  scheduleRender();
});
$("fx-jpeg").addEventListener("input", (e) => {
  editor.effects.jpeg = Number(e.target.value);
  scheduleRender();
});
$("fx-dither").addEventListener("input", (e) => {
  editor.effects.dither = Number(e.target.value);
  scheduleRender();
});
$("btn-fx-negative").addEventListener("click", () => {
  editor.effects.negative = !editor.effects.negative;
  syncEffectsUI();
  scheduleRender();
});
$("btn-fx-reset").addEventListener("click", () => {
  editor.effects = { aberration: 0, jpeg: 0, dither: 0, negative: false };
  syncEffectsUI();
  renderEditor();
});
$("btn-fx-done").addEventListener("click", () => {
  editor.mode = null;
  syncEditorUI();
});

document.querySelectorAll("#format-chips .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    editor.format = chip.dataset.format;
    syncFormatUI();
    applyFormat();
  });
});

$("btn-fit-stretch").addEventListener("click", () => {
  editor.fit = "stretch";
  syncFormatUI();
  renderEditor();
});

$("btn-fit-crop").addEventListener("click", () => {
  enterCropMode();
});

$("btn-format-done").addEventListener("click", () => {
  editor.mode = null;
  syncEditorUI();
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
  editor.mode = "crop";
  editorCanvas.width = editor.srcW;
  editorCanvas.height = editor.srcH;

  let ratio = null;
  if (editor.format !== "original") {
    const p = editor.format.split(":");
    ratio = Number(p[0]) / Number(p[1]);
  }

  editor.crop = {
    rect: initialCropRect(editor.srcW, editor.srcH, ratio),
    action: null,
    startRect: null,
    startPoint: null,
    base: buildCropBase(editor.srcW, editor.srcH),
  };
  syncEditorUI();
  renderCrop();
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
}

function handleCropDown(e) {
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

  if (a === "move") {
    x = clamp(s.x + dx, 0, W - s.w);
    y = clamp(s.y + dy, 0, H - s.h);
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
  const iw = editor.image.naturalWidth;
  const ih = editor.image.naturalHeight;

  const sx = (r.x / W) * iw;
  const sy = (r.y / H) * ih;
  const sw = (r.w / W) * iw;
  const sh = (r.h / H) * ih;

  const cap = Math.min(1, MAX_DIM / Math.max(sw, sh));
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(sw * cap));
  out.height = Math.max(1, Math.round(sh * cap));
  out.getContext("2d").drawImage(editor.image, sx, sy, sw, sh, 0, 0, out.width, out.height);

  const dataURL = out.toDataURL("image/png");
  const img = new Image();
  img.onload = () => {
    editor.image = img;
    editor.imgVersion++;
    editor.srcW = out.width;
    editor.srcH = out.height;
    editor.format = "original";
    editor.fit = "stretch";
    editor.mode = null;
    editor.crop = null;
    applyFormat();
    syncFormatUI();
    syncEditorUI();
  };
  img.src = dataURL;
}

$("btn-crop-apply").addEventListener("click", applyCrop);
$("btn-crop-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.crop = null;
  applyFormat();
  syncEditorUI();
});

// ---------- Перетаскивание ----------
function canvasPoint(e) {
  const rect = editorCanvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (editorCanvas.width / rect.width),
    y: (e.clientY - rect.top) * (editorCanvas.height / rect.height),
  };
}

function hitTest(px, py) {
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  for (let i = editor.texts.length - 1; i >= 0; i--) {
    const t = editor.texts[i];
    const m = textMetrics(editorCtx, t, W, H);
    const pad = t.fontSize * H * 0.1 + 8;
    if (
      px >= m.cx - m.w / 2 - pad && px <= m.cx + m.w / 2 + pad &&
      py >= m.cy - m.h / 2 - pad && py <= m.cy + m.h / 2 + pad
    ) return t;
  }
  return null;
}

function lockVerticalSwipe(lock) {
  if (!tg) return;
  try {
    if (lock && typeof tg.disableVerticalSwipes === "function") tg.disableVerticalSwipes();
    else if (!lock && typeof tg.enableVerticalSwipes === "function") tg.enableVerticalSwipes();
  } catch (e) { /* ignore */ }
}

editorCanvas.addEventListener("pointerdown", (e) => {
  if (editor.mode === "crop") { handleCropDown(e); return; }
  if (!editor.image) return;
  lockVerticalSwipe(true);
  editorCanvas.setPointerCapture(e.pointerId);
  const p = canvasPoint(e);
  const hit = hitTest(p.x, p.y);
  if (hit) {
    selectText(hit.id);
    editor.dragging = true;
    editor.dragStart = { px: p.x, py: p.y, tx: hit.x, ty: hit.y };
  } else {
    editor.selectedId = null;
    editor.mode = null;
    syncEditorUI();
    renderEditor();
  }
});

editorCanvas.addEventListener("pointermove", (e) => {
  if (editor.mode === "crop") { handleCropMove(e); return; }
  if (!editor.dragging || editor.selectedId == null) return;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  const p = canvasPoint(e);
  const W = editorCanvas.width;
  const H = editorCanvas.height;
  t.x = clamp(editor.dragStart.tx + (p.x - editor.dragStart.px) / W, 0, 1);
  t.y = clamp(editor.dragStart.ty + (p.y - editor.dragStart.py) / H, 0, 1);
  renderEditor();
});

function endDrag() {
  editor.dragging = false;
  editor.dragStart = null;
  if (editor.crop) editor.crop.action = null;
  lockVerticalSwipe(false);
}
editorCanvas.addEventListener("pointerup", endDrag);
editorCanvas.addEventListener("pointercancel", endDrag);

editorCanvas.addEventListener("touchmove", (e) => {
  if (editor.dragging || (editor.mode === "crop" && editor.crop && editor.crop.action)) {
    e.preventDefault();
  }
}, { passive: false });

// ---------- Сохранение / копирование ----------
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
    toast("Скопировано");
    return true;
  } catch (e) {
    return false;
  }
}

async function saveAction(dataURL, filename) {
  if (isIOS) {
    const file = dataURLtoFile(dataURL, filename);
    const r = await tryShareFile(file);
    if (r === "ok" || r === "cancelled") { toast("Готово"); return; }
    if (downloadBlob(dataURL, filename)) { toast("Скачивание файла"); return; }
    toast("Не удалось сохранить");
    return;
  }

  if (isAndroid) {
    if (downloadBlob(dataURL, filename)) { toast("Скачивание файла"); return; }
    const file = dataURLtoFile(dataURL, filename);
    const r = await tryShareFile(file);
    toast(r === "ok" || r === "cancelled" ? "Готово" : "Не удалось");
    return;
  }

  // Десктоп: копируем в буфер, без системного шит-листа
  if (await copyImage(dataURL)) return;
  if (downloadBlob(dataURL, filename)) { toast("Скачивание файла"); return; }
  toast("Не удалось сохранить");
}

function setSaveLabels() {
  const label = isMobile ? "Сохранить" : "Копировать";
  const e = $("btn-editor-save");
  const d = $("btn-demo-save");
  if (e) e.textContent = label;
  if (d) d.textContent = label;
}

$("btn-editor-save").addEventListener("click", async () => {
  if (!editor.image || editor.mode === "crop") return;
  await saveAction(editorCanvas.toDataURL("image/png"), "picture.png");
});

// ---------- ДЕМОТИВАТОР ----------
function setDemoStep(step) {
  demo.step = step;
  document.querySelectorAll(".demo-step").forEach((d) => d.classList.remove("active"));
  $("demo-step-" + step).classList.add("active");

  const order = ["image", "text", "result"];
  document.querySelectorAll(".step").forEach((s) => {
    s.classList.remove("active", "done");
    const idx = order.indexOf(s.dataset.step);
    const cur = order.indexOf(step);
    if (idx === cur) s.classList.add("active");
    else if (idx < cur) s.classList.add("done");
  });

  if (step === "text") { renderLayersUI(); renderDemo(); }
  else if (step === "result") renderDemo();
}

document.querySelectorAll("[data-nav-step]").forEach((btn) => {
  btn.addEventListener("click", () => setDemoStep(btn.dataset.navStep));
});

$("file-demo").addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!f) return;
  const url = URL.createObjectURL(f);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    demo.image = img;
    demo.layers = [{ id: layerUid++, text: "" }];
    setDemoStep("text");
  };
  img.src = url;
});

$("btn-demo-add-layer").addEventListener("click", () => {
  demo.layers.push({ id: layerUid++, text: "" });
  renderLayersUI();
  renderDemo();
  const areas = $("demo-layers").querySelectorAll("textarea");
  if (areas.length) areas[areas.length - 1].focus();
});

$("btn-demo-add-layer-result").addEventListener("click", () => {
  demo.layers.push({ id: layerUid++, text: "" });
  setDemoStep("text");
  const areas = $("demo-layers").querySelectorAll("textarea");
  if (areas.length) areas[areas.length - 1].focus();
});

function renderLayersUI() {
  const wrap = $("demo-layers");
  wrap.innerHTML = "";

  demo.layers.forEach((layer, idx) => {
    const box = document.createElement("div");
    box.className = "layer";

    const head = document.createElement("div");
    head.className = "layer-head";

    const label = document.createElement("span");
    label.className = "layer-label";
    label.textContent = idx === 0 ? "Заголовок" : "Подпись " + idx;
    head.appendChild(label);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "text-btn small";
    del.textContent = "Удалить";
    del.disabled = demo.layers.length <= 1;
    del.addEventListener("click", () => {
      demo.layers.splice(idx, 1);
      renderLayersUI();
      renderDemo();
    });
    head.appendChild(del);

    box.appendChild(head);

    const ta = document.createElement("textarea");
    ta.className = "text-input";
    ta.rows = 2;
    ta.maxLength = 300;
    ta.placeholder = idx === 0 ? "Заголовок демотиватора" : "Текст слоя";
    ta.value = layer.text;
    ta.addEventListener("input", (e) => {
      layer.text = e.target.value;
      renderDemo();
    });
    box.appendChild(ta);

    wrap.appendChild(box);
  });
}

$("btn-demo-save").addEventListener("click", async () => {
  if (!demo.image) return;
  await saveAction(demoCanvases[1].node.toDataURL("image/png"), "demotivator.png");
});

// ---------- Рендер демотиватора ----------
function renderDemo() {
  if (!demo.image) return;
  demoCanvases.forEach(({ node, ctx }) => {
    node.width = DEMO_SIZE;
    node.height = DEMO_SIZE;
    drawDemotivator(ctx, DEMO_SIZE);
  });
}

function drawDemotivator(ctx, S) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, S, S);

  const M = 42;
  const FW = 8;
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = FW;
  ctx.strokeRect(M, M, S - M * 2, S - M * 2);

  const P = 90;
  const cx = M + P;
  const cy = M + P;
  const cw = S - 2 * (M + P);
  const ch = S - 2 * (M + P);

  const titleFont = Math.round(S * 0.07);
  const bodyFont = Math.round(S * 0.034);

  const used = demo.layers.filter((l) => l.text && l.text.trim());
  const items = used.map((l, i) => {
    const big = i === 0;
    const fs = big ? titleFont : bodyFont;
    ctx.save();
    ctx.font = `${fs}px ${FONT_STACK}`;
    const lines = wrapText(ctx, l.text.trim(), cw);
    ctx.restore();
    const lh = fs * (big ? 1.16 : 1.22);
    return { lines, fs, lh, h: lines.length * lh };
  });

  const gap = S * 0.024;
  const textTotal = items.reduce((a, it) => a + it.h, 0) + gap * Math.max(0, items.length - 1);
  const imgAreaH = Math.max(ch * 0.22, ch - textTotal);

  const iw = demo.image.naturalWidth;
  const ih = demo.image.naturalHeight;
  const sc = Math.min(cw / iw, imgAreaH / ih);
  const dw = iw * sc;
  const dh = ih * sc;
  const dx = cx + (cw - dw) / 2;
  const dy = cy + (imgAreaH - dh) / 2;

  ctx.drawImage(demo.image, dx, dy, dw, dh);

  if (!items.length) return;

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#000000";

  let y = cy + imgAreaH + gap * 0.6;

  items.forEach((it, i) => {
    ctx.font = `${it.fs}px ${FONT_STACK}`;
    ctx.lineWidth = Math.max(it.fs * 0.13, 3);
    it.lines.forEach((line) => {
      ctx.strokeText(line, S / 2, y);
      ctx.fillText(line, S / 2, y);
      y += it.lh;
    });
    if (i < items.length - 1) y += gap;
  });

  ctx.restore();
}

// ---------- Инициализация ----------
async function init() {
  try {
    if (document.fonts && document.fonts.load) {
      await document.fonts.load('400 100px "Anton"');
      await document.fonts.ready;
    }
  } catch (e) { /* ignore */ }

  buildTicks();
  setSaveLabels();
  syncEditorUI();
  renderLayersUI();
  setDemoStep("image");
}

init();
