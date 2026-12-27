# Vexa's Ledger — Automated Lore-Short Video Factory

Split-workflow vertical video production pipeline (`1080x1920`, `30fps`, `-14 LUFS`) designed around [`SKILL.md`](SKILL.md) and [`LORE_30DAYS.md`](LORE_30DAYS.md). Coding and episode authoring happen locally; full rendering runs automatically on **GitHub Actions**.

## Project Layout

```text
video_factory/
├── .github/workflows/render.yml   # Automated CI renderer + Prerelease uploader
├── assets/
│   ├── bgm/                       # Auto-synthesized ambient/synth beds if missing
│   ├── fonts/                     # Auto-downloaded Montserrat-ExtraBold.ttf
│   └── sfx/                       # Auto-synthesized SFX WAVs if missing
├── build/<episode_id>/            # Intermediate cache & final.mp4 (gitignored)
├── episodes/
│   └── episode_01.json            # Isle 1: The Isle of Silence
├── LORE_30DAYS.md                 # 30-day Season 1 roadmap
├── SKILL.md                       # Production blueprint & locked prompt tokens
├── produce.py                     # End-to-end rendering engine
├── requirements.txt
└── .gitignore
```

## Quick Validation (Local)

```bash
python -m py_compile produce.py
python -m json.tool episodes/episode_01.json > /dev/null
python produce.py episodes/episode_01.json --dry-run
```

`--dry-run` validates schema, `{protagonist}`/`{style}` token expansion, expected assets, and FFmpeg availability without downloading fonts/models, calling APIs, or rendering.

## Rendering on GitHub Actions

1. **Auto-render on push:** Commit and push any new or modified `episodes/*.json` to `main`. The workflow detects changed episode JSON files and renders each one.
2. **Manual render:** Open **Actions → Render Episode Video → Run workflow**, then specify `episode_file` (default: `episodes/episode_01.json`).
3. **Output:** Each render is uploaded as:
   - A GitHub Prerelease tagged `render-<episode_id>` (`build/<episode_id>/final.mp4`, overwritten cleanly on re-render via `--clobber`).
   - A workflow artifact (`rendered-episodes`, retained 14 days).

## Optional Secret: `GEMINI_API_KEY`

- If `GEMINI_API_KEY` is added in **Settings → Secrets and variables → Actions**, `produce.py` uses **Imagen 3 (`imagen-3.0-generate-002`)** for base stills and attempts **Veo 2 (`veo-2.0-generate-001`)** on `render_mode: "video"` scenes (falling back cleanly to FFmpeg motion if unavailable or out of quota).
- Without `GEMINI_API_KEY`, the pipeline automatically falls back to **Pollinations.ai** (`1080x1920`, `nologo=true`) + FFmpeg motion/VFX.
