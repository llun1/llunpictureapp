"use strict";

/* Клавиатура и лист вставки. */

// ---------- Клавиатура ----------
const textInputEl = $("editor-text-input");
const kbdClose = $("kbd-close");
const kbdPaste = $("kbd-paste");

function positionKbdClose() {
  const vv = window.visualViewport;
  if (!vv) {
    kbdClose.style.top = "";
    kbdClose.style.bottom = "10px";
    return;
  }
  const h = 38;
  const top = vv.offsetTop + vv.height - h - 10;
  const maxTop = (window.innerHeight || vv.height) - h - 10;
  const safeTop = Math.max(10, Math.min(Math.round(top), maxTop)) + "px";
  const shade = $("kbd-shade");
  if (shade) {
    shade.style.top = safeTop;
    shade.style.bottom = "auto";
    shade.style.height = "58px";
  }
  kbdClose.style.top = safeTop;
  kbdClose.style.bottom = "auto";
  if (kbdPaste) {
    kbdPaste.style.top = safeTop;
    kbdPaste.style.bottom = "auto";
  }
}

textInputEl.addEventListener("focus", () => {
  if (textInputEl.value === DEFAULT_TEXT) editor.placeholderPending = true;
  document.body.classList.add("kb-open");
  kbdClose.classList.remove("hidden");
  if (kbdPaste) kbdPaste.classList.remove("hidden");
  positionKbdClose();
  setTimeout(positionKbdClose, 250);
  setTimeout(positionKbdClose, 500);
});
textInputEl.addEventListener("blur", () => {
  editor.placeholderPending = false;
  document.body.classList.remove("kb-open");
  kbdClose.classList.add("hidden");
  if (kbdPaste) kbdPaste.classList.add("hidden");
  renderEditor();
});
kbdClose.addEventListener("click", (e) => {
  e.preventDefault();
  e.stopPropagation();
  textInputEl.blur();
});
function closePasteSheet() {
  const sheet = $("paste-sheet");
  if (sheet) sheet.classList.add("hidden");
}

function applyPasteSheet() {
  const area = $("paste-area");
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  if (area && t) {
    t.text = area.value;
    textInputEl.value = area.value;
    renderEditor();
  }
  closePasteSheet();
  textInputEl.focus({ preventScroll: true });
}

function openPasteSheet() {
  const sheet = $("paste-sheet");
  const area = $("paste-area");
  if (!sheet || !area) return;
  const t = editor.texts.find((x) => x.id === editor.selectedId);
  sheet.classList.remove("hidden");
  area.value = t ? t.text : "";
  area.focus();
  const len = area.value.length;
  try { area.setSelectionRange(len, len); } catch (e) { /* ignore */ }
}

if (kbdPaste) {
  kbdPaste.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    e.stopPropagation();
    openPasteSheet();
  });
}

const pasteApply = $("paste-apply");
if (pasteApply) pasteApply.addEventListener("click", applyPasteSheet);
const pasteCancel = $("paste-cancel");
if (pasteCancel) pasteCancel.addEventListener("click", () => {
  closePasteSheet();
  textInputEl.focus({ preventScroll: true });
});
if (window.visualViewport) {
  const reposition = () => {
    if (document.activeElement === textInputEl) positionKbdClose();
  };
  window.visualViewport.addEventListener("resize", reposition);
  window.visualViewport.addEventListener("scroll", reposition);
}
