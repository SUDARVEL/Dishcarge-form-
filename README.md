# Discharge summary maker

Turns one patient's case sheet pages into a discharge summary in Word and PDF. It is one file, `dist/index.html`. It works with no internet: nothing is sent anywhere, and the page blocks all network requests.

**Now ready:** add the pages, add one old summary in Word as the reference template, and press "Make the summary". The app reads printed pages and fills a draft. Everything it reads is yellow until a person confirms it. It cannot read handwriting, it never fills medicines to take at home, and it does not save patients yet.

Each number, name and hospital medicine is read three times. When the readings do not agree, the app writes "unclear" instead of a guess. The text reader is Tesseract (Apache 2.0 licence), packed inside the page.

`src/store/lists.js`, `src/editor/grid-paste.js` and the phrase, template and drug lists in `src/data/` are the start of the next step and are not used yet.

Use made-up patients only in tests, screenshots and the test link. Keep your own photos in `private/`, which is never committed.

## Commands

| Command | What it does |
|---|---|
| `npm ci` | Install (Node 22.12 or newer) |
| `npm run build` | Make `dist/index.html`. Double click it to open. |
| `npm test` | Logic tests |
| `npm run test:flow` | Whole flow from the built file, with the network blocked. Build first. Run `npx playwright install chromium` once. |

To run the whole flow in your own Chrome or Edge, set `BROWSER=chrome` or `BROWSER=msedge`.

## Test link

Each push to `main` runs all tests, then puts the same file on GitHub Pages. That copy shows a "made-up patients only" line at the top.

## How it is built

`src/layout.js` turns the record into one list of blocks. The screen, Word and PDF all draw from that list. Text in `[square brackets]` is yellow and keeps the DRAFT line on every page.
