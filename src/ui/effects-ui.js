"use strict";

/* Эффекты: обработчики панели. */

// ---------- Эффекты ----------
$("btn-editor-effects").addEventListener("click", () => {
  editor.editingLayerIndex = null;
  editor.formatEditIndex = null;
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  editor.sliderBase = buildComposite(previewLimit());
  editor.mode = "effects";
  syncEffectsUI();
  syncEditorUI();
  renderEditor();
});

$("fx-aberration").addEventListener("input", (e) => {
  editor.effects.aberration = Number(e.target.value);
  scheduleRender();
});
$("fx-jpeg").addEventListener("input", (e) => {
  editor.effects.jpeg = Number(e.target.value);
  scheduleRender();
});
$("btn-fx-negative").addEventListener("click", () => {
  editor.effects.negative = !editor.effects.negative;
  syncEffectsUI();
  scheduleRender();
});
$("fx-compress").addEventListener("input", (e) => {
  editor.effects.compress = Number(e.target.value);
  scheduleRender();
});

$("btn-fx-reset").addEventListener("click", () => {
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  syncEffectsUI();
  renderEditor();
});
$("btn-fx-done").addEventListener("click", () => {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "effects") op.params = Object.assign({}, editor.effects);
    editor.editingLayerIndex = null;
  } else if (hasPendingEffects()) {
    addLayer({ type: "effects", params: Object.assign({}, editor.effects) });
    editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
    syncEffectsUI();
  }
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});
