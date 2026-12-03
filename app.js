"use strict";

/* ============================================================
   Meme Studio — Telegram Mini App
   Редактор мемов + мастер демотиваторов
   ============================================================ */

// ---------- Telegram WebApp ----------
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  try {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor("#0e0f11");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#0e0f11");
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
  root.setProperty("--text", p.text_color || (dark ? "#f2f3f5" : "#111315"));
  root.setProperty("--muted", p.hint_color || (dark ? "#9aa0a6" : "#6b7076"));
  root.setProperty("--surface", p.secondary_bg_color || (dark ? "#17191c" : "#f4f5f6"));
  root.setProperty("--surface2", p.secondary_bg_color || (dark ? "#1f2226" : "#e9ebed"));
}

applyTheme();

// ---------- Константы ----------
const FONT_STACK = '"Anton", "Impact", "Arial Black", "Arial", sans-serif';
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
const SUPPORTS_FILTER = typeof editorCtx.filter === "string";

const demoCanvases = [$("demo-canvas"), $("demo-canvas-2")].map((node) => ({
  node,
  ctx: node.getContext("2d"),
}));

// ---------- Состояние редактора ----------
const editor = {
  image: null,
  srcW: 0,
  srcH: 0,
  format: "original",   // original | 1:1 | 4:5 | 9:16 | 16:9 | 4:3 | 3:4
  fit: "stretch",       // stretch | crop
  adjust: { brightness: 0, contrast: 0, warmth: 0, grain: 0 },
  texts: [],
  selectedId: null,
  mode: null,           // null | text | adjust | format
  dragging: false,
  dragStart: null,
};

let uid = 1;
function newText(text) {
  return { id: uid++, text: text, x: 0.5, y: 0.5, fontSize: 0.12, stroke: 0.12 };
}

// ---------- Состояние демотиватора ----------
const demo = {
  image: null,
  layers: [{ id: 1, text: "" }],
  step: "image",
};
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

// ---------- Текст на canvas ----------
function renderText(ctx, item, W, H) {
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  const cx = item.x * W;
  const totalH = lines.length * lineH;
  const startY = item.y * H - totalH / 2;

  ctx.save();
  ctx.font = `${fontSize}px ${FONT_STACK}`;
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
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  let maxW = 0;
  ctx.save();
  ctx.font = `${fontSize}px ${FONT_STACK}`;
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

// ---------- Коррекция фото ----------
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

function buildFilter() {
  const b = clamp(1 + editor.adjust.brightness, 0, 3);
  const c = clamp(1 + editor.adjust.contrast, 0, 3);
  return `brightness(${b}) contrast(${c})`;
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

function drawBaseImage(ctx, W, H) {
  const img = editor.image;
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;

  ctx.save();
  if (SUPPORTS_FILTER) ctx.filter = buildFilter();

  if (editor.format === "original" || editor.fit === "stretch") {
    // растягиваем на весь холст — без обрезки (для квадрата и пресетов)
    ctx.drawImage(img, 0, 0, W, H);
  } else {
    // обрезка: заполняем кадр с сохранением пропорций
    const s = Math.max(W / iw, H / ih);
    const dw = iw * s;
    const dh = ih * s;
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  ctx.restore();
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

// ---------- UI редактора ----------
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
  toggle("editor-selected", has && m === "text");
  toggle("editor-row-save", has);
  toggle("editor-hint", has && !m);
  $("editor-empty").classList.toggle("hidden", has);
  editorCanvas.classList.toggle("hidden", !has);
}

function syncAdjustUI() {
  $("adj-brightness").value = Math.round(editor.adjust.brightness * 100);
  $("adj-contrast").value = Math.round(editor.adjust.contrast * 100);
  $("adj-warmth").value = Math.round(editor.adjust.warmth * 50);
  $("adj-grain").value = Math.round(editor.adjust.grain * 100);
}

function syncFormatUI() {
  document.querySelectorAll("#format-chips .chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.format === editor.format);
  });
  $("btn-fit-stretch").classList.toggle("active", editor.fit === "stretch");
  $("btn-fit-crop").classList.toggle("active", editor.fit === "crop");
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
    editor.format = "original";
    editor.fit = "stretch";
    editor.adjust = { brightness: 0, contrast: 0, warmth: 0, grain: 0 };
    editor.texts = [];
    editor.selectedId = null;
    editor.mode = null;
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
    $("editor-size").value = Math.round(t.fontSize * 100);
    $("editor-stroke").value = Math.round(t.stroke * 100);
  }
  syncEditorUI();
  renderEditor();
}

$("btn-editor-edit-text").addEventListener("click", () => {
  let t = editor.texts[editor.texts.length - 1];
  if (!t) {
    t = newText("ТЕКСТ");
    editor.texts.push(t);
  }
  selectText(t.id);
  $("editor-text-input").focus();
  $("editor-text-input").select();
});

$("btn-editor-add-text").addEventListener("click", () => {
  const t = newText("ТЕКСТ");
  editor.texts.push(t);
  selectText(t.id);
});

$("editor-text-input").addEventListener("input", (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.text = e.target.value; renderEditor(); }
});

$("editor-size").addEventListener("input", (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.fontSize = Number(e.target.value) / 100; renderEditor(); }
});

$("editor-stroke").addEventListener("input", (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.stroke = Number(e.target.value) / 100; renderEditor(); }
});

$("btn-editor-delete").addEventListener("click", () => {
  editor.texts = editor.texts.filter((x) => x.id !== editor.selectedId);
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-editor-done-text").addEventListener("click", () => {
  $("editor-text-input").blur();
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
$("adj-warmth").addEventListener("input", (e) => {
  editor.adjust.warmth = Number(e.target.value) / 50;
  scheduleRender();
});
$("adj-grain").addEventListener("input", (e) => {
  editor.adjust.grain = Number(e.target.value) / 100;
  scheduleRender();
});

$("btn-adjust-reset").addEventListener("click", () => {
  editor.adjust = { brightness: 0, contrast: 0, warmth: 0, grain: 0 };
  syncAdjustUI();
  renderEditor();
});

$("btn-adjust-done").addEventListener("click", () => {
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
  editor.fit = "crop";
  syncFormatUI();
  renderEditor();
});

$("btn-format-done").addEventListener("click", () => {
  editor.mode = null;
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
  lockVerticalSwipe(false);
}
editorCanvas.addEventListener("pointerup", endDrag);
editorCanvas.addEventListener("pointercancel", endDrag);

editorCanvas.addEventListener("touchmove", (e) => {
  if (editor.dragging) e.preventDefault();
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

  // Десктоп: копируем в буфер обмена (не открываем AirDrop/Mail/Notes)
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
  if (!editor.image) return;
  await saveAction(editorCanvas.toDataURL("image/png"), "meme.png");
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

  setSaveLabels();
  syncEditorUI();
  renderLayersUI();
  setDemoStep("image");
}

init();
