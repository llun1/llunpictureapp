"use strict";

/* ============================================================
   Чистые Canvas-операции и геометрия.
   Не используют editor/DOM-состояние.
   ============================================================ */

const WORK_MAX = 1280;
const DRAG_MAX = 600;

function copyCanvas(cv) {
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  c.getContext("2d").drawImage(cv, 0, 0);
  return c;
}

function stretchComposite(cv, fmt) {
  if (fmt === "original" || fmt === "free") return cv;
  const parts = fmt.split(":");
  const ratio = Number(parts[0]) / Number(parts[1]);
  const W = cv.width;
  const H = cv.height;
  let nw, nh;
  if (W / H > ratio) { nw = W; nh = Math.max(1, Math.round(W / ratio)); }
  else { nh = H; nw = Math.max(1, Math.round(H * ratio)); }
  const c = document.createElement("canvas");
  c.width = nw;
  c.height = nh;
  c.getContext("2d").drawImage(cv, 0, 0, nw, nh);
  return c;
}

function cropComposite(cv, rect) {
  const sx = Math.round(rect.x * cv.width);
  const sy = Math.round(rect.y * cv.height);
  const sw = Math.max(1, Math.round(rect.w * cv.width));
  const sh = Math.max(1, Math.round(rect.h * cv.height));
  const c = document.createElement("canvas");
  c.width = sw;
  c.height = sh;
  c.getContext("2d").drawImage(cv, sx, sy, sw, sh, 0, 0, sw, sh);
  return c;
}

function rotateComposite(cv, deg) {
  const swap = Math.abs(deg) % 180 === 90;
  const c = document.createElement("canvas");
  c.width = swap ? cv.height : cv.width;
  c.height = swap ? cv.width : cv.height;
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(cv, -cv.width / 2, -cv.height / 2);
  ctx.restore();
  return c;
}

function flipComposite(cv) {
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height;
  const ctx = c.getContext("2d");
  ctx.save();
  ctx.translate(cv.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(cv, 0, 0);
  ctx.restore();
  return c;
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = "";
  words.forEach((word) => {
    const test = cur ? cur + " " + word : word;
    if (ctx.measureText(test).width <= maxWidth || !cur) cur = test;
    else { lines.push(cur); cur = word; }
  });
  if (cur) lines.push(cur);
  return lines;
}

function demotivatorComposite(cv, op) {
  const pad = Math.round(cv.width * 0.05);
  const border = Math.max(4, Math.round(cv.width * 0.01));
  const titleSize = Math.round(cv.width * 0.075);
  const captionSize = Math.round(cv.width * 0.038);
  const maxW = cv.width - pad * 2;
  const probe = document.createElement("canvas").getContext("2d");

  probe.font = "bold " + titleSize + 'px "Times New Roman", Times, serif';
  const titleLines = op.title ? wrapCanvasText(probe, op.title.toUpperCase(), maxW) : [];
  probe.font = captionSize + "px Arial, Helvetica, sans-serif";
  const capLines = op.caption ? wrapCanvasText(probe, op.caption, maxW) : [];

  const titleH = titleLines.length * titleSize * 1.15;
  const capH = capLines.length * captionSize * 1.35;
  const outW = cv.width + pad * 2 + border * 2;
  const outH = cv.height + pad * 2 + border * 2 + titleH + capH + pad;

  const c = document.createElement("canvas");
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, outW, outH);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(pad, pad, cv.width + border * 2, cv.height + border * 2);
  ctx.drawImage(cv, pad + border, pad + border);

  let y = pad + border + cv.height + border + titleSize;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "bold " + titleSize + 'px "Times New Roman", Times, serif';
  titleLines.forEach((line) => { ctx.fillText(line, outW / 2, y); y += titleSize * 1.15; });
  y += captionSize * 0.35;
  ctx.font = captionSize + "px Arial, Helvetica, sans-serif";
  capLines.forEach((line) => { ctx.fillText(line, outW / 2, y); y += captionSize * 1.35; });
  return c;
}

