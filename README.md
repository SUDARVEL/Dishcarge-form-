# Discharge summary maker

Turns one patient's case sheet pages into a discharge summary in Word and PDF. It is one file, `dist/index.html`. It works with no internet: nothing is sent anywhere, and the page blocks all network requests.

**Now ready: Phase 1.** Open photos, PDF or zip, type the summary, check yellow items, download both files. The app does not read photos, and it does not save patients yet.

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
