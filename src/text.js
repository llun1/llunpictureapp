"use strict";

/* ============================================================
   Текстовые метрики и отрисовка текста.
   ============================================================ */

function fontOf(item) {
  const f = FONTS[item.font] || FONTS.impact;
  return { weight: f.weight, css: f.css };
}

function renderText(ctx, item, W, H) {
  const f = fontOf(item);
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  const cx = item.x * W;
  const totalH = lines.length * lineH;
  const startY = item.y * H - totalH / 2;

  ctx.save();
  ctx.font = `${f.weight} ${fontSize}px ${f.css}`;
  ctx.textAlign = item.align || "center";
  ctx.textBaseline = "top";
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(fontSize * item.stroke, 0);
  ctx.strokeStyle = item.strokeColor || "#000000";
  ctx.fillStyle = item.color || "#ffffff";
  lines.forEach((line, i) => {
    const y = startY + i * lineH;
    if (item.stroke > 0) ctx.strokeText(line, cx, y);
    ctx.fillText(line, cx, y);
  });
  ctx.restore();
}

function textMetrics(ctx, item, W, H) {
  const f = fontOf(item);
  const fontSize = item.fontSize * H;
  const lines = String(item.text).split("\n");
  const lineH = fontSize * 1.12;
  let maxW = 0;
  ctx.save();
  ctx.font = `${f.weight} ${fontSize}px ${f.css}`;
  lines.forEach((l) => { maxW = Math.max(maxW, ctx.measureText(l).width); });
  ctx.restore();
  const w = maxW;
  const totalH = lines.length * lineH;
  const h = (lines.length - 1) * lineH + fontSize;
  const cy = item.y * H;
  const align = item.align || "center";
  const left = align === "left" ? item.x * W : (align === "right" ? item.x * W - w : item.x * W - w / 2);
  return { cx: item.x * W, cy: cy, w: w, h: h, left: left, top: cy - totalH / 2, fontSize, lineH, lines };
}

function wrapText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  words.forEach((word) => {
    const test = cur ? cur + " " + word : word;
    if (ctx.measureText(test).width <= maxWidth || !cur) cur = test;
    else { lines.push(cur); cur = word; }
  });
  if (cur) lines.push(cur);
  return lines.length ? lines : [];
}

function textPixelBounds(item, W, H) {
  const s = 0.25;
  const sw = Math.max(1, Math.round(W * s));
  const sh = Math.max(1, Math.round(H * s));
  const c = document.createElement("canvas");
  c.width = sw; c.height = sh;
  const x = c.getContext("2d");
  x.save();
  x.scale(s, s);
  renderText(x, item, W, H);
  x.restore();
  const d = x.getImageData(0, 0, sw, sh).data;
  let minX = sw, minY = sh, maxX = -1, maxY = -1;
  for (let y = 0; y < sh; y++) {
    for (let xx = 0; xx < sw; xx++) {
      if (d[(y * sw + xx) * 4 + 3] > 12) {
        if (xx < minX) minX = xx;
        if (xx > maxX) maxX = xx;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) {
    const m = textMetrics(x, item, W, H);
    return { left: m.left, top: m.top, right: m.left + m.w, bottom: m.top + m.h };
  }
  return { left: minX / s, top: minY / s, right: (maxX + 1) / s, bottom: (maxY + 1) / s };
}
