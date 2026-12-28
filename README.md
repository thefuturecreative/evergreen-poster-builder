# Evergreen Reflective Poster Builder

A web page where educators write their reflections, choose a style, add an image, and download a print-ready PDF poster. It runs entirely in the browser: no accounts, no server, no build step. Writing and images are never uploaded.

## Put it online with GitHub Pages

1. On GitHub, create a new repository.
2. Choose **Add file → Upload files** and drag in `index.html`, `README.md`, and the `assets`, `css`, `js` and `tests` folders. Commit.
3. Add one more file with **Add file → Create new file**, name it `.nojekyll`, leave it empty, and commit.
4. Open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, then branch **main**, folder **/ (root)**. Save.
5. After a minute or two the page shows your address, usually `https://YOUR-NAME.github.io/REPOSITORY-NAME/`. Share that link.

Later edits go live automatically a minute or two after you commit them.

The reference poster image does not need to be uploaded. `.gitignore` leaves it out if you use Git on your computer.

## Try it on your computer

Browsers block fonts when a page is opened by double-clicking, so run a small local server from this folder:

```bash
python3 -m http.server 8123
```

Then open <http://localhost:8123>.

## Make changes

Most edits happen in **`js/config.js`**.

| To change | Edit |
| --- | --- |
| Default section headings | `DEFAULTS` in `js/config.js` |
| Grey prompts in the preview | `PROMPTS` in `js/config.js` |
| Suggested lengths | `FIELDS` in `js/config.js` |
| 500-character limit | `MAX_CHARS` in `js/config.js` |
| Colors | `PALETTES` in `js/config.js`. Keep `main` dark enough to read on white. |
| Whether an image is required | `REQUIRE_IMAGE` in `js/config.js` |
| Questions and guidance in the form | `index.html` |
| Workshop name and date | top of `index.html` |
| Look of the web page (not the poster) | `css/style.css` |
| Poster composition and spacing | `js/layout.js` |
| Pineapple, icons, brush strokes | `js/shapes.js` |

To swap a font, put a static `.ttf` file (not a variable font) in `assets/fonts` and change its `file` name in `js/config.js`.

After changing the layout, fonts or colors, open <http://localhost:8123/tests/>. It checks over 2,000 combinations for overflow, overlaps, safe margins, contrast and PDF size, and takes about 15 seconds.

## How it works

`js/layout.js` turns the form into one list of drawing instructions. `js/render-svg.js` draws that list on screen and `js/render-pdf.js` draws the same list in the PDF, which is why they match. Type size adjusts to the amount of writing.

- **PDF:** one page, exactly 24 × 36 in or 36 × 48 in, live text, embedded fonts, vector graphics, all content at least 1 inch from the edge.
- **Images:** JPGs go into the PDF untouched. PNGs over 6 megapixels, and WebP, GIF, HEIC or CMYK files, are converted to high-quality JPG at the same pixel size. Images are never enlarged to fake resolution.
- **Drafts:** work is remembered in the browser on that device until **Reset poster** is used. On a shared computer, reset when finished.

## Printing

Print at **100% / Actual size**, not "Fit to page". An image printed 18 inches wide needs 5,400 pixels across to reach 300 DPI. A letter-size drawing scanned at 600 DPI has enough.

## Credits

Montserrat, Lora, Caveat and Source Sans 3 are used under the SIL Open Font License (in `assets/fonts`). pdf-lib and fontkit are MIT licensed (in `assets/vendor`).
