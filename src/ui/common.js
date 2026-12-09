"use strict";

/* Общие UI-функции: экран, панели, синхронизация контролов. */

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove("active"));
  screens[name].classList.add("active");
}

function toggle(id, show) {
  const el = $(id);
  if (el) el.classList.toggle("hidden", !show);
}

function updateAnimeRoll() {
  const rollEl = $("btn-anime-roll");
  if (rollEl) { rollEl.disabled = !!editor.imageLoading; rollEl.classList.toggle("disabled", !!editor.imageLoading); }
  const roll = $("btn-anime-roll");
  const rep = $("btn-replace-photo");
  if (!roll || !rep) return;
  const active = !!(editor.animeMode || editor.natureMode || editor.catMode);
  roll.classList.toggle("hidden", !active);
  rep.classList.toggle("hidden", active);
  const label = $("roll-label");
  const bf = $("roll-butterfly");
  if (active) {
    if (label) label.textContent = "Ролл";
    if (bf) bf.classList.toggle("hidden", editor.layers.length > 0);
  } else if (bf) {
    bf.classList.add("hidden");
  }
}

function positionOrbit() {
  const wrap = $("orbit-wrap");
  const orbit = wrap && wrap.querySelector(".orbit");
  const choose = $("btn-choose-center");
  if (!wrap || !orbit || !choose) return;
  const wr = wrap.getBoundingClientRect();
  const cr = choose.getBoundingClientRect();
  if (!wr.width || !cr.width) return;
  const R = 140;
  orbit.style.left = (cr.left + cr.width / 2 - wr.left - R) + "px";
  orbit.style.top = (cr.top + cr.height / 2 - wr.top - R) + "px";
  orbit.style.right = "auto";
  orbit.style.bottom = "auto";
  orbit.style.width = (2 * R) + "px";
  orbit.style.height = (2 * R) + "px";
}

function syncEditorUI() {
  const has = !!editor.image;
  const m = editor.mode;
  toggle("editor-panel", has && m !== "text");
  toggle("editor-main", has && !m);
  toggle("editor-adjust", has && m === "adjust");
  toggle("editor-format", has && m === "format");
  toggle("format-stretch-panel", has && m === "format-stretch");
  toggle("format-crop-panel", has && m === "format-crop");
  toggle("editor-effects", has && m === "effects");
  toggle("editor-layers", has && m === "layers");
  toggle("editor-demotivator", has && m === "demotivator-preview");
  toggle("editor-watermark", has && m === "watermark");
  toggle("editor-blur", has && m === "blur");
  toggle("editor-zoom", has && m === "zoom");
  toggle("editor-expand", has && m === "expand");
  toggle("editor-crop", has && m === "crop");
  toggle("text-toolbar", has && m === "text");
  toggle("editor-row-save", has && !m);
  toggle("bottom-bar", !has);
  $("editor-empty").classList.toggle("hidden", has);
  editorCanvas.classList.toggle("hidden", !has);
  toggle("btn-back", has);
  toggle("btn-zoom", has && m !== "zoom");
  updateAnimeRoll();
  updateDims();
  if (!has) setTimeout(positionOrbit, 0);
}

function syncAdjustUI() {
  $("adj-brightness").value = Math.round(editor.adjust.brightness * 100);
  $("adj-contrast").value = Math.round(editor.adjust.contrast * 100);
  $("adj-saturation").value = Math.round(editor.adjust.saturation * 100);
  $("adj-warmth").value = Math.round(editor.adjust.warmth * 50);
  $("adj-grain").value = Math.round(editor.adjust.grain * 100);
}

function syncFormatUI() {
  document.querySelectorAll("#format-stretch-chips .chip, #format-crop-chips .chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.format === editor.format);
  });
}

function syncEffectsUI() {
  const fx = editor.effects;
  $("fx-aberration").value = Math.round(fx.aberration);
  $("fx-jpeg").value = Math.round(fx.jpeg);
  $("fx-compress").value = Math.round(fx.compress || 0);
  $("btn-fx-negative").classList.toggle("active", !!fx.negative);
}

function buildTicks(el, count) {
  if (!el) return;
  el.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const s = document.createElement("span");
    el.appendChild(s);
  }
}

function indexFor(valuePct, steps) {
  let best = 0;
  let bestDiff = Infinity;
  steps.forEach((s, i) => {
    const d = Math.abs(s - valuePct);
    if (d < bestDiff) { bestDiff = d; best = i; }
  });
  return best;
}

function syncSizeUI(fontSize) {
  $("editor-size").value = indexFor(fontSize * 100, SIZE_STEPS);
}

function syncStrokeUI(stroke) {
  $("editor-stroke").value = indexFor(stroke * 100, STROKE_STEPS);
}

function setSaveLabel() {
  const btn = $("btn-editor-save");
  if (btn) btn.textContent = isMobile ? "Сохранить" : "Копировать";
}
