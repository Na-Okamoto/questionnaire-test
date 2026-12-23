// Feasibility spike only (docs/hospital_protocol_draft.md §4.1.4). Not production code.
//
// Builds the LIFF URL that carries a research ID and draws it as a QR code, entirely in
// the browser. The QR is not signed and does not expire: whoever knows a research ID can
// build the same URL. One-time use is to be enforced where the registration is matched,
// not here (see the open points in §4.1.4).
"use strict";

(function () {
  const CONFIG = Object.assign({ liffId: "" }, window.SPIKE_CONFIG || {});
  const RID_MAX_LENGTH = 64;
  const MODULE_PIXELS = 8;

  const input = document.getElementById("rid");
  const facilityInput = document.getElementById("fac");
  const message = document.getElementById("message");
  const result = document.getElementById("result");
  const shown = document.getElementById("shown");
  const canvas = document.getElementById("canvas");

  function clearResult() {
    // Shrinking the canvas also discards the drawn code.
    canvas.width = 1;
    canvas.height = 1;
    shown.textContent = "";
    result.hidden = true;
    message.textContent = "";
  }

  function liffUrl(rid, facility, place) {
    // index.html reads "rid" and "fac" from the query or from the fragment. "code" is
    // avoided because LINE Login uses that parameter name in its own redirect.
    const param = "rid=" + encodeURIComponent(rid) + "&fac=" + encodeURIComponent(facility);
    const base = "https://liff.line.me/" + encodeURIComponent(CONFIG.liffId);
    return place === "query" ? base + "?" + param : base + "#" + param;
  }

  function draw(text) {
    // Type 0 lets the library pick the smallest version that fits; level M tolerates
    // moderate damage or glare, which is enough for a code shown on a screen.
    const qr = qrcode(0, "M");
    qr.addData(text, "Byte");
    qr.make();
    const count = qr.getModuleCount();
    canvas.width = count * MODULE_PIXELS;
    canvas.height = count * MODULE_PIXELS;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#000";
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) {
          context.fillRect(col * MODULE_PIXELS, row * MODULE_PIXELS, MODULE_PIXELS, MODULE_PIXELS);
        }
      }
    }
  }

  function make() {
    clearResult();
    if (!CONFIG.liffId) {
      message.textContent = "設定エラー: liffId が未設定です（config.js を確認）。";
      return;
    }
    const facility = facilityInput.value.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,6}$/.test(facility)) {
      message.textContent = "施設の記号は、半角の英数字 1〜6 文字で入力してください。";
      return;
    }
    const rid = input.value.trim();
    if (!rid) {
      message.textContent = "研究 ID を入力してください。";
      return;
    }
    if (rid.length > RID_MAX_LENGTH) {
      message.textContent = "研究 ID が長すぎます（" + RID_MAX_LENGTH + " 文字まで）。";
      return;
    }
    const place = document.getElementById("place-query").checked ? "query" : "fragment";
    try {
      draw(liffUrl(rid, facility, place));
    } catch (error) {
      message.textContent = "QR を作れませんでした。";
      return;
    }
    // Shown large so that a typing mistake is caught before the participant scans.
    shown.textContent = facility + "　" + rid;
    result.hidden = false;
  }

  document.getElementById("make").addEventListener("click", make);
  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter") make();
  });
  // A changed ID must never sit next to a QR that was built from the previous one.
  input.addEventListener("input", clearResult);
  facilityInput.addEventListener("input", clearResult);
  document.getElementById("clear").addEventListener("click", function () {
    input.value = "";
    clearResult();
    input.focus();
  });
})();
