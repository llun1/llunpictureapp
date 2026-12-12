"use strict";

/* Слои: подписи, лимит и сетка. */

function layerLabel(op) {
  if (!op) return "Слой";
  if (op.type === "text") return "Текст";
  if (op.type === "adjust") return "Коррекция";
  if (op.type === "effects") return "Эффекты";
  if (op.type === "stretch") return "Растяжение";
  if (op.type === "crop") return "Обрезка";
  if (op.type === "rotate") return "Поворот";
  if (op.type === "flip") return "Отражение";
  if (op.type === "format") return "Формат";
  if (op.type === "demotivator") return "Демотиватор";
  if (op.type === "watermark") return "Вотермарка";
  if (op.type === "blur") return "Размытие";
  if (op.type === "expand") return "Расширить";
  return "Пустой слой";
}

function syncLayerLimitUI() {
  const full = editor.layers.length >= 8;
  ["btn-editor-edit-text", "btn-editor-effects", "btn-editor-adjust", "btn-editor-format", "btn-editor-add-text", "btn-demotivator", "btn-watermark", "btn-blur", "btn-expand", "btn-layer-insert"].forEach((id) => {
    const el = $(id);
    if (!el) return;
    el.disabled = full;
    el.classList.toggle("disabled", full);
  });
  const bf = $("layers-butterfly");
  if (bf) bf.classList.toggle("hidden", !full);

  const ins = $("btn-layer-insert");
  if (ins) {
    const noop = editor.activeLayer < 0 || editor.activeLayer >= editor.layers.length;
    ins.disabled = noop;
    ins.classList.toggle("disabled", noop);
  }
  const del = $("btn-layer-delete");
  if (del) {
    const empty = editor.layers.length === 0 || editor.activeLayer === -2;
    del.disabled = empty;
    del.classList.toggle("disabled", empty);
  }
}

function renderLayersUI() {
  const wrap = $("layer-squares");
  if (!wrap) return;
  wrap.innerHTML = "";
  for (let i = 0; i < 9; i++) {
    const d = document.createElement("div");
    d.className = "layer-square";
    if (i === 0) {
      d.classList.add("filled");
      d.classList.add("base");
      if (editor.activeLayer === -2) d.classList.add("current");
      d.addEventListener("click", () => {
        editor.activeLayer = -2;
        renderEditor();
        renderLayersUI();
      });
    } else {
      const opIndex = i - 1;
      if (opIndex < editor.layers.length) d.classList.add("filled");
      if (editor.activeLayer === opIndex && opIndex < editor.layers.length) d.classList.add("current");
      d.addEventListener("click", () => {
        if (opIndex >= editor.layers.length) return;
        editor.activeLayer = opIndex;
        renderEditor();
        renderLayersUI();
      });
    }
    wrap.appendChild(d);
  }
  const name = $("layer-name");
  if (name) {
    if (editor.activeLayer === -2) {
      name.textContent = "Фон";
    } else if (editor.activeLayer >= 0 && editor.layers[editor.activeLayer]) {
      name.textContent = "Слой " + (editor.activeLayer + 1) + " — " + layerLabel(editor.layers[editor.activeLayer]);
    } else {
      name.textContent = "Фон";
    }
  }
  syncLayerLimitUI();
}

// ---------- Слои UI ----------
$("btn-editor-layers").addEventListener("click", () => {
  editor.mode = "layers";
  if (editor.activeLayer === -1 || editor.activeLayer >= editor.layers.length) {
    editor.activeLayer = editor.layers.length ? editor.layers.length - 1 : -2;
  }
  syncEditorUI();
  syncLayerLimitUI();
  renderLayersUI();
  renderEditor();
});

$("btn-layers-done").addEventListener("click", () => {
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-layer-delete").addEventListener("click", () => {
  if (editor.activeLayer === -2) return;
  if (editor.activeLayer < 0 || editor.activeLayer >= editor.layers.length) return;
  const op = editor.layers[editor.activeLayer];
  if (op && op.type === "text") {
    const ids = op.textIds || [];
    editor.texts = editor.texts.filter((t) => ids.indexOf(t.id) === -1);
    if (editor.textSession === op) editor.textSession = null;
  }
  editor.layers.splice(editor.activeLayer, 1);
  editor.activeLayer = editor.layers.length - 1;
  editor.sliderBase = null;
  editor.dragPrefix = null;
  syncLayerLimitUI();
  renderEditor();
  renderLayersUI();
});

$("btn-layer-insert").addEventListener("click", () => {
  const idx = editor.activeLayer;
  if (idx < 0 || idx >= editor.layers.length) return;
  const op = editor.layers[idx];
  editor.editingLayerIndex = idx;
  if (op.type === "adjust") {
    editor.adjust = Object.assign({}, op.params);
    editor.sliderBase = buildComposite(idx - 1);
    editor.mode = "adjust";
    syncAdjustUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "effects") {
    editor.effects = Object.assign({}, op.params);
    editor.sliderBase = buildComposite(idx - 1);
    editor.mode = "effects";
    syncEffectsUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "text") {
    const id = (op.textIds || [])[0];
    if (id != null) selectText(id, false);
  } else if (op.type === "demotivator") {
    openDemoDialog(op.title || "", op.caption || "", idx);
  } else if (op.type === "expand") {
    editor.expandSide = op.side || "top";
    editor.expandHeight = op.height != null ? op.height : 10;
    editor.expandColor = op.color || "#ffffff";
    editor.expandBase = buildComposite(idx - 1);
    editor.mode = "expand";
    syncExpandUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "blur") {
    editor.blurStrength = op.strength || 60;
    editor.blurRadius = op.radius != null ? op.radius : 35;
    editor.blurTransition = op.transition != null ? op.transition : 25;
    editor.blurCenter = { x: op.cx != null ? op.cx : 0.5, y: op.cy != null ? op.cy : 0.5 };
    editor.blurDragBase = null;
    editor.blurAdjusting = false;
    editor.mode = "blur";
    syncBlurSliders();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "watermark") {
    editor.watermarkPreview = op.text || WM_KOTO;
    editor.watermarkSize = op.size || 14;
    editor.mode = "watermark";
    syncWatermarkUI();
    syncEditorUI();
    renderEditor();
  } else if (op.type === "format" || op.type === "stretch" || op.type === "crop" || op.type === "rotate" || op.type === "flip") {
    editor.layers.splice(idx, 1);
    editor.formatEditIndex = idx;
    editor.activeLayer = idx - 1;
    editor.pendingFormat = [];
    editor.stretchPreview = null;
    editor.crop = null;
    editor.mode = "format";
    syncLayerLimitUI();
    syncFormatUI();
    syncEditorUI();
    renderEditor();
  }
});
