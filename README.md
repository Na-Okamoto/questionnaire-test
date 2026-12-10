# questionnaire-test

Static page for a feasibility check of LINE registration through LIFF. Served by GitHub Pages. Not production code. Everything here is public; no secret belongs in this repository.

* `index.html`: LIFF page. Obtains an ID token from LINE and opens the Google Form with the token prefilled. If the URL carries `rid` (after `?` or `#`), it is prefilled as well.
* `staff.html` + `staff.js`: staff screen. Turns a research ID into a QR code of the LIFF URL, in the browser only; its Content-Security-Policy forbids any request after the page's own files load. The QR is unsigned and does not expire. Use synthetic IDs only.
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
};
```

For a first-time scan to offer adding the official account as a friend, set the LIFF app's add-friend option in the LINE Developers console.
