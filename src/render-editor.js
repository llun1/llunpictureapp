"use strict";

/* ============================================================
   DOM-рендер редактора. Вызывается после инициализации app.js.
   ============================================================ */

let renderPending = false;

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

function scheduleRender() {
  if (renderPending) return;
  renderPending = true;
  requestAnimationFrame(() => {
    renderPending = false;
    renderEditor();
  });
}
