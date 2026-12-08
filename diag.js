(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const tg = window.Telegram && window.Telegram.WebApp;
  try { if (tg) { tg.ready(); tg.expand(); } } catch (e) { /* ignore */ }

  const KEY = "diag.imageHandoff.v1";
  const TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Z0YQAAAAASUVORK5CYII=";
  const INTENT = "intent://send#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.TEXT=diagnostic;end";

  let pngBlob = null;
  let pngFile = null;
  let pngDataURL = null;
  let assetReady = false;
  let largeBlobPromise = null;

  const env = {
    ua: navigator.userAgent,
    platform: navigator.platform || "",
    secureContext: !!window.isSecureContext,
    crossOriginIsolated: !!window.crossOriginIsolated,
    dpr: window.devicePixelRatio || 1,
    screen: window.screen ? window.screen.width + "x" + window.screen.height : "",
    viewport: window.innerWidth + "x" + window.innerHeight,
    tgVersion: tg ? tg.version : null,
    tgPlatform: tg ? tg.platform : null,
    tgIsFullscreen: tg ? !!tg.isFullscreen : null,
    tgViewportHeight: tg ? tg.viewportHeight : null,
    tgViewportStableHeight: tg ? tg.viewportStableHeight : null,
    safeArea: tg ? tg.safeAreaInset : null,
    contentSafeArea: tg ? tg.contentSafeAreaInset : null,
    apis: {},
    permissions: {},
  };

  const apiNames = [
    "ClipboardItem", "navigator.clipboard", "navigator.clipboard.write",
    "navigator.clipboard.writeText", "navigator.share", "navigator.canShare",
    "document.execCommand", "window.open", "URL.createObjectURL",
    "tg.downloadFile", "tg.openLink", "tg.openTelegramLink",
    "tg.shareMessage", "tg.shareToStory", "tg.sendData",
    "tg.CloudStorage", "tg.DeviceStorage",
  ];

  function apiPresence(name) {
    if (name === "ClipboardItem") return typeof window.ClipboardItem !== "undefined";
    if (name === "navigator.clipboard") return !!navigator.clipboard;
    if (name === "navigator.clipboard.write") return !!(navigator.clipboard && navigator.clipboard.write);
    if (name === "navigator.clipboard.writeText") return !!(navigator.clipboard && navigator.clipboard.writeText);
    if (name === "navigator.share") return typeof navigator.share === "function";
    if (name === "navigator.canShare") return typeof navigator.canShare === "function";
    if (name === "document.execCommand") return typeof document.execCommand === "function";
    if (name === "window.open") return typeof window.open === "function";
    if (name === "URL.createObjectURL") return typeof URL.createObjectURL === "function";
    if (name.startsWith("tg.")) {
      const prop = name.slice(3);
      return !!(tg && tg[prop]);
    }
    return false;
  }

  apiNames.forEach((n) => { env.apis[n] = apiPresence(n); });

  function makeAsset() {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 240;
    const x = c.getContext("2d");
    x.fillStyle = "#ff4fa3";
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#000000";
    x.fillRect(8, 8, c.width - 16, c.height - 16);
    x.fillStyle = "#ffffff";
    x.font = "bold 28px monospace";
    x.fillText("DIAG", 90, 110);
    x.font = "14px monospace";
    x.fillText("image handoff test", 70, 145);
    return new Promise((resolve) => {
      if (!c.toBlob) { resolve(); return; }
      c.toBlob((blob) => {
        pngDataURL = c.toDataURL("image/png");
        if (!blob) { resolve(); return; }
        pngBlob = blob;
        try { pngFile = new File([blob], "image.png", { type: "image/png" }); } catch (e) { pngFile = null; }
        assetReady = true;
        resolve();
      }, "image/png");
    });
  }

  function getLargeBlob() {
    if (largeBlobPromise) return largeBlobPromise;
    largeBlobPromise = new Promise((resolve) => {
      const c = document.createElement("canvas");
      c.width = 1000;
      c.height = 1000;
      const x = c.getContext("2d");
      const img = x.createImageData(c.width, c.height);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.floor(Math.random() * 256);
        d[i] = v; d[i + 1] = (v * 3) & 255; d[i + 2] = (v * 7) & 255; d[i + 3] = 255;
      }
      x.putImageData(img, 0, 0);
      c.toBlob((blob) => resolve(blob), "image/png");
    });
    return largeBlobPromise;
  }

  const tests = [
    {
      id: "clip-text", name: "Clipboard writeText", api: "navigator.clipboard.writeText", gesture: true, safe: true,
      run: async () => {
        if (!navigator.clipboard || !navigator.clipboard.writeText) return unsupported();
        await navigator.clipboard.writeText("diagnostic clipboard text");
        return ok("текст записан");
      },
    },
    {
      id: "clip-png", name: "Clipboard PNG", api: "navigator.clipboard.write / ClipboardItem(image/png)", gesture: true, safe: true,
      run: async () => {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) return unsupported();
        if (!pngBlob) return fail("PNG Blob не готов");
        const item = new ClipboardItem({ "image/png": pngBlob });
        await navigator.clipboard.write([item]);
        return ok("image/png записан (без подтверждения вставкой)");
      },
    },
    {
      id: "clip-png-text", name: "Clipboard PNG + text", api: "ClipboardItem(image/png, text/plain)", gesture: true, safe: true,
      run: async () => {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) return unsupported();
        if (!pngBlob) return fail("PNG Blob не готов");
        const item = new ClipboardItem({
          "image/png": pngBlob,
          "text/plain": new Blob(["diagnostic"], { type: "text/plain" }),
        });
        await navigator.clipboard.write([item]);
        return ok("image/png + text/plain записаны");
      },
    },
    {
      id: "clip-png-large", name: "Clipboard large PNG", api: "navigator.clipboard.write / ClipboardItem(image/png)", gesture: true, safe: true,
      run: async () => {
        if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) return unsupported();
        const blob = await getLargeBlob();
        if (!blob) return fail("large Blob не готов");
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        return ok("записан PNG " + Math.round(blob.size / 1024) + " КБ");
      },
    },
    {
      id: "clip-paste", name: "Paste image into target", api: "paste event / DataTransfer", gesture: false, safe: false,
      run: async () => unsupported("manual: вставьте в поле выше"),
    },
    {
      id: "exec-text", name: "execCommand copy text", api: "document.execCommand('copy')", gesture: true, safe: true,
      run: async () => {
        if (typeof document.execCommand !== "function") return unsupported();
        const ta = document.createElement("textarea");
        ta.value = "diagnostic exec text";
        ta.style.cssText = "position:fixed;left:-9999px;top:0;";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        let result = false;
        try { result = document.execCommand("copy"); } finally { ta.remove(); }
        return result ? ok("execCommand вернул true") : fail("execCommand вернул false");
      },
    },
    {
      id: "exec-data", name: "execCommand copy Data URL", api: "document.execCommand('copy') / textarea", gesture: true, safe: true,
      run: async () => {
        if (typeof document.execCommand !== "function") return unsupported();
        if (!pngDataURL) return fail("Data URL не готов");
        const ta = document.createElement("textarea");
        ta.value = pngDataURL;
        ta.style.cssText = "position:fixed;left:-9999px;top:0;";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        let result = false;
        try { result = document.execCommand("copy"); } finally { ta.remove(); }
        return result ? ok("скопирован текст Data URL, не изображение") : fail("execCommand вернул false");
      },
    },
    {
      id: "can-share", name: "canShare({files})", api: "navigator.canShare", gesture: false, safe: true,
      run: async () => {
        if (typeof navigator.canShare !== "function") return unsupported();
        if (!pngFile) return fail("File не готов");
        const can = navigator.canShare({ files: [pngFile] });
        return can ? ok("canShare = true") : unsupported("canShare = false");
      },
    },
    {
      id: "share-file", name: "Web Share PNG File", api: "navigator.share({files:[image.png]})", gesture: true, safe: false,
      run: async () => {
        if (typeof navigator.share !== "function") return unsupported();
        if (!pngFile) return fail("File не готов");
        if (typeof navigator.canShare === "function" && !navigator.canShare({ files: [pngFile] })) return unsupported("canShare files = false");
        await navigator.share({ files: [pngFile], title: "Изображение" });
        return ok("share promise resolved — пользователь завершил передачу");
      },
    },
    {
      id: "open-blob", name: "window.open Blob URL", api: "window.open(URL.createObjectURL(blob))", gesture: true, safe: true,
      run: async () => {
        if (typeof window.open !== "function" || !pngBlob) return unsupported();
        const url = URL.createObjectURL(pngBlob);
        const w = window.open(url, "_blank");
        if (!w) { URL.revokeObjectURL(url); return blocked("popup blocked / null"); }
        setTimeout(() => { try { w.close(); } catch (e) { /* ignore */ } URL.revokeObjectURL(url); }, 900);
        return ok("окно открыто; это только просмотр, не передача файла");
      },
    },
    {
      id: "open-data", name: "window.open Data URL", api: "window.open(data:image/png;base64,...)", gesture: true, safe: true,
      run: async () => {
        if (typeof window.open !== "function") return unsupported();
        const w = window.open(TINY_PNG, "_blank");
        if (!w) return blocked("popup blocked / null");
        setTimeout(() => { try { w.close(); } catch (e) { /* ignore */ } }, 900);
        return ok("окно открыто; это только просмотр");
      },
    },
    {
      id: "anchor-download", name: "a[download] Blob", api: "<a download href=blob:>", gesture: true, safe: true,
      run: async () => {
        if (!pngBlob) return unsupported();
        const url = URL.createObjectURL(pngBlob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "image.png";
        a.rel = "noopener";
        a.style.display = "none";
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return ok("click инициирован; результата скачивания нет — проверьте Downloads");
      },
    },
    {
      id: "tg-download-data", name: "Telegram downloadFile (Data URL)", api: "tg.downloadFile({url:data:...})", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.downloadFile !== "function") return unsupported();
        if (!pngDataURL) return fail("Data URL не готов");
        const r = tg.downloadFile({ url: pngDataURL, file_name: "image.png" });
        if (r && typeof r.then === "function") await r;
        return called("downloadFile вызван; API требует HTTPS — результат не подтверждён");
      },
    },
    {
      id: "tg-download-blob", name: "Telegram downloadFile (Blob URL)", api: "tg.downloadFile({url:blob:...})", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.downloadFile !== "function") return unsupported();
        if (!pngBlob) return fail("Blob не готов");
        const url = URL.createObjectURL(pngBlob);
        const r = tg.downloadFile({ url: url, file_name: "image.png" });
        if (r && typeof r.then === "function") await r;
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return called("downloadFile вызван с blob:; документация требует HTTPS");
      },
    },
    {
      id: "tg-open-https", name: "Telegram openLink HTTPS", api: "tg.openLink('https://example.com')", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.openLink !== "function") return unsupported();
        tg.openLink("https://example.com");
        return called("openLink вызван; это не передача файла");
      },
    },
    {
      id: "tg-open-blob", name: "Telegram openLink Blob", api: "tg.openLink(blob:...)", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.openLink !== "function" || !pngBlob) return unsupported();
        const url = URL.createObjectURL(pngBlob);
        tg.openLink(url);
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return called("openLink вызван с blob: — внешний браузер обычно не имеет доступа");
      },
    },
    {
      id: "tg-open-data", name: "Telegram openLink Data URL", api: "tg.openLink(data:image/png...)", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.openLink !== "function") return unsupported();
        tg.openLink(TINY_PNG);
        return called("openLink вызван с data: — обычно блокируется");
      },
    },
    {
      id: "tg-open-intent", name: "Telegram openLink intent://", api: "tg.openLink('intent://...')", gesture: true, safe: false,
      run: async () => {
        if (!tg || typeof tg.openLink !== "function") return unsupported();
        tg.openLink(INTENT);
        return called("openLink вызван с intent:// — результат не подтверждён");
      },
    },
    {
      id: "intent-direct", name: "Direct intent:// navigation", api: "location.href = intent://...", gesture: true, safe: false,
      run: async () => {
        save();
        setTimeout(() => { window.location.href = INTENT; }, 100);
        return called("навигация intent:// инициирована; страница может уйти");
      },
    },
    {
      id: "tg-share-message", name: "Telegram shareMessage", api: "tg.shareMessage(msg_id)", gesture: false, safe: false,
      run: async () => {
        if (!tg || typeof tg.shareMessage !== "function") return unsupported();
        return unsupported("метод есть, но требует prepared inline message от бота");
      },
    },
    {
      id: "tg-share-story", name: "Telegram shareToStory", api: "tg.shareToStory(media_url)", gesture: false, safe: false,
      run: async () => {
        if (!tg || typeof tg.shareToStory !== "function") return unsupported();
        return unsupported("метод есть, но media_url должен быть HTTPS");
      },
    },
  ];

  function ok(detail) { return { outcome: "success", detail: detail || "" }; }
  function fail(message) { return { outcome: "fail", error: { name: "TestFailure", message: message || "failed" } }; }
  function unsupported(detail) { return { outcome: "unsupported", detail: detail || "API отсутствует" }; }
  function blocked(detail) { return { outcome: "blocked", detail: detail || "заблокировано" }; }
  function called(detail) { return { outcome: "called", detail: detail || "API вызван, результата нет" }; }
  function cancelled(detail) { return { outcome: "cancelled", detail: detail || "отменено пользователем" }; }

  let results = [];
  try { results = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch (e) { results = []; }
  if (!Array.isArray(results)) results = [];

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(results)); } catch (e) { /* ignore */ }
    const ta = $("json");
    if (ta) ta.value = JSON.stringify({ env: env, results: results }, null, 2);
  }

  function renderEnv() {
    const clone = JSON.parse(JSON.stringify(env));
    $("env").textContent = JSON.stringify(clone, null, 2);
  }

  function outcomeClass(outcome) {
    if (outcome === "success") return "ok";
    if (outcome === "unsupported" || outcome === "blocked" || outcome === "cancelled") return "warn";
    return "bad";
  }

  function renderTests() {
    const body = document.querySelector("#tests tbody");
    body.innerHTML = "";
    tests.forEach((t) => {
      const tr = document.createElement("tr");
      tr.dataset.id = t.id;
      const last = results.find((r) => r.id === t.id);
      const available = testAvailable(t);
      tr.innerHTML =
        '<td class="name">' + escapeHtml(t.name) + "</td>" +
        '<td class="api">' + escapeHtml(t.api) + "</td>" +
        '<td class="av">' + (available ? "да" : "нет") + "</td>" +
        '<td class="res ' + (last ? outcomeClass(last.outcome) : "") + '">' + (last ? escapeHtml(last.outcome) : "—") + "</td>" +
        '<td class="err">' + (last && last.error ? escapeHtml(last.error.name + ": " + last.error.message) : "") + "</td>" +
        '<td class="ms">' + (last ? last.ms : "") + "</td>" +
        '<td><button data-test="' + t.id + '">Run</button></td>';
      body.appendChild(tr);
    });
    body.querySelectorAll("button[data-test]").forEach((b) => {
      b.addEventListener("click", () => runTest(b.dataset.test));
    });
  }

  function testAvailable(t) {
    const m = String(t.api).match(/^(?:navigator\.[A-Za-z.]+|document\.execCommand|window\.open|URL\.createObjectURL|ClipboardItem|tg\.[A-Za-z]+)/);
    if (!m) return null;
    return apiPresence(m[0]);
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  async function runTest(id) {
    const t = tests.find((x) => x.id === id);
    if (!t) return;
    const row = document.querySelector('tr[data-id="' + id + '"]');
    if (row) {
      row.querySelector(".res").textContent = "running…";
      row.querySelector(".res").className = "res warn";
    }
    const t0 = performance.now();
    let out;
    try {
      out = await t.run();
      if (!out || !out.outcome) out = ok("");
    } catch (e) {
      if (e && e.name === "AbortError") out = cancelled(e.message || "AbortError");
      else out = { outcome: "fail", error: { name: e && e.name ? e.name : "Error", message: e && e.message ? e.message : String(e) } };
    }
    const rec = {
      id: t.id,
      name: t.name,
      api: t.api,
      gesture: !!t.gesture,
      outcome: out.outcome,
      detail: out.detail || "",
      error: out.error || null,
      ms: Math.round((performance.now() - t0) * 10) / 10,
      secureContext: !!window.isSecureContext,
      ua: navigator.userAgent,
      tgVersion: tg ? tg.version : null,
      at: new Date().toISOString(),
    };
    results = results.filter((r) => r.id !== id);
    results.push(rec);
    save();
    renderTests();
    updateConclusion();
  }

  async function runSafe() {
    for (const t of tests) {
      if (t.safe) await runTest(t.id);
    }
  }

  function updateConclusion() {
    const by = (id) => results.find((r) => r.id === id);
    const share = by("share-file");
    const cnp = by("clip-png");
    const large = by("clip-png-large");
    const cpt = by("clip-png-text");
    const txt = by("clip-text");
    const el = $("conclusion");
    if (!el) return;
    let msg = "Пока нет данных. Запустите тесты.";
    if (share && share.outcome === "success") msg = "Web Share с File работает — это рабочий путь передачи PNG.";
    else if (cnp && cnp.outcome === "success" && large && large.outcome !== "success") msg = "Clipboard image/png работает для небольшого PNG, но большой PNG не прошёл. Нужно уменьшать изображение перед копированием.";
    else if (cnp && cnp.outcome === "success") msg = "Clipboard image/png работает. Можно вставить изображение в чат.";
    else if (cpt && cpt.outcome === "success") msg = "Clipboard PNG+text работает. Вставьте изображение в чат.";
    else if (txt && txt.outcome === "success") msg = "Работает только текстовый буфер. Для PNG нужен обходной путь.";
    else if (share || cnp || txt) msg = "Клиентский перенос PNG не подтверждён: Web Share, Clipboard image и execCommand недоступны/запрещены.";
    el.textContent = msg;
  }

  function renderConclusion() {
    const card = document.createElement("div");
    card.className = "card";
    card.innerHTML = '<b>Вывод:</b> <span id="conclusion">…</span>';
    const anchor = document.querySelector('h2:nth-of-type(3)');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(card, anchor);
    else document.body.appendChild(card);
  }

  $("run-safe").addEventListener("click", runSafe);
  $("clear").addEventListener("click", () => {
    results = [];
    try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
    save();
    renderTests();
    updateConclusion();
  });
  $("export").addEventListener("click", () => {
    save();
    const ta = $("json");
    ta.focus();
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ignore */ }
  });

  $("paste-target").addEventListener("paste", (e) => {
    const dt = e.clipboardData;
    const types = dt ? Array.from(dt.types || []) : [];
    const files = dt ? Array.from(dt.files || []) : [];
    const items = dt ? Array.from(dt.items || []).map((i) => i.type + ":" + i.kind) : [];
    const image = files.find((f) => f.type && f.type.indexOf("image/") === 0);
    const detail = "types=[" + types.join(",") + "] files=[" + files.map((f) => f.type + ":" + f.size).join(",") + "] items=[" + items.join(",") + "]";
    $("paste-result").textContent = detail;
    const t = tests.find((x) => x.id === "clip-paste");
    const out = image ? ok("вставлен " + image.type + " " + image.size + " байт") : fail("в буфере нет image/*");
    out.detail = detail;
    const rec = {
      id: t.id, name: t.name, api: t.api, gesture: false,
      outcome: out.outcome, detail: out.detail, error: out.error || null,
      ms: 0, secureContext: !!window.isSecureContext, ua: navigator.userAgent,
      tgVersion: tg ? tg.version : null, at: new Date().toISOString(),
    };
    results = results.filter((r) => r.id !== t.id);
    results.push(rec);
    save();
    renderTests();
    updateConclusion();
  });

  renderEnv();
  renderTests();
  renderConclusion();
  save();

  makeAsset().then(() => {
    env.apis["canvas.toBlob"] = !!pngBlob;
    env.apis["File"] = !!pngFile;
    env.asset = { ready: assetReady, bytes: pngBlob ? pngBlob.size : 0, file: pngFile ? pngFile.name + " " + pngFile.type : null };
    renderEnv();
    renderTests();
    save();
  });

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
