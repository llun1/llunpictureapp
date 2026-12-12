"use strict";

/* Расширение холста. */

function syncExpandUI() {
  $("expand-top").classList.toggle("active", editor.expandSide === "top");
  $("expand-bottom").classList.toggle("active", editor.expandSide === "bottom");
  $("expand-color").value = editor.expandColor;
  $("expand-height").value = editor.expandHeight;
}

function openExpandPanel(editIndex) {
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  if (editIndex == null) {
    editor.expandSide = "top";
    editor.expandHeight = 10;
    editor.expandColor = "#ffffff";
  }
  const baseLimit = editIndex != null ? editIndex - 1 : previewLimit();
  editor.expandBase = buildComposite(baseLimit);
  editor.mode = "expand";
  syncExpandUI();
  syncEditorUI();
  renderEditor();
}


function syncExpandUI() {
  $("expand-top").classList.toggle("active", editor.expandSide === "top");
  $("expand-bottom").classList.toggle("active", editor.expandSide === "bottom");
  $("expand-color").value = editor.expandColor;
  $("expand-height").value = editor.expandHeight;
}

function openExpandPanel(editIndex) {
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  if (editIndex == null) {
    editor.expandSide = "top";
    editor.expandHeight = 10;
    editor.expandColor = "#ffffff";
  }
  const baseLimit = editIndex != null ? editIndex - 1 : previewLimit();
  editor.expandBase = buildComposite(baseLimit);
  editor.mode = "expand";
  syncExpandUI();
  syncEditorUI();
  renderEditor();
}

$("btn-expand").addEventListener("click", () => openExpandPanel(null));

$("expand-top").addEventListener("click", () => {
  editor.expandSide = "top";
  syncExpandUI();
  renderEditor();
});
$("expand-bottom").addEventListener("click", () => {
  editor.expandSide = "bottom";
  syncExpandUI();
  renderEditor();
});
$("expand-color").addEventListener("input", (e) => {
  editor.expandColor = e.target.value;
  renderEditor();
});
$("expand-height").addEventListener("input", (e) => {
  editor.expandHeight = Number(e.target.value);
  renderEditor();
});
$("btn-expand-cancel").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.expandBase = null;
  syncEditorUI();
  renderEditor();
});
$("btn-expand-apply").addEventListener("click", () => {
  const params = { type: "expand", side: editor.expandSide, height: editor.expandHeight, color: editor.expandColor };
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "expand") Object.assign(op, params);
    editor.editingLayerIndex = null;
  } else if (editor.expandHeight > 0) {
    addLayer(params);
  }
  editor.mode = null;
  editor.expandBase = null;
  syncEditorUI();
  renderEditor();
});
