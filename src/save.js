"use strict";

/* Сохранение, скачивание, Web Share и буфер обмена. */

function dataURLtoBlob(dataURL) {
  const parts = dataURL.split(",");
  const mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/png";
  const bin = atob(parts[1]);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

function dataURLtoFile(dataURL, filename) {
  return new File([dataURLtoBlob(dataURL)], filename, { type: "image/png" });
}

function downloadBlob(dataURL, filename) {
  try {
    const url = URL.createObjectURL(dataURLtoBlob(dataURL));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch (e) {
    return false;
  }
}

async function tryShareFile(file) {
  if (!navigator.share) return "unsupported";
  try {
    if (navigator.canShare && !navigator.canShare({ files: [file] })) return "unsupported";
  } catch (e) {
    /* try share anyway */
  }
  try {
    await navigator.share({ files: [file] });
    return "ok";
  } catch (err) {
    if (err && err.name === "AbortError") return "cancelled";
    return "failed";
  }
}

function execCopyImage(dataURL) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      try { host.remove(); } catch (e) { /* ignore */ }
      try { window.getSelection().removeAllRanges(); } catch (e) { /* ignore */ }
      resolve(ok);
    };
    const host = document.createElement("div");
    host.contentEditable = "true";
    host.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0.01;";
    const img = new Image();
    img.src = dataURL;
    host.appendChild(img);
    document.body.appendChild(host);
    const doCopy = () => {
      if (done) return;
      try {
        const range = document.createRange();
        range.selectNodeContents(host);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        const ok = document.execCommand("copy");
        finish(!!ok);
      } catch (e) {
        finish(false);
      }
    };
    img.onload = () => setTimeout(doCopy, 0);
    img.onerror = () => finish(false);
    setTimeout(doCopy, 120);
  });
}

function tryClipboardBlob(blob) {
  return new Promise(async (resolve) => {
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { resolve(false); return; }
    let file = null;
    try { file = new File([blob], "image.png", { type: "image/png" }); } catch (e) { file = null; }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": file || blob })]);
      resolve(true);
      return;
    } catch (e) { /* try with text */ }
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "image/png": file || blob,
        "text/plain": new Blob(["картинка"], { type: "text/plain" }),
      })]);
      resolve(true);
    } catch (e) {
      resolve(false);
    }
  });
}

function downscalePng(dataURL, maxSide) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      if (scale >= 1) { resolve(null); return; }
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      c.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const x = c.getContext("2d");
      x.imageSmoothingEnabled = true;
      x.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((blob) => resolve(blob), "image/png");
    };
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
}

async function copyImage(dataURL) {
  const blob = dataURLtoBlob(dataURL);
  if (await tryClipboardBlob(blob)) return "full";
  for (const side of [900, 700, 500]) {
    const small = await downscalePng(dataURL, side);
    if (small && await tryClipboardBlob(small)) return "small";
  }
  if (navigator.clipboard && window.ClipboardItem) {
    try {
      const html = '<img src="' + dataURL + '">';
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob(["картинка"], { type: "text/plain" }),
      })]);
      return "html";
    } catch (e) { /* exec fallback */ }
  }
  return (await execCopyImage(dataURL)) ? "exec" : false;
}

async function saveAction(dataURL, filename) {
  if (isIOS) {
    let file;
    try { file = dataURLtoFile(dataURL, filename); } catch (e) { downloadBlob(dataURL, filename); return; }
    const r = await tryShareFile(file);
    if (r === "ok" || r === "cancelled") return;
    downloadBlob(dataURL, filename);
    return;
  }

  if (isAndroidPlatform()) {
    showAndroidNotice();
    return;
  }

  if (await copyImage(dataURL)) return;
  downloadBlob(dataURL, filename);
}