function watermarkComposite(cv, op) {
  if (!op.text) return cv;
  const size = Math.max(10, Math.min(28, Number(op.size) || 14));
  const tmp = document.createElement("canvas");
  const tctx = tmp.getContext("2d");
  tctx.font = size + "px Arial, Helvetica, sans-serif";
  const tw = Math.ceil(tctx.measureText(op.text).width) + 8;
  const th = Math.ceil(size * 1.4) + 4;
  if (tw < 1 || th < 1) return cv;
  tmp.width = tw;
  tmp.height = th;
  const ctx2 = tmp.getContext("2d");
  ctx2.font = size + "px Arial, Helvetica, sans-serif";
  ctx2.textAlign = "left";
  ctx2.textBaseline = "top";
  ctx2.lineJoin = "round";
  ctx2.lineWidth = Math.max(2, size * 0.3);
  ctx2.strokeStyle = "#000000";
  ctx2.fillStyle = "#ffffff";
  ctx2.strokeText(op.text, 4, 2);
  ctx2.fillText(op.text, 4, 2);

  const c = copyCanvas(cv);
  const ctx = c.getContext("2d");
  const scale = Math.min(2, (cv.width - 20) / tmp.width);
  const dw = Math.round(tmp.width * scale);
  const dh = Math.round(tmp.height * scale);
  const pad = Math.max(6, Math.round(size * 0.5));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, cv.width - dw - pad, cv.height - dh - pad, dw, dh);
  ctx.restore();
  return c;
}

function boxBlurCanvas(cv, radius) {
  const w = Math.max(1, Math.round(cv.width * 0.32));
  const h = Math.max(1, Math.round(cv.height * 0.32));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.drawImage(cv, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < 3; pass++) {
    const tmp = new Uint8ClampedArray(d.length);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          if (xx < 0 || xx >= w) continue;
          const i = (y * w + xx) * 4;
          sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++;
        }
        const o = (y * w + x) * 4;
        tmp[o] = sr / n; tmp[o + 1] = sg / n; tmp[o + 2] = sb / n; tmp[o + 3] = 255;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sr = 0, sg = 0, sb = 0, n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          if (yy < 0 || yy >= h) continue;
          const i = (yy * w + x) * 4;
          sr += tmp[i]; sg += tmp[i + 1]; sb += tmp[i + 2]; n++;
        }
        const o = (y * w + x) * 4;
        d[o] = sr / n; d[o + 1] = sg / n; d[o + 2] = sb / n; d[o + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = document.createElement("canvas");
  out.width = cv.width; out.height = cv.height;
  const octx = out.getContext("2d");
  octx.imageSmoothingEnabled = true;
  octx.drawImage(c, 0, 0, cv.width, cv.height);
  return out;
}

function backgroundBlurComposite(cv, op) {
  const strength = op.strength || 0;
  if (!strength) return cv;
  const W = cv.width, H = cv.height;
  const t = Math.max(0, Math.min(1, strength / 100));

  const blurRadius = 1 + t * Math.max(3, Math.round(Math.min(W, H) * 0.025));
  const blurred = boxBlurCanvas(cv, blurRadius);

  const minSide = Math.min(W, H);
  const cx = (op.cx != null ? op.cx : 0.5) * W;
  const cy = (op.cy != null ? op.cy : 0.5) * H;
  const r = Math.max(0, (op.radius != null ? op.radius : 35)) / 100 * minSide;
  const tr = Math.max(0, (op.transition != null ? op.transition : 25)) / 100 * minSide;

  const mask = document.createElement("canvas");
  mask.width = W; mask.height = H;
  const mctx = mask.getContext("2d");
  if (r <= 0.5 && tr <= 0.5) {
    mctx.fillStyle = "#ffffff";
  } else {
    const grad = mctx.createRadialGradient(cx, cy, Math.max(0, r), cx, cy, Math.max(r + 1, r + tr));
    grad.addColorStop(0, "rgba(255,255,255,0)");
    grad.addColorStop(1, "rgba(255,255,255,255)");
    mctx.fillStyle = grad;
  }
  mctx.fillRect(0, 0, W, H);

  const bg = copyCanvas(blurred);
  const bgc = bg.getContext("2d");
  bgc.globalCompositeOperation = "destination-in";
  bgc.drawImage(mask, 0, 0);

  const out = copyCanvas(cv);
  out.getContext("2d").drawImage(bg, 0, 0);
  return out;
}

