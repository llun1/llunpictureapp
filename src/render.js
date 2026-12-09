"use strict";

/* ============================================================
   Пайплайн композитинга: слои, формат, базовый Canvas.
   DOM-рендер экрана остаётся в app.js.
   ============================================================ */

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
  if (hasPixelAdjust(editor.adjust)) applyPixelAdjustToCtx(x, W, H, editor.adjust);

  baseCache = { key: key, canvas: c };
  return c;
}

function drawBaseImage(ctx, W, H) {
  ctx.drawImage(getBaseCanvas(W, H), 0, 0);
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
