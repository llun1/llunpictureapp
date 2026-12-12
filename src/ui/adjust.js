"use strict";

/* Коррекция: обработчики панели. */

// ---------- Коррекция ----------
// ---------- Эффекты поверх картинки и текста ----------

// ---------- Базовое изображение ----------
// ---------- Демотиватор как инструмент ----------
// ---------- Рендер ----------
// ---------- UI ----------
// ---------- Загрузка фото ----------
$("file-editor").addEventListener("change", (e) => {
  const f = e.target.files && e.target.files[0];
  if (f) loadImageIntoEditor(f);
  e.target.value = "";
});

// ---------- Текстовые слои ----------
// ---------- Коррекция ----------
$("btn-editor-adjust").addEventListener("click", () => {
  editor.editingLayerIndex = null;
  editor.formatEditIndex = null;
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  editor.sliderBase = buildComposite(previewLimit());
  editor.mode = "adjust";
  syncAdjustUI();
  syncEditorUI();
  renderEditor();
});

$("adj-brightness").addEventListener("input", (e) => {
  editor.adjust.brightness = Number(e.target.value) / 100;
  scheduleRender();
});
$("adj-contrast").addEventListener("input", (e) => {
  editor.adjust.contrast = Number(e.target.value) / 100;
  scheduleRender();
});
$("adj-saturation").addEventListener("input", (e) => {
  editor.adjust.saturation = Number(e.target.value) / 100;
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
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  syncAdjustUI();
  renderEditor();
});

$("btn-adjust-done").addEventListener("click", () => {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "adjust") op.params = Object.assign({}, editor.adjust);
    editor.editingLayerIndex = null;
  } else if (hasPendingAdjust()) {
    addLayer({ type: "adjust", params: Object.assign({}, editor.adjust) });
    editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
    syncAdjustUI();
  }
  editor.sliderBase = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});
