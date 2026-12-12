"use strict";

/* Текстовая панель: создание, выбор и стиль текста. */

function computeDefaultSize(fontKey) {
  const W = editor.srcW || 800;
  const H = editor.srcH || 800;
  const f = FONTS[fontKey] || FONTS.impact;
  const probe = 100;
  editorCtx.save();
  editorCtx.font = `${f.weight} ${probe}px ${f.css}`;
  const w = editorCtx.measureText("W".repeat(20)).width || probe * 10;
  editorCtx.restore();
  const sizeAbs = probe * ((W * 0.88) / w);
  return clamp(sizeAbs / H, 0.03, 0.45);
}

function createText(text) {
  const t = newText(text);
  t.font = editor.lastFont || "impact";
  t.fontSize = editor.lastFontSize != null ? editor.lastFontSize : computeDefaultSize(t.font);
  t.stroke = editor.lastStroke != null ? editor.lastStroke : 0.12;
  t.align = editor.lastAlign || "center";
  t.color = editor.lastColor || "#ffffff";
  t.strokeColor = editor.lastStrokeColor || "#000000";
  return t;
}

function syncTextStyleUI(t) {
  const align = t.align || "center";
  $("btn-align-left").classList.toggle("active", align === "left");
  $("btn-align-center").classList.toggle("active", align === "center");
  $("btn-align-right").classList.toggle("active", align === "right");
  $("editor-color").value = t.color || "#ffffff";
  $("editor-stroke-color").value = t.strokeColor || "#000000";
}

function selectText(id, focusInput) {
  editor.selectedId = id;
  editor.mode = "text";
  const li = editor.layers.findIndex((l) => l.type === "text" && (l.textIds || []).indexOf(id) !== -1);
  editor.textSession = li >= 0 ? editor.layers[li] : null;
  const t = editor.texts.find((x) => x.id === id);
  if (t) {
    $("editor-text-input").value = t.text;
    $("editor-font").value = t.font || "impact";
    syncSizeUI(t.fontSize);
    syncStrokeUI(t.stroke);
    syncTextStyleUI(t);
    editor.lastFont = t.font || "impact";
    editor.lastFontSize = t.fontSize;
    editor.lastStroke = t.stroke;
    editor.lastAlign = t.align || "center";
    editor.lastColor = t.color || "#ffffff";
    editor.lastStrokeColor = t.strokeColor || "#000000";
  }
  syncEditorUI();
  renderEditor();
  if (focusInput) textInputEl.focus();
}

function startTextSession(t) {
  if (editor.layers.length >= 8) return false;
  const layer = { type: "text", textIds: [t.id] };
  editor.textSession = layer;
  addLayer(layer);
  return true;
}

function addTextToSession(t) {
  const s = editor.textSession;
  if (s && editor.layers.indexOf(s) !== -1) {
    s.textIds.push(t.id);
    editor.activeLayer = editor.layers.indexOf(s);
  } else {
    startTextSession(t);
  }
}

function setTextAlign(a) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.align = a;
  editor.lastAlign = a;
  syncTextStyleUI(t);
  renderEditor();
}

function onTextColor(e) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.color = e.target.value;
  editor.lastColor = e.target.value;
  renderEditor();
}

function onStrokeColor(e) {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  t.strokeColor = e.target.value;
  editor.lastStrokeColor = e.target.value;
  renderEditor();
}
