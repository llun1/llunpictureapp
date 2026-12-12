"use strict";

/* ============================================================
   ллуньСЕРДЕЧКО картинки — Telegram Mini App
   ============================================================ */


// ---------- DOM-ссылки, общие для модулей ----------

// Фиксируем высоту приложения, чтобы клавиатура не сжимала фото
function lockAppHeight() {
  document.documentElement.style.setProperty("--app-h", window.innerHeight + "px");
}
lockAppHeight();
window.addEventListener("orientationchange", () => setTimeout(lockAppHeight, 300));
window.addEventListener("resize", () => {
  const el = document.activeElement;
  if (el && /INPUT|TEXTAREA/.test(el.tagName)) return;
  lockAppHeight();
});

let longPressTimer = null;

// ---------- Слои (последовательные операции) ----------
function addLayer(op) {
  if (editor.layers.length >= 8) return false;
  let at = editor.layers.length;
  if (editor.activeLayer === -2) at = 0;
  else if (editor.activeLayer >= 0 && editor.activeLayer < editor.layers.length) {
    at = editor.activeLayer + 1;
  }
  editor.layers.splice(at, 0, op);
  editor.activeLayer = at;
  editor.sliderBase = null;
  editor.dragPrefix = null;
  const ids = new Set();
  editor.layers.forEach((l) => {
    if (l.type === "text" && l.textIds) l.textIds.forEach((id) => ids.add(id));
  });
  editor.texts = editor.texts.filter((t) => ids.has(t.id));
  syncLayerLimitUI();
  updateAnimeRoll();
  updateDims();
  return true;
}

function hasPendingAdjust() {
  const a = editor.adjust;
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0 || a.warmth !== 0 || a.grain !== 0;
}

function hasPendingEffects() {
  const f = editor.effects;
  return f.aberration !== 0 || f.jpeg !== 0 || !!f.negative || f.compress > 0;
}


// ---------- Навигация ----------
document.querySelectorAll("[data-nav]").forEach((btn) => {
  btn.addEventListener("click", () => showScreen(btn.dataset.nav));
});

// ---------- Каваий-украшение верхней полосы ----------
function makeDecorLine() {
  const n = 16 + Math.floor(Math.random() * 8);
  const parts = [];
  for (let i = 0; i < n; i++) {
    if (Math.random() < 0.08) {
      parts.push(BRANDS[Math.floor(Math.random() * BRANDS.length)]);
    } else {
      parts.push(DECOR[Math.floor(Math.random() * DECOR.length)]);
    }
  }
  if (!parts.some((x) => BRANDS.indexOf(x) !== -1)) {
    parts[Math.floor(Math.random() * parts.length)] = BRANDS[Math.floor(Math.random() * BRANDS.length)];
  }
  return parts.join(" ");
}

const marquees = [];
function startMarquee(el) {
  if (!el) return;
  marquees.push({ el: el, x: 0, last: performance.now() });
}
function marqueeTick(now) {
  for (let i = 0; i < marquees.length; i++) {
    const m = marquees[i];
    const dt = Math.min(50, now - m.last);
    m.last = now;
    const copy = m.el.scrollWidth / 4;
    if (copy > 1) {
      m.x += (copy / 9000) * dt;
      if (m.x >= copy) m.x -= copy;
      m.el.style.transform = "translateX(" + (-m.x) + "px)";
    }
  }
  requestAnimationFrame(marqueeTick);
}

function randomizeTopbar() {
  const title = $("topbar-decor");
  const track = $("decor-track");
  if (!title || !track) return;
  const lineTop = makeDecorLine();
  track.textContent = [lineTop, lineTop, lineTop, lineTop].join("   ") + "   ";
  title.classList.add("animating");
  const bottom = $("decor-track-bottom");
  if (bottom) {
    const lineBottom = makeDecorLine();
    bottom.textContent = [lineBottom, lineBottom, lineBottom, lineBottom].join("   ") + "   ";
  }
}

// ---------- Текст ----------
// ---------- Инициализация ----------
async function init() {
  if (document.fonts && document.fonts.load) {
    Promise.race([
      Promise.all(Object.values(FONTS).filter((f) => f.load).map((f) => document.fonts.load(f.load).catch(() => null))),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]).then(() => Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 500))]))
      .then(() => { if (editor.image) renderEditor(); })
      .catch(() => {});
  }

  $("editor-size").max = String(SIZE_STEPS.length - 1);
  buildTicks($("size-ticks"), SIZE_STEPS.length);
  buildTicks($("stroke-ticks"), STROKE_STEPS.length);
  setSaveLabel();
  syncEditorUI();
  randomizeTopbar();
  startMarquee($("decor-track"));
  startMarquee($("decor-track-bottom"));
  requestAnimationFrame(marqueeTick);
  setTimeout(() => setMenuPage(editor.menuPage || 0, false), 60);
  setTimeout(positionOrbit, 50);
  window.addEventListener("resize", () => setTimeout(positionOrbit, 0));
  if (isAndroidPlatform()) setTimeout(showAndroidNotice, 250);
}

init();
