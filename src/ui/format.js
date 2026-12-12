"use strict";

/* Формат: вход, применение и чипы соотношений. */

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
