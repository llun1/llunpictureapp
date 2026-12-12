"use strict";

/* Кадрирование и рамка формата. */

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
  if (hasPixelAdjust(editor.adjust)) applyPixelAdjustToCtx(x, W, H, editor.adjust);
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
