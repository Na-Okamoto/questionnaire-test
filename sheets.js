// Feasibility spike only (docs/hospital_protocol_draft.md §4.1.5). Not production code.
//
// Builds registration sheets for a run of research IDs (facility prefix + serial number),
// entirely in the browser.
//
// Two modes, chosen by how the page is opened and shown on the screen:
//
// Plain (no "#k=" in the address): the QR is the URL staff.js builds, the LIFF URL with
// the research ID itself. It is unsigned, LINE and the static host see the research ID,
// and since serial numbers can be guessed, anyone who knows the scheme can build the same
// URL. This is the simple form, for looking at the sheets and the printing procedure.
//
// Sealed (opened through a facility's link, sheets.html#k=<facility>.<key>): the fragment
// is not sent to the static host. With that key, each research ID is sealed (AES-256-GCM)
// and the QR carries the LIFF URL with the sealed value, not the ID:
//
//   * LINE and the static host see the QR's URL: a facility code and an opaque value.
//   * Serial numbers can be guessed, but a value the matching step can open was made with
//     the facility's key, so a QR built from a guessed number is refused there.
//
// The format is the one spike/liff_static/seal.py opens (in the main repository):
//   <facility>.<base64url( iv(12) || ciphertext+tag )>, associated data "reg1:<facility>".
//
// A link whose key is malformed is an error, never a silent fall back to the plain mode:
// someone who was given a facility link must not print plain sheets by accident.
//
// Limits: a sheet is neither single-use nor time-limited (one account per research ID is
// enforced by the matching step), and whoever obtains the link can make sheets for that
// facility until its key is replaced. A script injected into this page could read the key
// (docs/risk_assessment.md R-051); the Content-Security-Policy allows no outgoing request.
//
// Nothing is stored: the page does not remember which numbers were printed, so the person
// printing gives the first number. Printing the same number twice makes two sheets for one
// research ID; the second registration is refused by the matching step.
"use strict";

