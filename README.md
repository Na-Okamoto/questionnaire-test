# questionnaire-test

Static page for a feasibility check of LINE registration through LIFF. Served by GitHub Pages. Not production code. Everything here is public; no secret belongs in this repository.

* `index.html`: LIFF page. Obtains an ID token from LINE and opens the Google Form with the token prefilled. If the URL carries `rid` (after `?` or `#`), it is prefilled as well; a sealed value `s` from a printed sheet is passed on unopened into the same form item.
* `staff.html` + `staff.js`: staff screen. Turns a research ID into a QR code of the LIFF URL, in the browser only; its Content-Security-Policy forbids any request after the page's own files load. The QR is unsigned and does not expire. Use synthetic IDs only.
* `sheets.html` + `sheets.js`: sheet maker. Prints registration sheets for a run of research IDs (facility prefix + serial number): the participant's copy with the QR above the middle perforation of an A4 sheet, the facility's stub below. Opened plainly, the QR is the staff screen's URL (unsigned, carries the research ID). Opened through a facility's link, `sheets.html#k=<facility>.<key>` (the fragment is not sent to this host), the QR carries the research ID sealed with that key (AES-256-GCM) instead, so LINE and this host see an opaque value and a QR built from a guessed serial number is refused when registrations are matched. The screen says which of the two it is doing; a link with a malformed key is an error, not a fall back to the plain form. Works in the browser only, under the same Content-Security-Policy as the staff screen, and stores nothing, so the first number is typed each time. Keys and links are made outside this repository and never belong in it. Use synthetic IDs only.
* `vendor/qrcode.js`: `qrcode-generator` 1.4.4 (Kazuhiko Arase, MIT), copied unchanged from the npm package so that the staff screen needs no CDN. SHA-256 `18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780`.
* `config.js`: settings read by both pages.

## config.js

```js
window.SPIKE_CONFIG = {
  // LIFF ID issued in the LINE Developers console.
  liffId: "",
  // Google Form "viewform" URL. Empty = check mode: index.html only shows what it obtained.
  formUrl: "",
  // Prefill parameter name ("entry.<number>") of the form item that receives the ID token.
  tokenEntry: "",
  // Prefill parameter name of the form item that receives the research ID carried by a
  // staff QR. Empty = the ID is not passed on.
  codeEntry: "",
  // Prefill parameter name of the form item that receives the facility code: "fac" of a
  // plain QR, or the part before "." of a sealed value. Empty = the facility is not passed on.
  facilityEntry: "",
};
```

For a first-time scan to offer adding the official account as a friend, set the LIFF app's add-friend option in the LINE Developers console.
