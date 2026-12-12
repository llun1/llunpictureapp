"use strict";

/* Вотермарка. */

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
