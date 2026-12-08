(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const tg = window.Telegram && window.Telegram.WebApp;
  try { if (tg) { tg.ready(); tg.expand(); } } catch (e) { /* ignore */ }

  const KEY = "diag.clipboard.v2";
  let smallBlob = null;
  let largeBlob = null;
  let lastCopied = "";
  let results = [];
  try { results = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { results = []; }
  if (!Array.isArray(results)) results = [];

  const env = {
    ua: navigator.userAgent,
    secureContext: !!window.isSecureContext,
    dpr: window.devicePixelRatio || 1,
    screen: window.screen ? window.screen.width + "x" + window.screen.height : "",
    viewport: window.innerWidth + "x" + window.innerHeight,
    tgVersion: tg ? tg.version : null,
    tgPlatform: tg ? tg.platform : null,
    tgIsFullscreen: tg ? !!tg.isFullscreen : null,
    tgViewportStableHeight: tg ? tg.viewportStableHeight : null,
    apis: {
      ClipboardItem: typeof window.ClipboardItem !== "undefined",
      clipboardWrite: !!(navigator.clipboard && navigator.clipboard.write),
      clipboardWriteText: !!(navigator.clipboard && navigator.clipboard.writeText),
      share: typeof navigator.share === "function",
      canShare: typeof navigator.canShare === "function",
      canvasToBlob: !!(document.createElement("canvas").toBlob),
    },
    permissions: {},
    assets: { small: null, large: null },
  };

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(results)); } catch (e) { /* ignore */ }
    const ta = $("json");
    if (ta) ta.value = JSON.stringify({ env: env, results: results }, null, 2);
  }

  function renderEnv() {
    const el = $("env");
    if (el) el.textContent = JSON.stringify(env, null, 2);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function outcomeClass(o) {
    if (o === "success") return "ok";
    if (o === "unsupported" || o === "blocked" || o === "cancelled") return "warn";
    return "bad";
  }

  function byId(id) {
    return results.find((r) => r.id === id);
  }

  function store(id, name, outcome, detail, error, ms, extra) {
    const rec = {
      id: id,
      name: name,
      outcome: outcome,
      detail: detail || "",
      error: error || null,
      ms: ms,
      secureContext: !!window.isSecureContext,
      ua: navigator.userAgent,
      tgVersion: tg ? tg.version : null,
      at: new Date().toISOString(),
      bytes: extra && extra.bytes != null ? extra.bytes : null,
      lastCopied: extra && extra.lastCopied ? extra.lastCopied : null,
    };
    results = results.filter((r) => r.id !== id);
    results.push(rec);
    save();
    renderTests();
    renderConclusion();
  }

  function renderTests() {
    const wrap = $("tests");
    if (!wrap) return;
    wrap.innerHTML = "";
    const rows = [
      { id: "copy-small", name: "Маленький PNG", sub: "320×240, Blob", blob: smallBlob },
      { id: "copy-large", name: "Большой PNG", sub: "1280×960, Blob", blob: largeBlob },
      { id: "copy-file", name: "File image.png", sub: "маленький PNG как File", blob: smallBlob, asFile: true },
      { id: "paste", name: "Вставка из буфера", sub: "кнопка «Вставить сюда» + Gboard", blob: null },
    ];
    rows.forEach((row) => {
      const r = byId(row.id);
      const div = document.createElement("div");
      div.className = "test";
      div.innerHTML =
        '<div><div class="name">' + escapeHtml(row.name) + '</div>' +
        '<div class="meta">' + escapeHtml(row.sub) + (r ? " · " + escapeHtml(r.outcome) + (r.ms != null ? " · " + r.ms + " ms" : "") : "") + "</div></div>" +
        (row.blob || row.id === "paste"
          ? (row.id === "paste"
            ? '<span class="muted">«Вставить сюда» ниже</span>'
            : '<button data-copy="' + row.id + '"' + (!row.blob ? " disabled" : "") + '>Скопировать</button>')
          : '<span class="warn">готовится…</span>');
      wrap.appendChild(div);
    });
    wrap.querySelectorAll("button[data-copy]").forEach((b) => {
      b.addEventListener("click", () => {
        if (b.dataset.copy === "copy-small" && smallBlob) copyBlob("copy-small", "small", smallBlob, false);
        if (b.dataset.copy === "copy-large" && largeBlob) copyBlob("copy-large", "large", largeBlob, false);
        if (b.dataset.copy === "copy-file" && smallBlob) copyBlob("copy-file", "file", smallBlob, true);
      });
    });
  }

  async function copyBlob(id, label, blob, asFile) {
    const title = label === "small" ? "Маленький PNG" : label === "large" ? "Большой PNG" : "File image.png";
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) {
      store(id, title, "unsupported", "ClipboardItem/write отсутствует", null, 0, { bytes: blob.size });
      return;
    }
    const t0 = performance.now();
    let value = blob;
    if (asFile) {
      try { value = new File([blob], "image.png", { type: "image/png" }); } catch (e) { value = blob; }
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": value })]);
      lastCopied = label;
      store(id, title, "success", (asFile ? "File image.png" : "Blob") + " записан в буфер", null, Math.round((performance.now() - t0) * 10) / 10, { bytes: blob.size });
      $("hint").textContent = "Скопировано (" + label + "). Теперь вставь в поле ниже.";
    } catch (e) {
      store(id, title, "fail", "", { name: e && e.name ? e.name : "Error", message: e && e.message ? e.message : String(e) }, Math.round((performance.now() - t0) * 10) / 10, { bytes: blob.size });
    }
  }

  function renderConclusion() {
    const el = $("conclusion");
    if (!el) return;
    const small = byId("copy-small");
    const large = byId("copy-large");
    const paste = byId("paste");
    if (paste && paste.outcome === "success") {
      el.innerHTML = '<span class="ok">Копирование и вставка работают.</span> ' +
        (large && large.outcome !== "success" ? "Большой PNG не прошёл — редактор должен уменьшать картинку перед копированием." : "");
      return;
    }
    if (small && small.outcome === "success" && paste && paste.outcome !== "success") {
      el.innerHTML = '<span class="warn">Запись в буфер проходит, но вставка картинки не подтверждена.</span> ' +
        "Проверьте, что вставляете именно в поле выше. Если там нет image/png — clipboard-путь непригоден.";
      return;
    }
    if (large && large.outcome === "fail") {
      el.innerHTML = '<span class="bad">Большой PNG не копируется.</span> Скорее всего, превышен лимит буфера Android; нужно уменьшать изображение.';
      return;
    }
    if (small && small.outcome === "fail") {
      el.innerHTML = '<span class="bad">Копирование PNG не работает:</span> ' + escapeHtml((small.error && small.error.name) || "error") + ". ";
      return;
    }
    el.textContent = "Скопируйте маленький PNG, затем вставьте его в поле выше.";
  }

  function makePng(w, h, noisy, label) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const x = c.getContext("2d");
    x.fillStyle = "#ff4fa3";
    x.fillRect(0, 0, w, h);
    if (noisy) {
      const img = x.createImageData(w, h);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.floor(Math.random() * 256);
        d[i] = v;
        d[i + 1] = (v * 3) & 255;
        d[i + 2] = (v * 7) & 255;
        d[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
    }
    x.fillStyle = "#000000";
    x.fillRect(8, 8, w - 16, h - 16);
    x.fillStyle = "#ffffff";
    x.font = "bold " + Math.round(w / 12) + "px monospace";
    x.textAlign = "center";
    x.fillText(label, w / 2, h / 2);
    return new Promise((resolve) => {
      if (!c.toBlob) { resolve(null); return; }
      c.toBlob((blob) => resolve(blob), "image/png");
    });
  }

  function prepareAssets() {
    $("hint").textContent = "Готовлю тестовые PNG…";
    makePng(320, 240, false, "SMALL").then((blob) => {
      smallBlob = blob;
      env.assets.small = blob ? blob.size : null;
      renderTests();
      renderEnv();
      save();
    });
    makePng(1280, 960, true, "LARGE").then((blob) => {
      largeBlob = blob;
      env.assets.large = blob ? blob.size : null;
      renderTests();
      renderEnv();
      save();
      $("hint").textContent = "Можно копировать. После копирования вставь в поле ниже.";
    });
  }

  function showPastedImage(blob, detail) {
    const preview = $("preview");
    preview.src = URL.createObjectURL(blob);
    preview.style.display = "block";
    $("paste-result").textContent = detail;
    store("paste", "Вставка из буфера", "success", detail, null, 0, { bytes: blob.size, lastCopied: lastCopied });
  }

  $("paste-focus").addEventListener("click", () => {
    const target = $("paste-target");
    target.focus();
    $("paste-result").textContent = "Поле активно. Выберите «Вставить» в Gboard/клавиатуре.";
    try { document.execCommand("paste"); } catch (e) { /* ignore */ }
  });

  $("paste-read").addEventListener("click", async () => {
    const target = $("paste-target");
    if (!navigator.clipboard || !navigator.clipboard.read) {
      $("paste-result").textContent = "Clipboard.read отсутствует — нажмите «Вставить сюда» и используйте Gboard.";
      target.focus();
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        if (item.types.indexOf("image/png") !== -1) {
          const blob = await item.getType("image/png");
          showPastedImage(blob, "clipboard.read: image/png " + blob.size + " байт");
          return;
        }
      }
      $("paste-result").textContent = "В буфере нет image/png: " + items.map((i) => i.types.join(",")).join(" | ");
      store("paste", "Вставка из буфера", "fail", $("paste-result").textContent, { name: "NoImage", message: "read вернул без image/png" }, 0, { lastCopied: lastCopied });
    } catch (e) {
      $("paste-result").textContent = "Чтение запрещено: " + (e.name || "Error") + ". Нажмите «Вставить сюда» и используйте Gboard.";
      target.focus();
    }
  });

  $("paste-target").addEventListener("click", () => $("paste-target").focus());

  $("paste-target").addEventListener("paste", (e) => {
    const dt = e.clipboardData;
    const types = dt ? Array.from(dt.types || []) : [];
    const files = dt ? Array.from(dt.files || []) : [];
    let image = files.find((f) => f && f.type && f.type.indexOf("image/") === 0) || null;
    const items = dt ? Array.from(dt.items || []) : [];
    if (!image) {
      for (const it of items) {
        if (it.kind === "file" && it.type && it.type.indexOf("image/") === 0) {
          image = it.getAsFile();
          break;
        }
      }
    }
    const detail = "types=[" + types.join(",") + "] files=[" + files.map((f) => (f.type || "?") + ":" + f.size).join(",") + "] items=[" + items.map((i) => i.kind + ":" + i.type).join(",") + "]";
    $("paste-result").textContent = detail;
    if (image) {
      showPastedImage(image, detail);
    } else {
      $("preview").style.display = "none";
      store("paste", "Вставка из буфера", "fail", detail, { name: "NoImage", message: "в буфере нет image/*" }, 0, { lastCopied: lastCopied });
    }
  });

  $("export").addEventListener("click", async () => {
    save();
    const ta = $("json");
    ta.focus();
    ta.select();
    try {
      await navigator.clipboard.writeText(ta.value);
      $("paste-result").textContent = "JSON скопирован в текстовый буфер";
    } catch (e) {
      $("paste-result").textContent = "JSON выделен — скопируй вручную";
    }
  });

  $("clear").addEventListener("click", () => {
    results = [];
    lastCopied = "";
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    $("paste-result").textContent = "типы: —";
    $("preview").style.display = "none";
    save();
    renderTests();
    renderConclusion();
  });

  renderEnv();
  renderTests();
  renderConclusion();
  save();
  prepareAssets();

  (async () => {
    if (!navigator.permissions || !navigator.permissions.query) return;
    for (const name of ["clipboard-read", "clipboard-write"]) {
      try {
        const p = await navigator.permissions.query({ name: name });
        env.permissions[name] = p.state;
      } catch (e) {
        env.permissions[name] = "error: " + (e.name || "Error");
      }
    }
    renderEnv();
    save();
  })();
})();
