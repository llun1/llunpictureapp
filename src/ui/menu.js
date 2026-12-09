"use strict";

/* Меню и тактильный отклик. */

function setMenuPage(page, animate) {
  editor.menuPage = page;
  const el = $("menu-pages");
  const label = $("menu-page-label");
  const left = $("menu-arrow-left");
  const right = $("menu-arrow-right");
  if (label) label.textContent = page ? "Обратно" : "Дальше";
  if (left) left.classList.toggle("hidden", !page);
  if (right) right.classList.toggle("hidden", !!page);
  if (!el) return;
  el.classList.remove("anim-to2", "anim-to1");
  if (!animate) {
    el.classList.toggle("page2", page === 1);
    return;
  }
  el.classList.toggle("page2", page === 1);
  void el.offsetWidth;
  el.classList.add(page ? "anim-to2" : "anim-to1");
  if (el._menuTimer) clearTimeout(el._menuTimer);
  el._menuTimer = setTimeout(() => {
    el.classList.remove("anim-to2", "anim-to1");
    el._menuTimer = null;
  }, 620);
}

function hapticTap() {
  try { if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred("light"); } catch (e) { /* ignore */ }
}
