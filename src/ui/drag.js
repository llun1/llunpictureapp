"use strict";

/* Перетаскивание, hit-test и направляющие. */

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
