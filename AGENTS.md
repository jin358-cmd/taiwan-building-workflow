# AGENTS.md

## Cursor Cloud specific instructions

This repository is a fully static website (plain HTML/CSS/JS, no build step, no
dependencies, no lint/test tooling). It is published via GitHub Pages; see
`README.md` for the product overview.

### Running it locally

- The page uses `fetch()` to load `data/*.json` and `data/*.csv`, so it MUST be
  served over HTTP — opening `index.html` via `file://` will fail with
  "資料讀取失敗" (data load failed).
- Serve the repo root with any static server, e.g. `python3 -m http.server 8000`
  (Python 3 is preinstalled), then open `http://localhost:8000/index.html`.
- Some `data/` filenames are Traditional Chinese (e.g. `關卡清單.json`); keep the
  filenames and their references in `assets/app.js` byte-for-byte in sync.

### Notes

- There is nothing to install, build, lint, or test. "Development mode" is simply
  serving the static files.
- Interactive state (gate progress, conflict checks) is stored in the browser's
  `localStorage` (keys `nbw-gates-v1`, `nbw-conflicts-v1`); clearing site data
  resets progress.
