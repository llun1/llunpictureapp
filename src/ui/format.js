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

// ---------- Формат ----------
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
