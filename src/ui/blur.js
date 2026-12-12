"use strict";

/* Размытие фона. */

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
