"use strict";

/* Тост, сердечки, зум. */

// ---------- Сохранение ----------
let toastTimer = null;
function toast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

function makeHeartImage() {
  const img = document.createElement("img");
  img.src = "img/heart.png?v=1.54";
  img.className = "heart-pic";
  img.alt = "";
  return img;
}

function celebrateHearts() {
  const wrap = document.createElement("div");
  wrap.className = "celebrate-hearts";
  document.body.appendChild(wrap);
  for (let i = 0; i < 26; i++) {
    const h = document.createElement("span");
    h.className = "celebrate-heart";
    h.appendChild(makeHeartImage());
    h.style.left = (Math.random() * 100) + "%";
    h.style.fontSize = (14 + Math.random() * 22) + "px";
    h.style.animationDelay = (Math.random() * 0.5) + "s";
    h.style.animationDuration = (1.1 + Math.random() * 0.8) + "s";
    wrap.appendChild(h);
  }
  setTimeout(() => wrap.remove(), 2800);
}

let hapticTimers = [];
function hapticSeries(kind) {
  try {
    if (!tg || !tg.HapticFeedback) return;
    hapticTimers.forEach((t) => clearTimeout(t));
    hapticTimers = [];
    const duration = 380;
    const count = 16;
    for (let i = 0; i < count; i++) {
      const p = i / (count - 1);
      const delay = Math.round(duration * p);
      const type = i % 4 === 0 ? "light" : "soft";
      const timer = setTimeout(() => {
        try {
          tg.HapticFeedback.impactOccurred(type);
        } catch (e) {
          try { tg.HapticFeedback.impactOccurred("light"); } catch (err) { /* ignore */ }
        }
      }, delay);
      hapticTimers.push(timer);
    }
  } catch (e) { /* ignore */ }
}

function openHearts() {
  const wrap = document.createElement("div");
  wrap.className = "open-hearts";
  document.body.appendChild(wrap);
  const rect = editorCanvas.getBoundingClientRect();
  const cx = rect.width ? rect.left + rect.width / 2 : window.innerWidth / 2;
  const cy = rect.height ? rect.top + rect.height / 2 : window.innerHeight / 2;
  for (let i = 0; i < 22; i++) {
    const h = document.createElement("span");
    h.className = "open-heart";
    h.appendChild(makeHeartImage());
    h.style.left = cx + "px";
    h.style.top = cy + "px";
    h.style.fontSize = (14 + Math.random() * 20) + "px";
    const ang = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 180;
    h.style.setProperty("--dx", Math.cos(ang) * dist + "px");
    h.style.setProperty("--dy", Math.sin(ang) * dist + "px");
    h.style.setProperty("--rot", (Math.random() * 60 - 30) + "deg");
    h.style.setProperty("--delay", (Math.random() * 0.08) + "s");
    wrap.appendChild(h);
  }
  setTimeout(() => wrap.remove(), 1600);
}

$("btn-editor-save").addEventListener("click", async () => {
  if (!editor.image || editor.mode === "crop") return;
  if (isAndroidPlatform()) {
    showAndroidNotice();
    return;
  }
  hapticTap();
  editor.texts.forEach(trimTextEnd);
  renderEditor();
  try {
    await saveAction(editorCanvas.toDataURL("image/png"), "picture.png");
    celebrateHearts();
    hapticSeries("save");
  } catch (e) {
    toast("не удалось сохранить, попробуй ещё");
  }
});

function applyZoomTransform() {
  if (editor.mode !== "zoom") { editorCanvas.style.transform = ""; return; }
  clampZoomPan();
  editorCanvas.style.transformOrigin = "center center";
  editorCanvas.style.transform = "translate(" + editor.zoomX + "px," + editor.zoomY + "px) scale(" + editor.zoomScale + ")";
}

function resetZoomView() {
  editor.zoomScale = 1;
  editor.zoomX = 0;
  editor.zoomY = 0;
  editorCanvas.style.transform = "";
}

$("btn-zoom").addEventListener("click", () => {
  if (!editor.image) return;
  editor.mode = "zoom";
  resetZoomView();
  syncEditorUI();
  renderEditor();
});

$("btn-zoom-close").addEventListener("click", () => {
  editor.mode = null;
  resetZoomView();
  syncEditorUI();
  renderEditor();
});

const zoomPointers = new Map();
let zoomStartDist = 0;
let zoomStartScale = 1;
let zoomStartCenter = null;
let zoomStartPan = { x: 0, y: 0 };
let zoomStartPoint = null;

function clampZoomPan() {
  const w = editorCanvas.clientWidth || editorCanvas.width;
  const h = editorCanvas.clientHeight || editorCanvas.height;
  const maxX = Math.max(0, (w * editor.zoomScale - w) / 2);
  const maxY = Math.max(0, (h * editor.zoomScale - h) / 2);
  editor.zoomX = Math.max(-maxX, Math.min(maxX, editor.zoomX));
  editor.zoomY = Math.max(-maxY, Math.min(maxY, editor.zoomY));
}

editorCanvas.addEventListener("pointerdown", (e) => {
  if (editor.mode !== "zoom") return;
  editor.zoomHoldMoved = false;
  zoomPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { editorCanvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (zoomPointers.size === 1) {
    zoomStartPoint = { x: e.clientX, y: e.clientY };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
  } else if (zoomPointers.size === 2) {
    const pts = Array.from(zoomPointers.values());
    zoomStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    zoomStartScale = editor.zoomScale;
    zoomStartCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
  }
});

editorCanvas.addEventListener("pointermove", (e) => {
  if (editor.mode !== "zoom" || !zoomPointers.has(e.pointerId)) return;
  if (zoomStartPoint && Math.hypot(e.clientX - zoomStartPoint.x, e.clientY - zoomStartPoint.y) > 8) {
    editor.zoomHoldMoved = true;
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  }
  zoomPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (zoomPointers.size >= 2 && zoomStartCenter) {
    const pts = Array.from(zoomPointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
    const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
    editor.zoomScale = Math.max(1, Math.min(5, zoomStartScale * (dist / zoomStartDist)));
    editor.zoomX = zoomStartPan.x + (center.x - zoomStartCenter.x);
    editor.zoomY = zoomStartPan.y + (center.y - zoomStartCenter.y);
    clampZoomPan();
    applyZoomTransform();
  } else if (zoomStartPoint) {
    editor.zoomX = zoomStartPan.x + (e.clientX - zoomStartPoint.x);
    editor.zoomY = zoomStartPan.y + (e.clientY - zoomStartPoint.y);
    clampZoomPan();
    applyZoomTransform();
  }
});

function zoomPointerEnd(e) {
  if (editor.mode !== "zoom") return;
  zoomPointers.delete(e.pointerId);
  if (zoomPointers.size === 1) {
    const p = Array.from(zoomPointers.values())[0];
    zoomStartPoint = { x: p.x, y: p.y };
    zoomStartPan = { x: editor.zoomX, y: editor.zoomY };
    zoomStartCenter = null;
  } else if (zoomPointers.size === 0) {
    zoomStartPoint = null;
    zoomStartCenter = null;
  }
}
editorCanvas.addEventListener("pointerup", zoomPointerEnd);
editorCanvas.addEventListener("pointercancel", zoomPointerEnd);

editorCanvas.addEventListener("wheel", (e) => {
  if (editor.mode !== "zoom") return;
  e.preventDefault();
  editor.zoomScale = Math.max(1, Math.min(5, editor.zoomScale * (e.deltaY < 0 ? 1.08 : 0.92)));
  clampZoomPan();
  applyZoomTransform();
}, { passive: false });
