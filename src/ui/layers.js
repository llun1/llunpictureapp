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
