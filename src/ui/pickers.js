"use strict";

/* Аниме, природа и котики. */

// ---------- Аниме-тяночки ----------
async function fetchAnimeOnce(catId) {
  const cat = ANIME_CATS.find((c) => c.id === catId) || ANIME_CATS[0];
  if (cat.src === "best") {
    let tag = cat.tag;
    if (tag === "mix") tag = ["neko", "waifu", "kitsune"][Math.floor(Math.random() * 3)];
    const data = await fetch("https://nekos.best/api/v2/" + tag, { cache: "no-store" }).then((r) => r.json());
    const url = data.results && data.results[0] && data.results[0].url;
    if (!url) throw new Error("no url");
    const proxy = "https://wsrv.nl/?url=" + encodeURIComponent(url) + "&w=900&output=webp&q=82";
    try {
      const imgRes = await fetch(proxy, { cache: "force-cache" });
      if (imgRes.ok) return await imgRes.blob();
    } catch (e) { /* direct fallback */ }
    const direct = await fetch(url, { cache: "force-cache" });
    if (!direct.ok) throw new Error("image");
    return await direct.blob();
  }
  const list = NSFW_URLS[cat.tag] || NSFW_URLS.explicit;
  const url = list[Math.floor(Math.random() * list.length)];
  const proxy = "https://wsrv.nl/?url=" + encodeURIComponent(url) + "&w=900&output=webp&q=82";
  try {
    const imgRes = await fetch(proxy, { cache: "force-cache" });
    if (imgRes.ok) return await imgRes.blob();
  } catch (e) { /* direct fallback */ }
  const direct = await fetch(url, { cache: "force-cache" });
  if (!direct.ok) throw new Error("image");
  return await direct.blob();
}

async function fetchAnimeBlob(catId) {
  let last;
  for (let i = 0; i < 4; i++) {
    try { return await fetchAnimeOnce(catId); } catch (e) { last = e; }
  }
  throw last;
}

function preloadNextAnime() {
  if (!editor.animeMode) return;
  const cat = editor.animeCategory;
  const token = ++editor.animeToken;
  editor.animePreloading = true;
  fetchAnimeBlob(cat).then((blob) => {
    if (token === editor.animeToken && editor.animeMode) editor.animeNext = blob;
  }).catch(() => {}).finally(() => {
    if (token === editor.animeToken) editor.animePreloading = false;
  });
}

async function rollAnime() {
  if (!editor.animeMode) return;
  const roll = $("btn-anime-roll");
  const cat = editor.animeCategory;
  if (editor.animeNext) {
    const blob = editor.animeNext;
    editor.animeNext = null;
    loadImageIntoEditor(blob, cat);
    return;
  }
  const lbl = $("roll-label");
  if (lbl) lbl.textContent = "загружаю…";
  try {
    const blob = await fetchAnimeBlob(cat);
    loadImageIntoEditor(blob, cat);
  } catch (e) {
    if (lbl) lbl.textContent = "Ролл";
  }
}

function resetToWelcome() {
  editor.image = null;
  editor.layers = [];
  editor.texts = [];
  editor.selectedId = null;
  editor.mode = null;
  editor.crop = null;
  editor.pendingFormat = [];
  editor.textSession = null;
  editor.compareOriginal = false;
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
  editor.adjust = { brightness: 0, contrast: 0, saturation: 0, warmth: 0, grain: 0 };
  editor.effects = { aberration: 0, jpeg: 0, negative: false, compress: 0 };
  editor.format = "original";
  editor.fit = "crop";
  syncAdjustUI();
  syncFormatUI();
  syncEffectsUI();
  const orbitWrap = $("orbit-wrap");
  if (orbitWrap) orbitWrap.classList.remove("fade");
  syncEditorUI();
}

let confirmResolve = null;
function askConfirm(message) {
  return new Promise((resolve) => {
    $("confirm-text").textContent = message;
    $("confirm-dialog").classList.remove("hidden");
    confirmResolve = resolve;
  });
}
function closeConfirm(value) {
  $("confirm-dialog").classList.add("hidden");
  if (confirmResolve) {
    const r = confirmResolve;
    confirmResolve = null;
    r(value);
  }
}
$("confirm-yes").addEventListener("click", () => closeConfirm(true));
$("confirm-no").addEventListener("click", () => closeConfirm(false));

