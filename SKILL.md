# SKILL.md — Automated Lore-Short Video Factory (`agy`)

> **Final Production Blueprint** reverse-engineered from `@laiat0` (5 posts, 23.2K followers, 104K–1.3M views: Town 1 Ninja `1.3M`, Town 3 Paintball `432K`, Arena `193K`).

---

# 1. Universe Lore & World-Building Bible (Oprek Total)

## Core Premise & World Rules
- **The "World-Rule" Engine:** Floating-world anthology where every location obeys one absolute, visible law (*"In this world, I travel from [X] to [X] and test each [X]'s law"*).
- **Instant Visual Hierarchy:** Power rank is readable in `<3s` without exposition (e.g., smaller shadow = stronger ninja; paint color = team allegiance).
- **The Forbidden Clause:** Every episode centers on one unbroken rule or undefeated boss that the protagonist intentionally triggers.
- **Persistent Collection Economy:** Beating an island's boss binds their **Warden Seal** to the protagonist's belt (mirrors Shadow recruitment: Ep 1 -> Ep 2 -> Ep 3).
- **Inter-Location Risk Arenas:** Optional bridges/arenas between locations. Win = steal 1 power; Lose = forfeit 1 collected Seal.

## Character Archetypes & Dynamics
- **Protagonist (`Vexa` — The Clause-Breaker):** Deadpan, witty outsider who defeats stronger bosses via rule loopholes rather than brute force.
- **Apex Running-Gag Mentor (`Old Man Kael`):** Harmless-looking street sweeper with a bamboo broom who casually outclasses elites (mirrors OP Tea Grandma).
- **Bound Warden Seals:** Silent spirit companions with one distinct mechanical quirk.
- **NPC Triad:** 3 everyday archetypes (Baker, Blacksmith, Elder) cut in rapid 1-second beats to establish the island's rule fast.

## Episode Serialization & Cliffhanger Engine
- **Macro Arc:** `Isle 1 (Gain Seal #1)` -> `Isle 2 (Gain Seal #2)` -> `Isle 3 (Gain Seal #3)` -> `Toll Bridge #1 (Arena loss + comment poll)` -> `Season Finale`.
- **3 Proven Cliffhanger Formulas:**
  1. *Uncanny Anomaly (1.3M):* Victory sign-off (*"Law broken. Next island."*) undercut by a 3-second supernatural glitch.
  2. *Delayed Trap (432K):* Friendly farewell hides a secret mark on the protagonist's back.
  3. *Loss + Audience Agency (193K):* Losing a favorite Seal + *"Next time, you decide"* + *"I need to get stronger."*

## Original Brand & Lore Adaptation (`Vexa's Ledger`)
- **Account / IP:** **Vexa's Ledger** (`@vexasledger`)
- **Setting:** **The Charter Isles** — sky-islands bound by magical Charter Laws.
- **Locked Character Bible (`VEXA`):** Stylized 3D blocky-anime young female traveler, short silver-indigo bob hair with twin brass gear-pins, cropped charcoal courier cloak with amber trim, glowing cyan rune-gauntlet on right hand, brass compass satchel, sharp amber eyes, smug half-smile.
- **5-Episode Season 1 Roadmap:**
  1. **Isle 1 — Isle of Silence:** Speak above a whisper and the *Bell-Ringer* steals your voice until dawn. Reward: *Echo Bell Seal*. Cliffhanger: The Seal rings on its own.
  2. **Isle 2 — Isle of Heavy Lies:** Every lie multiplies your weight 10x. Boss: *Scale-Keeper*. Cliffhanger: Old Man Kael sweeps a 10-ton boulder effortlessly.
  3. **Isle 3 — Isle of Mirror Tag:** Step on a reflection to swap bodies. Boss: *Glassmaker*. Cliffhanger: Vexa's reflection blinks late.
  4. **Toll Bridge #1 (Arena):** Wager 1 Seal vs. Old Man Kael. Comment-bait: *"Next bridge, cross or pay?"* Vexa loses Seal #2.
  5. **Ep 5 — The Lawless Hub (Finale):** Stolen Seals rebel; Kael reveals who authored the Charter Laws.

---

# 2. Forensic Viral & Retention Mechanics

