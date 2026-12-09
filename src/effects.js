"use strict";

/* ============================================================
   Эффекты и коррекция. Чистые функции с явными параметрами.
   ============================================================ */

function applyAdjustTo(ctx, W, H, params) {
  const a = {
    brightness: params.brightness || 0,
    contrast: params.contrast || 0,
    saturation: params.saturation || 0,
    warmth: params.warmth || 0,
    grain: params.grain || 0,
  };
  if (a.brightness || a.contrast || a.saturation) applyPixelAdjustToCtx(ctx, W, H, a);
  applyWarmth(ctx, W, H, a.warmth);
  applyGrain(ctx, W, H, a.grain);
}

function applyEffectsTo(ctx, W, H, params) {
  applySurfaceEffects(ctx, W, H, {
    aberration: params.aberration || 0,
    jpeg: params.jpeg || 0,
    negative: !!params.negative,
    compress: params.compress || 0,
  });
}

const DCT_COS = [];
for (let u = 0; u < 8; u++) {
  DCT_COS[u] = [];
  for (let x = 0; x < 8; x++) DCT_COS[u][x] = Math.cos(((2 * x + 1) * u * Math.PI) / 16);
}
const JPEG_Q = [
  16, 11, 10, 16, 24, 40, 51, 61,
  12, 12, 14, 19, 26, 58, 60, 55,
  14, 13, 16, 24, 40, 57, 69, 56,
  14, 17, 22, 29, 51, 87, 80, 62,
  18, 22, 37, 56, 68, 109, 103, 77,
  24, 35, 55, 64, 81, 104, 113, 92,
  49, 64, 78, 87, 103, 121, 120, 101,
  72, 92, 95, 98, 112, 100, 103, 99,
];

function hasPixelAdjust(a) {
  return a.brightness !== 0 || a.contrast !== 0 || a.saturation !== 0;
}

function applyPixelAdjustToCtx(ctx, W, H, adjust) {
  const a = adjust;
  const bright = a.brightness * 255;
  const contrast = a.contrast >= 0 ? 1 + a.contrast * 2 : 1 + a.contrast;
  const sat = a.saturation >= 0 ? 1 + a.saturation * 3 : 1 + a.saturation;

  const imgData = ctx.getImageData(0, 0, W, H);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    let r = (d[i] - 128) * contrast + 128 + bright;
    let g = (d[i + 1] - 128) * contrast + 128 + bright;
    let b = (d[i + 2] - 128) * contrast + 128 + bright;

    if (sat !== 1) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * sat;
      g = gray + (g - gray) * sat;
      b = gray + (b - gray) * sat;
    }

    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  ctx.putImageData(imgData, 0, 0);
}

function pixelateCtx(ctx, W, H, block) {
  if (block <= 1) return;
  const tw = Math.max(1, Math.floor(W / block));
  const th = Math.max(1, Math.floor(H / block));
  const tmp = document.createElement("canvas");
  tmp.width = tw;
  tmp.height = th;
  const t = tmp.getContext("2d");
  t.imageSmoothingEnabled = false;
  t.drawImage(ctx.canvas, 0, 0, tw, th);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(tmp, 0, 0, W, H);
  ctx.restore();
}

function applyAberration(ctx, W, H, pixels) {
  const off = Math.max(1, Math.round(pixels));
  const src = ctx.getImageData(0, 0, W, H);
  const out = ctx.createImageData(W, H);
  const s = src.data;
  const o = out.data;
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      const i = (row + x) * 4;
      const rx = Math.min(W - 1, x + off);
      const bx = Math.max(0, x - off);
      o[i] = s[(row + rx) * 4];
      o[i + 1] = s[i + 1];
      o[i + 2] = s[(row + bx) * 4 + 2];
      o[i + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}

function fdct1d(src, out) {
  for (let u = 0; u < 8; u++) {
    let s = 0;
    for (let x = 0; x < 8; x++) s += src[x] * DCT_COS[u][x];
    out[u] = s * (u === 0 ? 0.353553 : 0.5);
  }
}
function idct1d(src, out) {
  for (let x = 0; x < 8; x++) {
    let s = 0;
    for (let u = 0; u < 8; u++) s += (u === 0 ? 0.353553 : 0.5) * src[u] * DCT_COS[u][x];
    out[x] = s;
  }
}
function jpegQuantizeChannel(arr, W, H, quality) {
  const block = new Float32Array(64);
  const tmp = new Float32Array(64);
  const coef = new Float32Array(64);
  const rowIn = new Float32Array(8);
  const rowOut = new Float32Array(8);
  for (let by = 0; by < H; by += 8) {
    for (let bx = 0; bx < W; bx += 8) {
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const yy = Math.min(H - 1, by + y);
          const xx = Math.min(W - 1, bx + x);
          block[y * 8 + x] = arr[yy * W + xx];
        }
      }
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) rowIn[x] = block[y * 8 + x];
        fdct1d(rowIn, rowOut);
        for (let u = 0; u < 8; u++) tmp[y * 8 + u] = rowOut[u];
      }
      for (let u = 0; u < 8; u++) {
        for (let y = 0; y < 8; y++) rowIn[y] = tmp[y * 8 + u];
        fdct1d(rowIn, rowOut);
        for (let v = 0; v < 8; v++) coef[v * 8 + u] = rowOut[v];
      }
      for (let v = 0; v < 8; v++) {
        for (let u = 0; u < 8; u++) {
          const q = JPEG_Q[v * 8 + u] * quality;
          coef[v * 8 + u] = Math.round(coef[v * 8 + u] / Math.max(1, q));
        }
      }
      for (let u = 0; u < 8; u++) {
        for (let v = 0; v < 8; v++) rowIn[v] = coef[v * 8 + u] * JPEG_Q[v * 8 + u] * quality;
        idct1d(rowIn, rowOut);
        for (let v = 0; v < 8; v++) tmp[v * 8 + u] = rowOut[v];
      }
      for (let y = 0; y < 8; y++) {
        for (let u = 0; u < 8; u++) rowIn[u] = tmp[y * 8 + u];
        idct1d(rowIn, rowOut);
        for (let x = 0; x < 8; x++) {
          const yy = Math.min(H - 1, by + y);
          const xx = Math.min(W - 1, bx + x);
          arr[yy * W + xx] = rowOut[x];
        }
      }
    }
  }
}

