# Speaker Decks — Career Growth 2026

External speaker and partner slide decks served alongside the main presentation via `site/decks/`.
`manifest.json` is the single source of truth used by both the stage launcher (`build/decks.js`) and Show Studio (`build/admin/studio-decks.js`).

## Folders & Status

| Order | Slot | Speaker | Folder | Status |
|---|---|---|---|---|
| 1 | Speaker 1 | Isaeus “Asi” B. Guiang | `01-asi-guiang/` | Slides to follow |
| 2 | Partner · Elevate | Jeiren Mondejar | `00-elevate-jeiren/` | Slides to follow |
| 3 | Speaker 2 | Rhegine “Rheg” Santos | `02-rheg-santos/` | Ready · 12 slides (HTML + WebP + original download) |
| 4 | Speaker 3 | Carl Michael S. Alarcon | `03-carl-alarcon/` | Own slides (optional backup folder) |
| 5 | Speaker 4 | Antonilo DC. Mauricio | `04-anton-mauricio/` | Slides WIP (can stay until 5:00 PM) |
| 6 | Speaker 5 | John Dustin D. Santos, MIT | `05-dustin-santos/` | No slides |

## Replacing a Placeholder with a Real Deck

1. **Drop the source file** into the speaker's folder (`speaker-decks/<folder>/`).
   - **HTML deck**: keep the original `.html` untouched as the download copy, then split out external `deck.css`, `deck.js` (with `Escape` posting `{ type: 'cg-deck-close' }` to `window.parent`), and optimized images under `assets/`. Serve `index.html` with a strict CSP meta tag and zero external Google Fonts links.
   - **PDF deck**: save the PDF (e.g., `Talk-Title.pdf`) in the folder and replace `index.html` with a clean viewer embedding `./Talk-Title.pdf`, or point `download` to it and set `viewer` accordingly.
   - **PPTX deck**: keep the `.pptx` as the download copy and export a PDF or HTML viewer version for browser projection (browsers cannot render `.pptx` natively).
2. **Update `speaker-decks/manifest.json`**:
   - Set `"status": "ready"`
   - Update `"statusLabel"` (e.g., `"Ready · 24 slides"`), `"note"`, `"slideCount"`, and `"originalFormat"`
   - Set `"download": "decks/<folder>/<filename>"` and `"downloadName": "<filename>"`
3. **Rebuild the site**:
   ```bash
   .venv/bin/python build/build.py
   ```
   `build.py` copies `speaker-decks/` into `site/decks/` without adding slides to the main 91-slide program order.

## Privacy Note

Keep private contact details, messaging handles, and personal notes out of `speaker-decks/`.