## 0:00–0:03 Hook Anatomy
- **Verbal Hook:** Exact franchise cadence (*"In this world, I travel from island to island and test each island's law."*).
- **Visual Hook:** Wide travel path -> rapid aerial dive into the island with anime speed lines (or *in media res* impact slam for Arena episodes).
- **Audio Hook:** Sharp `whoosh_fast` at `0.0s` + upbeat synth-rock beat by `1.2s`.

## Pacing & Retention Curve
- **Speaking Rate:** `135–155 WPM` during narration; `0 WPM` during `1.5–3.0s` SFX-driven combat bursts.
- **Cut Duration:** `0.8–1.5s` for NPC triads and combat; `1.8–2.8s` for rule setup and climax reveals.
- **Pattern Interrupts (Every 3–5s):** Rapid 3-character montage, radial speed lines, hard BGM silence (`0.35s`) before a twist, and dynamic camera shakes on hits.
- **Structure Timing:** Setup (`0–25%`) -> Escalation (`25–60%`) -> Loophole Climax (`60–85%`) -> Victory + 3s Cliffhanger (`85–100%`).

## Caption & Comment-Bait Engineering
- **Winning Caption Pattern:** Repeat spoken hook verbatim + episode rule + 1 emoji + episode number (`Isle 1`) + 5 focused hashtags.
- **Comment Triggers:** Direct choice (*"Next time, you decide"*), unexplained visual anomaly in the last 2 seconds, and casual/imperfect human phrasing.
- **Hashtag Cluster:** `#anime #animation #3danimation #worldbuilding #shortstory` (swap `#animefights` on Arena episodes).

---

# 3. Audio-Visual, VFX, SFX & Voiceover Replication Spec

## Art Style & Locked Prompt Tokens
- **Canvas:** `1080x1920` (`9:16`). Keep faces/action in `Y = 20%–65%`; reserve `Y = 70%–82%` for captions.
- **Master Style Token:** `stylized 3D blocky-anime cel-shaded aesthetic, clean low-poly geometry, expressive 2D anime eyes on 3D stylized heads, vibrant warm sunlit pastel palette, soft golden-hour rim lighting, Roblox-meets-Nintendo 3D render, 9:16 vertical, no text, no watermark`
- **Protagonist Token:** `Vexa, stylized 3D blocky-anime young female traveler, short silver-indigo bob hair with twin brass gear-pins, cropped charcoal courier cloak with amber trim, glowing cyan rune-gauntlet on right hand, brass compass satchel, sharp amber eyes`