function compressCtx(ctx, W, H, level) {
  if (!level) return;
  const t = Math.min(1, level / 100);
  const baseH = Math.min(H, 480);
  const targetH = Math.max(144, Math.round(baseH - (baseH - 144) * t));
  if (targetH >= H) return;
  const targetW = Math.max(1, Math.round((W * targetH) / H));

  const small = document.createElement("canvas");
  small.width = targetW;
  small.height = targetH;
  const sctx = small.getContext("2d");
  sctx.drawImage(ctx.canvas, 0, 0, targetW, targetH);
  const img = sctx.getImageData(0, 0, targetW, targetH);
  const d = img.data;

  const Y = new Float32Array(targetW * targetH);
  const Cb = new Float32Array(targetW * targetH);
  const Cr = new Float32Array(targetW * targetH);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    Y[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    Cb[p] = -0.168736 * r - 0.331264 * g + 0.5 * b + 128;
    Cr[p] = 0.5 * r - 0.418688 * g - 0.081312 * b + 128;
  }

  const q = 0.65 + t * 9.5;
  jpegQuantizeChannel(Y, targetW, targetH, q);
  jpegQuantizeChannel(Cb, targetW, targetH, q * 1.8);
  jpegQuantizeChannel(Cr, targetW, targetH, q * 1.8);

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const y = Y[p], cb = Cb[p] - 128, cr = Cr[p] - 128;
    d[i] = Math.max(0, Math.min(255, y + 1.402 * cr));
    d[i + 1] = Math.max(0, Math.min(255, y - 0.344136 * cb - 0.714136 * cr));
    d[i + 2] = Math.max(0, Math.min(255, y + 1.772 * cb));
  }
  sctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(small, 0, 0, W, H);
  ctx.restore();
}

function applySurfaceEffects(ctx, W, H, fx) {
  if (!(fx.aberration > 0 || fx.jpeg > 0 || fx.negative || fx.compress > 0)) return;

  if (fx.jpeg > 0) {
    pixelateCtx(ctx, W, H, 1 + Math.round((fx.jpeg / 100) * 24));
  }

  if (fx.negative || fx.jpeg > 0) {
    const imgData = ctx.getImageData(0, 0, W, H);
    const d = imgData.data;
    const levels = fx.jpeg > 0 ? Math.max(2, Math.round(16 - (fx.jpeg / 100) * 14)) : 256;
    const step = levels > 1 ? 255 / (levels - 1) : 255;

    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      if (fx.negative) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      if (levels < 256) {
        r = Math.round(r / step) * step;
        g = Math.round(g / step) * step;
        b = Math.round(b / step) * step;
      }
      d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
      d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
      d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  if (fx.aberration > 0) {
    applyAberration(ctx, W, H, (fx.aberration / 100) * 30);
  }
  if (fx.compress > 0) {
    compressCtx(ctx, W, H, fx.compress);
  }
}

let noiseCanvas = null;
function getNoiseCanvas() {
  if (noiseCanvas) return noiseCanvas;
  const n = 160;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const x = c.getContext("2d");
  const data = x.createImageData(n, n);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = 128 + (Math.random() * 2 - 1) * 127;
    data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
    data.data[i + 3] = 255;
  }
  x.putImageData(data, 0, 0);
  noiseCanvas = c;
  return c;
}

function applyWarmth(ctx, W, H, w) {
  if (!w) return;
  ctx.save();
  ctx.globalCompositeOperation = "soft-light";
  ctx.globalAlpha = Math.min(0.55, Math.abs(w) * 0.55);
  ctx.fillStyle = w > 0 ? "#ff7a00" : "#2f6bff";
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function applyGrain(ctx, W, H, g) {
  if (!g) return;
  const pattern = ctx.createPattern(getNoiseCanvas(), "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = Math.min(0.75, g * 0.75);
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
