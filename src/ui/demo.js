"use strict";

/* Демотиватор. */

function positionDemoDialog() {
  const dlg = $("demo-dialog");
  if (!dlg || dlg.classList.contains("hidden")) return;
  const card = dlg.querySelector(".demo-card");
  if (!card) return;
  const vv = window.visualViewport;
  const oy = vv ? vv.offsetTop : 0;
  const vh = vv ? vv.height : window.innerHeight;
  const fullscreen = document.body.classList.contains("tg-fullscreen");
  const top = oy + (fullscreen ? 110 : 70);
  card.style.position = "fixed";
  card.style.left = "50%";
  card.style.top = top + "px";
  card.style.bottom = "auto";
  card.style.transform = "translateX(-50%)";
  card.style.maxHeight = Math.max(120, vh - (fullscreen ? 122 : 82)) + "px";
  card.style.overflowY = "auto";
}

function openDemoDialog(title, caption, editIndex) {
  editor.demoTitle = title || "";
  editor.demoCaption = caption || "";
  editor.demoApplied = false;
  editor.editingLayerIndex = editIndex != null ? editIndex : null;
  $("demo-title").value = editor.demoTitle;
  $("demo-caption").value = editor.demoCaption;
  $("demo-dialog").classList.remove("hidden");
  editor.mode = "demotivator";
  requestAnimationFrame(positionDemoDialog);
  syncEditorUI();
}

function applyDemo() {
  if (editor.editingLayerIndex != null) {
    const op = editor.layers[editor.editingLayerIndex];
    if (op && op.type === "demotivator") {
      op.title = editor.demoTitle;
      op.caption = editor.demoCaption;
    }
  } else if (editor.demoTitle || editor.demoCaption) {
    const ok = addLayer({ type: "demotivator", title: editor.demoTitle, caption: editor.demoCaption });
    if (ok) editor.editingLayerIndex = editor.activeLayer;
  }
  editor.demoApplied = true;
}

$("btn-demotivator").addEventListener("click", () => {
  openDemoDialog("", "", null);
});

$("btn-demo-cancel").addEventListener("click", () => {
  $("demo-dialog").classList.add("hidden");
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});

$("demo-title").addEventListener("focus", positionDemoDialog);
$("demo-caption").addEventListener("focus", positionDemoDialog);
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", positionDemoDialog);
  window.visualViewport.addEventListener("scroll", positionDemoDialog);
}

$("btn-demo-confirm").addEventListener("click", () => {
  editor.demoTitle = $("demo-title").value.trim();
  editor.demoCaption = $("demo-caption").value.trim();
  $("demo-dialog").classList.add("hidden");
  editor.demoApplied = false;
  editor.mode = "demotivator-preview";
  syncEditorUI();
  renderEditor();
});

$("btn-demo-edit").addEventListener("click", () => {
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});

$("btn-demo-apply").addEventListener("click", () => {
  $("demo-title").value = editor.demoTitle;
  $("demo-caption").value = editor.demoCaption;
  $("demo-dialog").classList.remove("hidden");
  editor.mode = "demotivator";
  positionDemoDialog();
  syncEditorUI();
});

$("btn-demo-done").addEventListener("click", () => {
  if (!editor.demoApplied) applyDemo();
  editor.mode = null;
  editor.editingLayerIndex = null;
  editor.demoApplied = false;
  syncEditorUI();
  renderEditor();
});