## Animation & VFX Rules
- **Hybrid Motion Spec (Reference-Accurate):**
  - `render_mode: "video"` (Hero action scenes): Generate 3D motion clip via `veo-2.0-generate-001` (image-to-video from the scene's base still) for fluid anime combat.
  - `render_mode: "still"` (Setup/triad scenes): `zoom_in` (`1.0x -> 1.08x`), `zoom_punch` (`1.15x` snap), `shake` (`±12px` damped), `pan_left`, plus `0.10s` whip-pan transitions.
- **Subtitle Styling (Exact Reference Match):**
  - 1 word per frame via word-level Whisper timestamps.
  - Font: `Montserrat-ExtraBold.ttf`, `92px`, `#FFFFFF` fill, `8px` `#000000` stroke, subtle drop shadow, centered at `Y = 74%` (`MarginV=480`), `80ms` pop-in scale (`85% -> 108% -> 100%`).

## Voiceover (VO) & Sound Design
- **Language & Delivery:** US English, confident, deadpan-witty young female narrator.
- **TTS Stack:** Primary `edge-tts` (`en-US-JennyNeural`, rate `+8%`, pitch `+2Hz`) -> Fallback `kokoro-tts` (`af_bella`, speed `1.08`).
- **BGM & Mixing:** Final loudness `-14 LUFS`. VO `-3 dB`; BGM `-18 dB` base, sidechain-ducked to `-24 dB` under VO, swelling to `-10 dB` during action gaps.
- **SFX Dictionary:** `whoosh_fast` (`-8 dB`), `impact_heavy` (`-3 dB`), `bell_chime` (`-4 dB`), `riser_tension` (`-8 dB`), `bass_drop` (`-3 dB`).

---

# 4. Automated Production Pipeline Spec for `agy`

## Project Layout
```text
video_factory/
├── produce.py
├── episodes/episode_01.json
├── assets/
│   ├── sfx/    # auto-synthesized via FFmpeg if missing
│   ├── bgm/    # auto-synthesized ambient bed if missing
│   └── fonts/Montserrat-ExtraBold.ttf
└── build/<episode_id>/
    ├── scenes/ # cached scene_XX.png / scene_XX.mp4
    ├── vo/     # per-scene wav + master_vo.wav + subs.ass
    └── final.mp4
```

## Pipeline Execution Steps (`produce.py`)
1. **Load & Expand Tokens:** Parse JSON, substitute `{protagonist}` and `{style}` into every `image_prompt`.
2. **Ensure Placeholder Audio:** If any file in `assets/sfx/` or `assets/bgm/` is missing, generate a clean FFmpeg synth placeholder so test renders never crash.
3. **Synthesize VO:** Run `edge-tts` per scene; on network/API failure, fallback to `kokoro-tts`. Append `pause_after_ms` silence, concat into `master_vo.wav`, and log exact scene durations.
4. **Word-Level Subtitles:** Run `faster-whisper` (`base.en`, `word_timestamps=True`) on `master_vo.wav` and export `subs.ass` with single-word pop-in animation.
5. **Tiered Visual Generation:**
   - Check local cache `build/<ep>/scenes/scene_XX.(mp4|png)` first.
   - **Tier 1 (`GEMINI_API_KEY` set):** Generate base still via `imagen-3.0-generate-002` (`9:16`). If `render_mode == "video"`, animate it via `veo-2.0-generate-001`.
   - **Tier 2 (Free Fallback):** Pollinations.ai (`1080x1920`, `nologo=true`) -> apply FFmpeg `zoompan`/`crop` motion matching the scene's `motion` tag.
6. **Composite & Master Mix (`FFmpeg`):**
   - Trim/loop each scene clip to exact VO duration, apply VFX (`dark_vignette`, `impact_flash`, `speed_lines`), concat clips.
   - Delay SFX with `adelay`, duck BGM under VO via `sidechaincompress`, burn `subs.ass`, normalize via `loudnorm=I=-14:TP=-1.5:LRA=11`, encode `libx264 -pix_fmt yuv420p -crf 18 -c:a aac -b:a 192k`.

## Core CLI Reference (`produce.py`)
```python
import os, json, asyncio, subprocess, urllib.parse, urllib.request
from pathlib import Path
import edge_tts
from faster_whisper import WhisperModel

async def synth_vo(text: str, out_wav: Path, cfg: dict):
    try:
        comm = edge_tts.Communicate(text, voice=cfg["voice"], rate=cfg["rate"], pitch=cfg["pitch"])
        tmp_mp3 = out_wav.with_suffix(".mp3")
        await comm.save(str(tmp_mp3))
        subprocess.run(["ffmpeg", "-y", "-i", str(tmp_mp3), "-ar", "44100", "-ac", "1", str(out_wav)], check=True)
    except Exception:
        from kokoro import KPipeline
        import soundfile as sf
        pipe = KPipeline(lang_code="a")
        audio = next(pipe(text, voice="af_bella", speed=1.08))[2]
        sf.write(str(out_wav), audio, 24000)

def generate_visual(scene: dict, prompt: str, out_dir: Path):
    img_path = out_dir / f"scene_{scene['scene_id']:02d}.png"
    vid_path = out_dir / f"scene_{scene['scene_id']:02d}.mp4"
    api_key = os.getenv("GEMINI_API_KEY")

    if not img_path.exists():
        if api_key:
            try:
                from google import genai
                client = genai.Client(api_key=api_key)
                res = client.models.generate_images(
                    model="imagen-3.0-generate-002",
                    prompt=prompt,
                    config={"number_of_images": 1, "aspect_ratio": "9:16"}
                )
                res.generated_images[0].image.save(img_path)
            except Exception:
                pass
        if not img_path.exists():
            url = f"https://image.pollinations.ai/prompt/{urllib.parse.quote(prompt)}?width=1080&height=1920&nologo=true&seed={scene['scene_id']*42}"
            urllib.request.urlretrieve(url, img_path)

    if scene.get("render_mode") == "video" and api_key and not vid_path.exists():
        # Optional Veo image-to-video hook; falls back cleanly to FFmpeg motion if skipped/unavailable
        pass
    return vid_path if vid_path.exists() else img_path
```

---

# 5. Ready-to-Render Episode #1 (`episode_01.json`)

```json
{
  "episode_id": "ep01_isle_of_silence",
  "series": "Vexa's Ledger",
  "title": "Isle 1: The Isle of Silence",
  "format": {
    "resolution": "1080x1920",
    "fps": 30,
    "target_lufs": -14
  },
  "voiceover_config": {
    "provider": "edge-tts",
    "fallback": "kokoro-tts",
    "voice": "en-US-JennyNeural",
    "rate": "+8%",
    "pitch": "+2Hz"
  },
  "locked_tokens": {
    "style": "stylized 3D blocky-anime cel-shaded aesthetic, clean low-poly geometry, expressive 2D anime eyes on 3D stylized heads, vibrant warm sunlit pastel palette, soft golden-hour rim lighting, Roblox-meets-Nintendo 3D render, 9:16 vertical, no text, no watermark",
    "protagonist": "Vexa, stylized 3D blocky-anime young female traveler, short silver-indigo bob hair with twin brass gear-pins, cropped charcoal courier cloak with amber trim, glowing cyan rune-gauntlet on right hand, brass compass satchel, sharp amber eyes"
  },
  "bgm_tracks": [
    { "id": "intro_funk", "file": "assets/bgm/upbeat_intro.mp3", "start_scene": 1, "end_scene": 6, "base_db": -18 },
    { "id": "battle_synth", "file": "assets/bgm/battle_loop.mp3", "start_scene": 7, "end_scene": 10, "base_db": -16 },
    { "id": "eerie_outro", "file": "assets/bgm/eerie_outro.mp3", "start_scene": 11, "end_scene": 12, "base_db": -15 }
  ],
  "scenes": [
    {
      "scene_id": 1,
      "render_mode": "still",
      "vo_text": "In this world, I travel from island to island and test each island's law.",
      "pause_after_ms": 200,
      "image_prompt": "{protagonist} walking along a floating cobblestone sky-bridge toward a giant floating archipelago of colorful themed islands in sunlit clouds, {style}",
      "motion": "zoom_in",
      "vfx": ["none"],
      "transition": "whip_pan",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -8 }]
    },
    {
      "scene_id": 2,
      "render_mode": "still",
      "vo_text": "On this island, nobody is allowed to make a sound.",
      "pause_after_ms": 250,
      "image_prompt": "Aerial dive-in view of a pastel floating town built around a colossal bronze bell tower, townspeople in padded velvet boots tiptoeing quietly, radial anime speed lines, {style}",
      "motion": "zoom_punch",
      "vfx": ["speed_lines"],
      "transition": "hard_cut",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -6 }]
    },
    {
      "scene_id": 3,
      "render_mode": "still",
      "vo_text": "The baker kneads in silence.",
      "pause_after_ms": 120,
      "image_prompt": "Close-up of a stylized 3D blocky-anime baker wearing puffy velvet gloves gently pressing dough on a sunlit street stall with a finger to his lips, {style}",
      "motion": "zoom_in",
      "vfx": ["none"],
      "transition": "hard_cut",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -10 }]
    },
    {
      "scene_id": 4,
      "render_mode": "still",
      "vo_text": "The blacksmith uses pillows.",
      "pause_after_ms": 120,
      "image_prompt": "Close-up of a blocky-anime blacksmith tapping a glowing sword on an anvil using a hammer wrapped in a fluffy white pillow, sunlit forge street, {style}",
      "motion": "zoom_punch",
      "vfx": ["none"],
      "transition": "hard_cut",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -10 }]
    },
    {
      "scene_id": 5,
      "render_mode": "still",
      "vo_text": "Even the old sweeper glides on air.",
      "pause_after_ms": 250,
      "image_prompt": "Low-angle shot of Old Man Kael, a smiling hunched blocky-anime elder with round glasses and a bamboo broom, hovering two inches above sunlit cobblestones without making a footprint, {style}",
      "motion": "pan_left",
      "vfx": ["none"],
      "transition": "hard_cut",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -10 }]
    },
    {
      "scene_id": 6,
      "render_mode": "video",
      "vo_text": "Speak above a whisper, and the Bell-Ringer steals your voice until dawn. So naturally, I clapped.",
      "pause_after_ms": 350,
      "image_prompt": "Close-up of {protagonist} in the center of the quiet cobblestone square with a mischievous smirk, clapping her hands together to unleash a glowing cyan shockwave ring, shocked townspeople behind her, {style}",
      "motion": "zoom_punch",
      "vfx": ["shockwave_ring"],
      "transition": "hard_cut",
      "sfx": [{ "name": "impact_heavy", "offset_ms": 2600, "db": -4 }]
    },
    {
      "scene_id": 7,
      "render_mode": "video",
      "vo_text": "The entire street froze. Then the bronze tower cracked open.",
      "pause_after_ms": 300,
      "image_prompt": "Low-angle dramatic shot of the giant bronze bell tower splitting open at dusk with glowing amber cracks, a tall cloaked Warden with a bronze bell helmet descending through mist, {style}",
      "motion": "shake",
      "vfx": ["dark_vignette"],
      "transition": "hard_cut",
      "sfx": [
        { "name": "bell_chime", "offset_ms": 500, "db": -4 },
        { "name": "riser_tension", "offset_ms": 1000, "db": -8 }
      ]
    },
    {
      "scene_id": 8,
      "render_mode": "video",
      "vo_text": "Every chime pinned me to the ground. He tracks sound, not sight.",
      "pause_after_ms": 250,
      "image_prompt": "{protagonist} skidding backward across cobblestones dodging glowing golden sound-wave rings fired by the bronze Bell-Ringer Warden in a twilight square, sparks flying, {style}",
      "motion": "shake",
      "vfx": ["speed_lines"],
      "transition": "whip_pan",
      "sfx": [{ "name": "impact_heavy", "offset_ms": 300, "db": -4 }]
    },
    {
      "scene_id": 9,
      "render_mode": "video",
      "vo_text": "He's faster than my footsteps. So I stopped running and smashed every window in the square.",
      "pause_after_ms": 200,
      "image_prompt": "{protagonist} slamming her glowing cyan rune-gauntlet into the ground, shattering glass lanterns and shop windows across the twilight plaza in a storm of sparkling shards, {style}",
      "motion": "zoom_punch",
      "vfx": ["spark_particles"],
      "transition": "hard_cut",
      "sfx": [{ "name": "impact_heavy", "offset_ms": 1800, "db": -3 }]
    },
    {
      "scene_id": 10,
      "render_mode": "video",
      "vo_text": "You can't hunt one sound when the whole island is screaming. One strike—bell cracked.",
      "pause_after_ms": 450,
      "image_prompt": "Dynamic mid-air anime action shot of {protagonist} leaping through flying glass shards and striking the Bell-Ringer's bronze helmet with her glowing cyan gauntlet, bright amber crack splitting the helmet, {style}",
      "motion": "shake",
      "vfx": ["impact_flash"],
      "transition": "hard_cut",
      "sfx": [
        { "name": "bell_chime", "offset_ms": 1800, "db": -4 },
        { "name": "impact_heavy", "offset_ms": 1900, "db": -3 }
      ]
    },
    {
      "scene_id": 11,
      "render_mode": "still",
      "vo_text": "Seal number one bound. Law broken. Next island.",
      "pause_after_ms": 450,
      "image_prompt": "{protagonist} walking away across a sunlit sky-bridge at dawn, a glowing miniature bronze bell Warden Seal hanging from her belt, relaxed smirk over her shoulder, {style}",
      "motion": "zoom_in",
      "vfx": ["none"],
      "transition": "hard_cut",
      "sfx": [{ "name": "whoosh_fast", "offset_ms": 0, "db": -8 }]
    },
    {
      "scene_id": 12,
      "render_mode": "still",
      "vo_text": "Wait... I didn't touch my lantern. So why did it just ring?",
      "pause_after_ms": 600,
      "image_prompt": "Tight eerie close-up of the miniature bronze bell Warden Seal on the hip of {protagonist} vibrating violently on its own with a sinister red-amber pulse, Vexa's sharp amber eyes widening in the blurred background, {style}",
      "motion": "zoom_punch",
      "vfx": ["dark_vignette"],
      "transition": "fade_black",
      "sfx": [
        { "name": "bell_chime", "offset_ms": 1200, "db": -5 },
        { "name": "bass_drop", "offset_ms": 1400, "db": -3 }
      ]
    }
  ],
  "social_captions": [
    "In this world i travel from island to island and test each island's law. On this island nobody can make a sound 🤫. Isle 1 #anime #animation #3danimation #worldbuilding #shortstory",
    "She really clapped in the quietest town on earth 💀. Would you survive Isle 1? #anime #animation #3danimation #animefights #shortstory",
    "Law broken. Next island. Wait til the last 3 seconds—did you hear it? 🔔 Isle 1 #anime #animation #worldbuilding #3danimation #shortstory"
  ]
}
```