(function () {
  const CONFIG = Object.assign({ liffId: "" }, window.SPIKE_CONFIG || {});
  const MAX_SHEETS = 50;
  const SERIAL_DIGITS = 4;
  const SCHEME = "reg1";
  const KEY_BYTES = 32;
  const IV_BYTES = 12;
  // Dark and light modules are drawn as whole pixels and scaled by CSS without smoothing.
  const MODULE_PIXELS = 8;
  const QUIET_ZONE_MODULES = 2;

  const message = document.getElementById("message");
  const sheets = document.getElementById("sheets");
  const template = document.getElementById("sheet");
  const makeButton = document.getElementById("make");
  const printButton = document.getElementById("print");
  const prefixInput = document.getElementById("prefix");

  function text(id) {
    return document.getElementById(id).value.trim();
  }

  function fromBase64Url(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("not base64url");
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(binary, function (char) {
      return char.charCodeAt(0);
    });
  }

  function toBase64Url(bytes) {
    let binary = "";
    bytes.forEach(function (byte) {
      binary += String.fromCharCode(byte);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  // Reads "#k=<facility>.<key>". The key is imported as non-extractable and for encryption
  // only; the raw bytes are not kept in any variable after this function returns.
  async function loadFacility() {
    const value = new URLSearchParams(location.hash.replace(/^#/, "")).get("k");
    // No key in the address at all: plain mode.
    if (value === null) return { plain: true };
    const dot = value.indexOf(".");
    if (dot < 1) return null;
    const facility = value.slice(0, dot);
    if (!/^[A-Z0-9]{1,6}$/.test(facility)) return null;
    let raw;
    try {
      raw = fromBase64Url(value.slice(dot + 1));
    } catch (error) {
      return null;
    }
    if (raw.length !== KEY_BYTES) return null;
    if (!window.crypto || !crypto.subtle) return null;
    const key = await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt"]);
    return { facility: facility, key: key };
  }

  async function seal(facility, researchId) {
    const encoder = new TextEncoder();
    // A fresh random IV per sheet: the same research ID never yields the same value twice.
    const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
    const sealed = new Uint8Array(
      await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: iv, additionalData: encoder.encode(SCHEME + ":" + facility.facility) },
        facility.key,
        encoder.encode(researchId)
      )
    );
    const joined = new Uint8Array(iv.length + sealed.length);
    joined.set(iv, 0);
    joined.set(sealed, iv.length);
    return facility.facility + "." + toBase64Url(joined);
  }

  function liffUrl(name, value) {
    // index.html reads "s" (sealed) or "rid" + "fac" (plain). The value goes after "#": a query
    // would certainly be sent to LINE's server with the request for the LIFF URL.
    const base = "https://liff.line.me/" + encodeURIComponent(CONFIG.liffId);
    return base + "#" + name + "=" + encodeURIComponent(value);
  }

  function researchId(prefix, serial) {
    // Zero-padded for reading; a longer number is not cut. IDs are plain strings and the
    // number of digits carries no meaning.
    return prefix + "-" + String(serial).padStart(SERIAL_DIGITS, "0");
  }

  function drawQr(canvas, value) {
    const qr = qrcode(0, "M");
    qr.addData(value, "Byte");
    qr.make();
    const count = qr.getModuleCount();
    const size = (count + 2 * QUIET_ZONE_MODULES) * MODULE_PIXELS;
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#000";
    for (let row = 0; row < count; row += 1) {
      for (let col = 0; col < count; col += 1) {
        if (qr.isDark(row, col)) {
          context.fillRect(
            (col + QUIET_ZONE_MODULES) * MODULE_PIXELS,
            (row + QUIET_ZONE_MODULES) * MODULE_PIXELS,
            MODULE_PIXELS,
            MODULE_PIXELS
          );
        }
      }
    }
  }

  function clearSheets() {
    sheets.replaceChildren();
    printButton.disabled = true;
    message.textContent = "";
  }

  function readInputs(facility) {
    // In sealed mode the facility code comes from the link; in plain mode it is typed.
    const prefix = facility.plain ? text("prefix").toUpperCase() : facility.facility;
    if (!/^[A-Z0-9]{1,6}$/.test(prefix)) {
      return { error: "施設の記号は、半角の英数字 1〜6 文字で入力してください。" };
    }
    const start = Number(text("start"));
    const count = Number(text("count"));
    if (!Number.isInteger(start) || start < 1 || start > 999999) {
      return { error: "開始番号は 1 以上の整数で入力してください。" };
    }
    if (!Number.isInteger(count) || count < 1 || count > MAX_SHEETS) {
      return { error: "枚数は 1〜" + MAX_SHEETS + " で入力してください。" };
    }
    return {
      prefix: prefix,
      start: start,
      count: count,
      fields: { study: text("study"), facility: text("facility"), contact: text("contact") },
    };
  }

  async function make(facility) {
    clearSheets();
    const input = readInputs(facility);
    if (input.error) {
      message.textContent = input.error;
      return;
    }
    // Built off-screen first: half-built output must never be shown or printed.
    const built = document.createDocumentFragment();
    try {
      for (let serial = input.start; serial < input.start + input.count; serial += 1) {
        const rid = researchId(input.prefix, serial);
        const sheet = template.content.cloneNode(true);
        const values = Object.assign({ rid: rid }, input.fields);
        // Typed values go in as text, never as markup.
        sheet.querySelectorAll("[data-f]").forEach(function (node) {
          node.textContent = values[node.dataset.f] || "";
        });
        const url = facility.plain
          ? // A plain QR names its facility as "fac"; a sealed value starts with it.
            liffUrl("rid", rid) + "&fac=" + encodeURIComponent(input.prefix)
          : liffUrl("s", await seal(facility, rid));
        drawQr(sheet.querySelector("canvas"), url);
        built.appendChild(sheet);
      }
    } catch (error) {
      message.textContent = "用紙を作れませんでした。";
      return;
    }
    sheets.appendChild(built);
    printButton.disabled = false;
  }

  async function start() {
    if (!CONFIG.liffId) {
      message.textContent = "設定エラー: liffId が未設定です（config.js を確認）。";
      return;
    }
    let facility = null;
    try {
      facility = await loadFacility();
    } catch (error) {
      facility = null;
    }
    if (!facility) {
      message.textContent = "リンクの鍵を読めませんでした。施設用のリンクをそのまま開いているか、https で開いているかを確認してください。";
      return;
    }
    const mode = document.getElementById("mode");
    if (facility.plain) {
      mode.textContent = "QR には研究 ID がそのまま入ります（暗号化なし）。";
      prefixInput.value = "K";
    } else {
      mode.textContent = "QR には、施設の鍵で暗号化した値が入ります。施設の記号はリンクで決まります。";
      // The facility code comes from the link, so it cannot be mistyped.
      prefixInput.value = facility.facility;
      prefixInput.readOnly = true;
    }
    makeButton.disabled = false;
    makeButton.addEventListener("click", function () {
      make(facility);
    });
  }

  printButton.addEventListener("click", function () {
    window.print();
  });
  // Sheets on screen must always match the values in the form.
  document.querySelectorAll(".controls input").forEach(function (node) {
    node.addEventListener("input", clearSheets);
  });
  start();
})();
