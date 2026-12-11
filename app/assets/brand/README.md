# ReCut brand files

The logo of the app. Original artwork, hand-written SVG: no font is embedded and no third-party image is used. Since
10 December 2026 it is also the mark on the instrument panels and pages (`P.brand` in `app/ui/panels.js` draws it from the
same path data).

**The mark** is a splice: four waveform bars, cut on a slant, the upper halves slipped up and the lower halves slipped
down, so the record is taken apart along one line and put back together a little out of true. It is a single
colour with no gradient, outline or effect, so it reads in one ink on dark and on light. **The wordmark** is the word
"ReCut" with a capital R and a capital C (e, u and t are lower case), drawn as monoline paths (stroke 9 on an x-height
of 50, capitals 64 high, the height of the t; plain ends), so it does not depend on any font. Until 10 December 2026
the wordmark was all lower case and the logo's box was 377 by 100; with the two capitals it is 402 by 100 (the mark is
unchanged), and every copy of the path data (`P.brand`, `LOGO_SVG` in `app/ui/app.js` and `app/solo/solo.js`, the
inline SVGs in `app/index.html`, `app/solo/303.html` and `app/ui/settings.js`) carries the same five letters.

| File | What it is |
|---|---|
| `recut-mark.svg` | The mark alone, brand pink, transparent ground, 100 x 100 box. For use on a dark ground. |
| `recut-logo.svg` | Mark and wordmark side by side, for a dark ground (same as `recut-logo-dark.svg`). |
| `recut-logo-dark.svg` | Same file under the explicit name: pink mark, light wordmark. |
| `recut-logo-light.svg` | For a light ground: deeper pink mark, near-black wordmark. |
| `favicon.svg` | The mark on a rounded dark square, for browser tabs (works at 16 px). |

| `favicon.ico` | 16, 32 and 48 px, PNG inside (a copy sits at the repository root, where browsers ask for it). |
| `apple-touch-icon.png` | 180 px, full-bleed square (iOS rounds it). |
| `icon-192.png`, `icon-512.png`, `icon-maskable-512.png` | Web app icons; the maskable one keeps the mark inside the 80 % safe circle. |
| `site.webmanifest` | Name ReCut, colours read from `app/ui/theme.css`, the three icons above. |
| `social-preview.png` | 1280 by 640, the logo and one line, for the repository and the site's Open Graph image. |

`app/build/make-brand-files.js` regenerates every raster and container file above, and for the desktop builds `app/build/icon.png` (1024), `icon.ico` (16 to 256), `icon.icns` (PNG entries icp4 to ic14) and `icons/<N>x<N>.png` (Linux), all from the same path data as `recut-mark.svg`: `node app/build/make-brand-files.js`. The older `make-icon.js` draws only `icon.png`, with a slightly different mark size.

## Colours

| Use | Value | Where it comes from |
|---|---|---|
| Mark on dark | `#ff5fa2` | `--brand` in `app/ui/theme.css` |
| Mark on light | `#e0147a` | deeper pink, so the mark holds against a light page |
| Wordmark on dark | `#d8d8e6` | `--fg` |
| Wordmark on light | `#15151e` | `--panel` |
| Ground (favicon and icon) | `#0b0b10` | `--bg` |

One-colour use (a stamp, a fax, a single-ink print): open `recut-mark.svg` or the logo and set every `fill` and
`stroke` to the one ink; nothing depends on a second colour.

## Clear space and size

- Clear space: half the mark's width on every side of the mark or of the logo (the width of two bars).
- Smallest size: the mark 16 px high (at 16 px the slant reads as a notch in the bars, at 32 px as a clean cut);
  the logo (mark and wordmark) 28 px high, below which the wordmark's strokes go soft. Below 28 px use the mark alone.
- Do not stretch, rotate, add a shadow, or set the wordmark in another font.

## Review

Renders of every file at 16, 32, 64 and 512 px on a dark and a light ground were made in headless Chromium and kept in
`tools/out/logo/` (git-ignored), and the app icon in `app/build/icon.png`.
