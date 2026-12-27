---
name: in-this-town-3d-factory
description: Build deterministic, blocky-anime 3D vertical episodes for Vexa's Ledger with Three.js, React Three Fiber, and Remotion.
---

# In This Town 3D Animation Factory V2.1

## Architecture

- Episodes are typed JSON shot lists rendered by Remotion at 1080x1920 and 30 fps.
- Three.js and React Three Fiber draw reusable cel-shaded characters, locations, camera moves, and VFX in `src/3d/`.
- Every animation is a pure function of Remotion's `useCurrentFrame()` and `spring()`. Never use R3F `useFrame()`, wall-clock time, random values, or nondeterministic simulation.
- Rendered video is H.264 / yuv420p with AAC 192 kbit/s audio. Python scripts generate voiceover, word timestamps, and a two-pass mastered final mix.
- Public audio and font assets live in `public/`; audio effects and selected music loops are CC0. Credentials are read only from environment variables or GitHub Secrets.

## Episode shot-list schema

Each `episodes/*.json` is an `episode_version: 2` object with `episode_id`, `series`, `title`, `format`, `music`, `shots`, and exactly three `social_captions`.

`format` fixes width `1080`, height `1920`, fps `30`, codec `libx264`, pixel format `yuv420p`, audio codec `aac`, audio bitrate `192k`, loudness `-14 LUFS`, and true peak `-1.5 dBTP`.

Each shot has a unique increasing integer `id`, `duration_frames` (24–180), `location` (`sky_bridge` or `bell_tower_square`), `camera` (`aerial_dive`, `push_in`, `impact_shake`, `whip_pan`, or `orbit`), `camera_angle` (`three_quarter`, `low_angle`, `high_aerial`, `over_shoulder`, or `dutch_tilt`), `camera_focus`, `cast`, `action`, `vo`, `pause_after_ms` (0–3000), `keywords`, `bgm`, `sfx`, and `vfx`. Cast entries use the reusable ids `vexa`, `kael`, `bell_ringer`, and `npc` and a supported expression. SFX entries specify a known CC0 asset, frame offset, and dB level. Every `keywords` entry must appear in that shot's VO, so subtitle timing and the narration stay coupled.

## Composition and motion rules

- Preserve the portrait 9:16 composition. Keep faces and action in the upper/middle frame and reserve the universal subtitle safe rectangle `x=120..780, y=1080..1240`.
- Use `THREE.MeshToonMaterial` with a three-step `DataTexture` gradient and `NearestFilter`. Main silhouettes use Drei `<Outlines thickness={0.03} color="#111111" />` for clean crease-free edges.
- Every shot declares a camera angle and focus. Use real 3D camera orbits for three-quarter, low, high-aerial, over-shoulder, and Dutch-tilt framings; never use a flat frontal view. Keep character heads inside frame.
- Character rigs are reusable components, not per-shot baked geometry. Keep Vexa's silver-indigo bob, twin brass gear-pins, charcoal cloak with amber trim, right cyan rune glove, and brass compass satchel consistent.
- Light the town with a 45-degree shadow-casting key light, soft fill, gradient sky dome, and distance fog. Ground characters on a shadow-receiving cobbled street; include layered houses, lanterns, bridge rails, and small background townsfolk.
- Fit each narrated clip and its `pause_after_ms` inside its shot duration, padding the segment to an exact frame boundary so Whisper word times do not drift across cuts.
- Camera shots must move: retain subtle deterministic drift even after a named camera move finishes; never leave the camera fully still for four consecutive frames. Impact shake lasts exactly seven frames.
- Render exactly one subtitle word at a time, Montserrat ExtraBold 92 px, white with an 8 px black stroke and an 80 ms pop-in.
- When preview word timestamps are absent, derive temporary word events from each shot's narration so contact-sheet keyframes show safe-zone subtitle styling.
- Fail fast on invalid episode data, unsupported enum values, absent referenced assets, missing font, unavailable renderer dependencies, or failed external commands. Never synthesize placeholder audio.

## GitHub Actions

`preview.yml` verifies the episode, renders six representative still frames with Chromium `--gl=swangle`, combines them into a contact sheet, and uploads `preview-ep01` with `actions/upload-artifact@v4` for 14 days.

`render.yml` verifies and generates VO/word timings, renders four parallel Remotion frame chunks with `--gl=swangle`, concatenates and masters them to `-14 LUFS` / `-1.5 dBTP`, and uploads `render-<episode_id>` with `actions/upload-artifact@v4` for 14 days. Render outputs must never be uploaded to GitHub Releases.

Configure optional `FISH_AUDIO_API_KEY`, `FISH_AUDIO_VOICE_ID`, `ELEVENLABS_API_KEY`, and `ELEVENLABS_VOICE_ID` as Actions secrets. No key is stored in source or passed as a command-line argument.
