# Vexa's Ledger — In This Town 3D Animation Factory V2.1

Code-driven, vertical 3D animation production using Three.js, React Three Fiber, and Remotion. Episode 1 adapts **Isle 1: The Isle of Silence** from [LORE_30DAYS.md](LORE_30DAYS.md).

## Stack and output

- Portrait 1080×1920, 30 fps, blocky-anime cel shading.
- `THREE.MeshToonMaterial` with a 3-step nearest-filtered gradient and clean Drei outlines.
- Per-shot 3D camera orbits, clean Drei outlines, articulated anime rigs, shadow-casting lighting, and a layered bell-tower town.
- Preview keyframes derive active subtitle words from the shot narration when Whisper timings are not available.
- Deterministic frame animation; no R3F `useFrame()`.
- H.264 (`libx264`, `yuv420p`) video and AAC 192 kbit/s audio, mastered to -14 LUFS / -1.5 dBTP.
- CC0 sound effects and CC0 anime music loops are committed under `public/audio/`; Montserrat ExtraBold is redistributed under SIL OFL. See [CREDITS.md](CREDITS.md).

## Local setup

```bash
npm ci
npm run fetch:assets
npx tsc --noEmit
npx tsx scripts/verify-episode.ts episodes/episode_01.json
```

For a full render, install Python 3.11+, FFmpeg, and the requirements in `scripts/requirements.txt`. Optional `FISH_AUDIO_API_KEY` (with `FISH_AUDIO_VOICE_ID`) and `ELEVENLABS_API_KEY` are read from the environment; `edge-tts` and then Kokoro provide the fallback chain. Voiceover and render outputs are generated under the git-ignored `build/` directory.

The separate V4 audio tool uses `GEMINI_API_KEY`, `FISH_AUDIO_API_KEY`, and `ELEVENLABS_API_KEY` in provider order `gemini,fish,elevenlabs` by default. Choose a different order with `TTS_PROVIDERS`; `python scripts/generate_audio_v4.py --audition-providers` creates short provider clips under `out/vo_audition_api/`. Kokoro is only used by this tool when `--allow-local-fallback` is explicitly supplied.

## GitHub Actions

- `preview.yml` runs for pushes to `main` and manual dispatch, checks the episode, and uploads six key frames as the `preview-ep01` workflow artifact.
- `render.yml` is manually dispatched with an `episode_file`, generates voiceover and word timestamps, renders four parallel frame chunks, masters the final video, and uploads `render-<episode_id>` as a workflow artifact.
- `audition-tts.yml` is manually dispatched with an optional comma-separated provider list and uploads successful audition WAVs as a seven-day artifact.
- Preview and render artifacts expire after 14 days; TTS auditions expire after seven days. **Rendered videos and contact sheets are never published as GitHub Releases.**

Configure `GEMINI_API_KEY`, `FISH_AUDIO_API_KEY`, and `ELEVENLABS_API_KEY` as GitHub Actions Secrets. Supported Actions Variables are `TTS_PROVIDERS`, `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE`, `FISH_AUDIO_VOICE_ID`, `FISH_AUDIO_MODEL`, `ELEVENLABS_VOICE_ID`, and `ELEVENLABS_MODEL_ID`. Fish and ElevenLabs need their voice ID variables; models default to `gemini-3.8-flash-tts`, `s3-pro`, and `eleven_multilingual_v2`, respectively. Never commit `.env` files, private keys, or credentials.