function closeAnimeDialog() {
  editor.pickerToken++;
  $("anime-dialog").classList.add("hidden");
}

function openAnimeDialog() {
  editor.pickerToken++;
  const grid = $("anime-grid");
  grid.innerHTML = "";
  ANIME_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn" + (cat.nsfw ? " anime-nsfw" : "");
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseAnime(cat, b));
    grid.appendChild(b);
  });
  $("anime-status").textContent = "";
  $("anime-dialog").classList.remove("hidden");
}

async function chooseAnime(cat, btn) {
  const token = ++editor.pickerToken;
  const status = $("anime-status");
  const grid = $("anime-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю тяночку…";
  try {
    const blob = await fetchAnimeBlob(cat.id);
    if (token !== editor.pickerToken) return;
    loadImageIntoEditor(blob, cat.id);
    closeAnimeDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-anime").addEventListener("click", openAnimeDialog);
$("anime-close").addEventListener("click", closeAnimeDialog);
$("anime-dialog").addEventListener("click", (e) => {
  if (e.target.id === "anime-dialog") closeAnimeDialog();
});
$("btn-anime-roll").addEventListener("click", async () => {
  if (editor.imageLoading) return;
  if (editor.layers.length > 0) {
    if (!(await askConfirm("Сбросить все слои и загрузить новую картинку?"))) return;
  }
  if (editor.animeMode) rollAnime();
  else if (editor.natureMode) rollNature();
  else if (editor.catMode) rollCat();
});

$("btn-back").addEventListener("click", async () => {
  if (editor.mode === "zoom") {
    editor.mode = null;
    resetZoomView();
    syncEditorUI();
    renderEditor();
    return;
  }
  if (editor.layers.length > 0) {
    if (!(await askConfirm("точно вернуться?"))) return;
  }
  resetToWelcome();
});

// ---------- Природа ----------
async function fetchNatureOnce(catId) {
  const cat = NATURE_CATS.find((c) => c.id === catId) || NATURE_CATS[0];
  const title = encodeURIComponent("Category:" + cat.cat);
  const api = "https://commons.wikimedia.org/w/api.php?action=query&generator=categorymembers&gcmtitle=" + title +
    "&gcmtype=file&gcmlimit=500&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1600&format=json&origin=*";
  const data = await fetch(api, { cache: "no-store" }).then((r) => r.json());
  const pages = Object.values((data.query && data.query.pages) || {});
  const files = [];
  pages.forEach((p) => {
    const ii = p.imageinfo && p.imageinfo[0];
    if (ii && /image\/(jpeg|png)/.test(ii.mime) && ii.width >= 800 && ii.height >= 600) files.push(ii);
  });
  if (!files.length) throw new Error("empty");
  const pick = files[Math.floor(Math.random() * files.length)];
  const src = pick.thumburl || pick.url;
  const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(src.replace(/^https?:\/\//, "")) + "&w=1600";
  const imgRes = await fetch(proxy, { cache: "force-cache" });
  if (!imgRes.ok) throw new Error("proxy");
  return await imgRes.blob();
}

async function fetchNatureBlob(catId) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fetchNatureOnce(catId); } catch (e) { last = e; }
  }
  throw last;
}

function preloadNextNature() {
  if (!editor.natureMode) return;
  const cat = editor.natureCategory;
  const token = ++editor.natureToken;
  fetchNatureBlob(cat).then((blob) => {
    if (token === editor.natureToken && editor.natureMode) editor.natureNext = blob;
  }).catch(() => {});
}

async function rollNature() {
  if (!editor.natureMode) return;
  const label = $("roll-label");
  const cat = editor.natureCategory;
  if (editor.natureNext) {
    const blob = editor.natureNext;
    editor.natureNext = null;
    loadImageIntoEditor(blob, null, cat);
    return;
  }
  if (label) label.textContent = "загружаю…";
  try {
    const blob = await fetchNatureBlob(cat);
    loadImageIntoEditor(blob, null, cat);
  } catch (e) {
    if (label) label.textContent = "Ролл";
  }
}

function closeNatureDialog() {
  editor.pickerToken++;
  $("nature-dialog").classList.add("hidden");
}

function openNatureDialog() {
  editor.pickerToken++;
  const grid = $("nature-grid");
  grid.innerHTML = "";
  NATURE_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseNature(cat, b));
    grid.appendChild(b);
  });
  $("nature-status").textContent = "";
  $("nature-dialog").classList.remove("hidden");
}

