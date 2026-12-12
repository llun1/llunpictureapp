"use strict";

/* Базовый доступ к DOM. Загружается до UI-модулей. */

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const screens = {
  editor: $("screen-editor"),
};
const editorCanvas = $("editor-canvas");
const editorCtx = editorCanvas.getContext("2d");
