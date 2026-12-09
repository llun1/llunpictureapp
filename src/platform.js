"use strict";

/* ============================================================
   Telegram, тема и платформенные особенности.
   Загружается после SDK Telegram и DOM.
   ============================================================ */

// ---------- Telegram WebApp ----------
const tg = window.Telegram && window.Telegram.WebApp;
if (tg) {
  try {
    tg.ready();
    tg.expand();
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
    if (tg.setHeaderColor) tg.setHeaderColor("#ffd6ef");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#ffd6ef");
  } catch (e) { /* ignore */ }
}

function applyTgMode() {
  const app = window.Telegram && window.Telegram.WebApp;
  if (!app) return;
  const platform = (app.platform || "").toLowerCase();
  const android = platform === "android";
  const desktop = ["tdesktop", "macos", "web", "win"].indexOf(platform) !== -1;
  const vh = app.viewportStableHeight || 0;
  const screenH = (window.screen && window.screen.height) || 0;
  const dpr = window.devicePixelRatio || 1;
  const screenCssH = screenH / dpr;
  const contentTop = (app.contentSafeAreaInset && app.contentSafeAreaInset.top) || 0;
  document.documentElement.style.setProperty("--tg-content-top", contentTop + "px");
  const screenRef = screenH > vh * 1.8 ? screenCssH : screenH;
  const fullscreenLike = vh > 0 && screenRef > 0 && vh >= screenRef * 0.95;
  const fs = !!app.isFullscreen || contentTop >= 40 || fullscreenLike;
  document.body.classList.toggle("tg-android", android);
  document.body.classList.toggle("tg-desktop", desktop);
  document.body.classList.toggle("tg-fullscreen", fs);
  document.body.classList.toggle("tg-sheet", !fs);
}
if (tg) {
  applyTgMode();
  setTimeout(applyTgMode, 250);
  setTimeout(applyTgMode, 1200);
  window.addEventListener("resize", () => setTimeout(applyTgMode, 100));
  try {
    if (tg.onEvent) {
      tg.onEvent("fullscreenChanged", applyTgMode);
      tg.onEvent("viewportChanged", applyTgMode);
      tg.onEvent("safeAreaChanged", applyTgMode);
      tg.onEvent("contentSafeAreaChanged", applyTgMode);
    }
  } catch (e) { /* ignore */ }
}

function isDarkColor(hex) {
  if (!hex || hex[0] !== "#") return true;
  let c = hex.slice(1);
  if (c.length === 3) c = c.split("").map((x) => x + x).join("");
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return true;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function applyTheme() {
  const body = document.body;
  body.classList.remove("dark", "light");
  if (!tg || !tg.themeParams || !tg.themeParams.bg_color) {
    body.classList.add("dark");
    return;
  }
  const p = tg.themeParams;
  body.classList.add(isDarkColor(p.bg_color) ? "dark" : "light");
}

applyTheme();

// ---------- Платформа ----------
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isAndroid = /Android/i.test(navigator.userAgent);
const isMobile = isIOS || isAndroid;

function isAndroidPlatform() {
  return isAndroid || !!(tg && tg.platform === "android");
}

function showAndroidNotice() {
  const el = document.getElementById("android-notice");
  if (el) el.classList.remove("hidden");
}

const androidClose = document.getElementById("android-notice-close");
if (androidClose) androidClose.addEventListener("click", () => {
  const el = document.getElementById("android-notice");
  if (el) el.classList.add("hidden");
});