async function chooseNature(cat, btn) {
  const token = ++editor.pickerToken;
  const status = $("nature-status");
  const grid = $("nature-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю природу…";
  try {
    const blob = await fetchNatureBlob(cat.id);
    if (token !== editor.pickerToken) return;
    loadImageIntoEditor(blob, null, cat.id);
    closeNatureDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-nature").addEventListener("click", openNatureDialog);
$("nature-close").addEventListener("click", closeNatureDialog);
$("nature-dialog").addEventListener("click", (e) => {
  if (e.target.id === "nature-dialog") closeNatureDialog();
});

// ---------- Котики ----------
async function fetchCatOnce(catId) {
  const cat = CAT_CATS.find((c) => c.id === catId) || CAT_CATS[0];
  const params = "limit=100&size=full&mime_types=jpg,png" + (cat.breed ? "&breed_ids=" + cat.breed : "");
  const arr = await fetch("https://api.thecatapi.com/v1/images/search?" + params, { cache: "no-store" }).then((r) => r.json());
  if (!arr || !arr.length) throw new Error("empty");
  const good = arr.filter((x) => x.width >= 800 && x.height >= 800);
  const pool = good.length ? good : arr;
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const proxy = "https://images.weserv.nl/?url=" + encodeURIComponent(pick.url.replace(/^https?:\/\//, ""));
  const imgRes = await fetch(proxy, { cache: "force-cache" });
  if (!imgRes.ok) throw new Error("proxy");
  return await imgRes.blob();
}

async function fetchCatBlob(catId) {
  let last;
  for (let i = 0; i < 3; i++) {
    try { return await fetchCatOnce(catId); } catch (e) { last = e; }
  }
  throw last;
}

function preloadNextCat() {
  if (!editor.catMode) return;
  const cat = editor.catCategory;
  const token = ++editor.catToken;
  fetchCatBlob(cat).then((blob) => {
    if (token === editor.catToken && editor.catMode) editor.catNext = blob;
  }).catch(() => {});
}

async function rollCat() {
  if (!editor.catMode) return;
  const label = $("roll-label");
  const cat = editor.catCategory;
  if (editor.catNext) {
    const blob = editor.catNext;
    editor.catNext = null;
    loadImageIntoEditor(blob, null, null, cat);
    return;
  }
  if (label) label.textContent = "загружаю…";
  try {
    const blob = await fetchCatBlob(cat);
    loadImageIntoEditor(blob, null, null, cat);
  } catch (e) {
    if (label) label.textContent = "Ролл";
  }
}

function closeCatsDialog() {
  editor.pickerToken++;
  $("cats-dialog").classList.add("hidden");
}

function openCatsDialog() {
  editor.pickerToken++;
  const grid = $("cats-grid");
  grid.innerHTML = "";
  CAT_CATS.forEach((cat) => {
    const b = document.createElement("button");
    b.className = "btn";
    b.textContent = cat.label;
    b.addEventListener("click", () => chooseCat(cat, b));
    grid.appendChild(b);
  });
  $("cats-status").textContent = "";
  $("cats-dialog").classList.remove("hidden");
}

async function chooseCat(cat, btn) {
  const token = ++editor.pickerToken;
  const status = $("cats-status");
  const grid = $("cats-grid");
  const buttons = grid.querySelectorAll("button");
  buttons.forEach((b) => { b.disabled = true; });
  status.textContent = "загружаю котика…";
  try {
    const blob = await fetchCatBlob(cat.id);
    if (token !== editor.pickerToken) return;
    loadImageIntoEditor(blob, null, null, cat.id);
    closeCatsDialog();
  } catch (e) {
    status.textContent = "не получилось, попробуй ещё";
  } finally {
    buttons.forEach((b) => { b.disabled = false; });
  }
}

$("btn-cats").addEventListener("click", openCatsDialog);
$("cats-close").addEventListener("click", closeCatsDialog);
$("cats-dialog").addEventListener("click", (e) => {
  if (e.target.id === "cats-dialog") closeCatsDialog();
});

$("btn-menu-page").addEventListener("click", () => {
  hapticTap();
  setMenuPage(editor.menuPage ? 0 : 1, true);
});
