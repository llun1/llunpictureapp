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

$("btn-editor-edit-text").addEventListener("click", () => {
  const t = createText(DEFAULT_TEXT);
  editor.texts.push(t);
  if (!startTextSession(t)) { editor.texts = editor.texts.filter((x) => x.id !== t.id); return; }
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id, false);
});

$("btn-editor-type").addEventListener("click", () => {
  const hint = $("type-butterfly");
  if (hint) hint.remove();

  const t = editor.texts.find((x) => x.id === editor.selectedId);
  openTextEditor(t);
});

$("btn-editor-add-text").addEventListener("click", () => {
  trimTextEnd(editor.texts.find((x) => x.id === editor.selectedId));
  const t = createText(DEFAULT_TEXT);
  editor.texts.push(t);
  addTextToSession(t);
  editor.lastFontSize = t.fontSize;
  editor.lastFont = t.font;
  selectText(t.id, false);
});

$("editor-text-input").addEventListener("blur", () => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  trimTextEnd(t);
  renderEditor();
});

$("editor-text-input").addEventListener("input", (e) => {
  let value = e.target.value;
  if (editor.placeholderPending) {
    editor.placeholderPending = false;
    if (value !== DEFAULT_TEXT) {
      if (value.indexOf(DEFAULT_TEXT) === 0) value = value.slice(DEFAULT_TEXT.length);
      else if (value.lastIndexOf(DEFAULT_TEXT) === value.length - DEFAULT_TEXT.length) {
        value = value.slice(0, value.length - DEFAULT_TEXT.length);
      } else if (DEFAULT_TEXT.indexOf(value) === 0) value = "";
      else value = value.replace(DEFAULT_TEXT, "");
      e.target.value = value;
    }
  }
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.text = value; scheduleRender(); }
});

$("btn-align-left").addEventListener("click", () => setTextAlign("left"));
$("btn-align-center").addEventListener("click", () => setTextAlign("center"));
$("btn-align-right").addEventListener("click", () => setTextAlign("right"));

$("editor-color").addEventListener("input", onTextColor);
$("editor-color").addEventListener("change", onTextColor);
$("editor-stroke-color").addEventListener("input", onStrokeColor);
$("editor-stroke-color").addEventListener("change", onStrokeColor);

$("editor-font").addEventListener("change", async (e) => {
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (!t) return;
  const chosen = FONTS[e.target.value] ? e.target.value : "impact";
  e.target.value = chosen;
  t.font = chosen;
  editor.lastFont = chosen;
  const f = FONTS[chosen];
  if (f && f.load) {
    try { await document.fonts.load(f.load); } catch (err) { /* ignore */ }
  }
  renderEditor();
});

$("editor-size").addEventListener("input", (e) => {
  const idx = Number(e.target.value);
  const fontSize = SIZE_STEPS[idx] / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.fontSize = fontSize; renderEditor(); }
  editor.lastFontSize = fontSize;
});

$("editor-stroke").addEventListener("input", (e) => {
  const idx = Number(e.target.value);
  const stroke = STROKE_STEPS[idx] / 100;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (t) { t.stroke = stroke; renderEditor(); }
  editor.lastStroke = stroke;
});

$("btn-editor-text-back").addEventListener("click", () => {
  const current = editor.texts.find((x) => x.id === editor.selectedId);
  trimTextEnd(current);
  editor.editingLayerIndex = null;
  editor.textSession = null;
  $("editor-text-input").blur();
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});

$("btn-editor-delete").addEventListener("click", () => {
  const id = editor.selectedId;
  editor.texts = editor.texts.filter((x) => x.id !== id);
  editor.layers.forEach((l) => {
    if (l.type === "text" && l.textIds) l.textIds = l.textIds.filter((x) => x !== id);
  });
  editor.layers = editor.layers.filter((l) => !(l.type === "text" && (!l.textIds || l.textIds.length === 0)));
  if (editor.textSession && editor.layers.indexOf(editor.textSession) === -1) editor.textSession = null;
  editor.activeLayer = editor.layers.length - 1;
  editor.selectedId = null;
  editor.mode = null;
  syncEditorUI();
  renderEditor();
});
