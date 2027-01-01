# 42

A collection of notes, concepts, and things I'm learning along the way.

Built to document what I learn, understand things better, and share knowledge — styled as a cozy, quirky zine-like notebook with zero build step.

## Features
- **Board, Index & Constellation views** — masonry cards with washi tape on pinned notes, compact index list, and an interactive canvas graph linking notes via `#tags` and `[[wiki-links]]`.
- **Quick capture & in-browser editing** — scribble thoughts directly in the browser, saved locally and exportable as `.md` files (with frontmatter) ready to drop into `notes/`.
- **Curiosity stamps, paper swatches & Desk Lamp mode** — rubber-stamp moods, soft zine colors, instant search, random note shuffle, and a daily curiosity streak.
- **Zero build step** — pure HTML, CSS, and ES modules. Works directly on GitHub Pages.

## Running locally
Because notes are fetched from `notes/manifest.json`, serve the folder over HTTP:

```bash
python -m http.server 4242
```

Then open `http://localhost:4242`.

## Adding a repo note
1. Drop a Markdown file in `notes/` (e.g., `notes/my-topic.md`).
2. Add an entry to [notes/manifest.json](notes/manifest.json).

(Or draft it right in the browser UI and hit **↓ .md** to download it.)

More to come.
