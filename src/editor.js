"use strict";

/* Загрузка фото и общие операции редактора. */

function trimTextEnd(t) {
  if (!t) return;
  const v = String(t.text || "").replace(/\s+$/, "");
  if (v !== t.text) {
    t.text = v;
    if (editor.selectedId === t.id) $("editor-text-input").value = v;
  }
}

function applyFormat() {
  renderEditor();
}

function loadImageIntoEditor(file, animeCat, natureCat, catCat) {
  editor.imageLoading = true;
  updateAnimeRoll();
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    let w = img.naturalWidth;
    let h = img.naturalHeight;
    const scale = Math.min(1, MAX_DIM / Math.max(w, h));
    editor.srcW = Math.max(1, Math.round(w * scale));
    editor.srcH = Math.max(1, Math.round(h * scale));
    editor.image = img;
    editor.imgVersion++;
    editor.format = "original";
    editor.fit = "crop";
    editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
    editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
    editor.texts = [];
    editor.layers = [];
    editor.activeLayer = -1;
    editor.textSession = null;
    editor.animeMode = false;
    editor.animeCategory = null;
    editor.animeNext = null;
    editor.animeToken++;
    editor.natureMode = false;
    editor.natureCategory = null;
    editor.natureNext = null;
    editor.natureToken++;
    editor.catMode = false;
    editor.catCategory = null;
    editor.catNext = null;
    editor.catToken++;
    if (animeCat) {
      editor.animeMode = true;
      editor.animeCategory = animeCat;
    } else if (natureCat) {
      editor.natureMode = true;
      editor.natureCategory = natureCat;
    } else if (catCat) {
      editor.catMode = true;
      editor.catCategory = catCat;
    }
    editor.sliderBase = null;
    editor.dragPrefix = null;
    editor.selectedId = null;
    editor.mode = null;
    editor.menuPage = 0;
    setMenuPage(0, false);
    editor.crop = null;
    syncAdjustUI();
    syncFormatUI();
    syncEffectsUI();
    applyFormat();
    syncEditorUI();
    syncLayerLimitUI();
    if (animeCat) preloadNextAnime();
    else if (natureCat) preloadNextNature();
    else if (catCat) preloadNextCat();
    editor.imageLoading = false;
    editor.zoomScale = 1;
    editor.zoomX = 0;
    editor.zoomY = 0;
    editorCanvas.style.transform = "";
    updateAnimeRoll();
    openHearts();
    hapticSeries("open");
  };
  img.onerror = () => { editor.imageLoading = false; URL.revokeObjectURL(url); updateAnimeRoll(); };
  img.src = url;
}