function expandComposite(cv, op) {
  const h = Math.max(0, Math.round(cv.height * (op.height || 0) / 100));
  if (!h) return cv;
  const c = document.createElement("canvas");
  c.width = cv.width;
  c.height = cv.height + h;
  const x = c.getContext("2d");
  x.fillStyle = op.color || "#ffffff";
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(cv, 0, op.side === "top" ? h : 0);
  return c;
}

function matIdentity() { return [1, 0, 0, 1, 0, 0]; }

function matMul(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function matTranslate(tx, ty) { return [1, 0, 0, 1, tx, ty]; }

function matScale(sx, sy) { return [sx, 0, 0, sy, 0, 0]; }

function matRotate(rad) {
  const c = Math.cos(rad), s = Math.sin(rad);
  return [c, s, -s, c, 0, 0];
}

function matApply(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function matInvert(m) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return matIdentity();
  const id = 1 / det;
  return [
    m[3] * id, -m[1] * id, -m[2] * id, m[0] * id,
    (m[2] * m[5] - m[3] * m[4]) * id,
    (m[1] * m[4] - m[0] * m[5]) * id,
  ];
}

function dimsAfterOp(op, W, H) {
  if (op.type === "format") {
    for (let i = 0; i < op.ops.length; i++) {
      const d = dimsAfterOp(op.ops[i], W, H);
      W = d.W; H = d.H;
    }
    return { W: W, H: H };
  }
  if (op.type === "rotate") {
    if (Math.abs(op.deg || 90) % 180 === 90) return { W: H, H: W };
    return { W: W, H: H };
  }
  if (op.type === "stretch") {
    if (op.format === "original" || op.format === "free") return { W: W, H: H };
    const parts = op.format.split(":");
    const r = Number(parts[0]) / Number(parts[1]);
    let nw, nh;
    if (W / H > r) { nw = W; nh = Math.max(1, Math.round(W / r)); }
    else { nh = H; nw = Math.max(1, Math.round(H * r)); }
    return { W: nw, H: nh };
  }
  if (op.type === "crop") {
    return {
      W: Math.max(1, Math.round(op.rect.w * W)),
      H: Math.max(1, Math.round(op.rect.h * H)),
    };
  }
  return { W: W, H: H };
}

function transformForOp(op, W, H) {
  if (op.type === "rotate") {
    const rad = ((op.deg || 90) * Math.PI) / 180;
    const d = dimsAfterOp(op, W, H);
    const m = matMul(
      matTranslate(d.W / 2, d.H / 2),
      matMul(matRotate(rad), matTranslate(-W / 2, -H / 2))
    );
    return { m: m, W: d.W, H: d.H };
  }
  if (op.type === "flip") {
    return { m: [-1, 0, 0, 1, W, 0], W: W, H: H };
  }
  if (op.type === "stretch") {
    const d = dimsAfterOp(op, W, H);
    return { m: matScale(d.W / W, d.H / H), W: d.W, H: d.H };
  }
  if (op.type === "crop") {
    const sx = Math.round(op.rect.x * W);
    const sy = Math.round(op.rect.y * H);
    const d = dimsAfterOp(op, W, H);
    return { m: matTranslate(-sx, -sy), W: d.W, H: d.H };
  }
  return { m: matIdentity(), W: W, H: H };
}
