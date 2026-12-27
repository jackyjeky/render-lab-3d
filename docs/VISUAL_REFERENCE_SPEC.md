# Visual Reference Contract

This document turns the visual targets from the three “In This Town / In This
World” references into implementation constraints for the Vexa's Ledger
animation factory. It describes the target style, not a bundled or traced
third-party asset.

## Character readability

- The Bell-Ringer/Warden must remain readable against both sky and shadow.
  Keep a soft back/rim source and a restrained warm or cool fill on dark
  costumes; use emissive accents only for mask eyes, brass edges, and active
  runes.
- Do not use near-black albedo below `#1b1d24` without an explicit light that
  reveals the silhouette. Preserve material separation between cloak, mask,
  limbs, and background.
- Metal, glass, and lantern details use limited highlights (`metalness` and
  lower `roughness`) or subtle emissive glow. Avoid broad bloom or blown
  highlights that flatten nearby forms.
- Character poses, facial expressions, and identifying props must remain
  legible at phone-sized preview scale.

## Three-layer town composition

1. **Foreground:** one or two framing props, bridge rails, bunting, or lanterns;
   keep them near the edges and do not obscure faces or the action.
2. **Mid-ground:** primary cast and grounded cobblestone action occupy the
   visual focus.
3. **Background:** layered two- or three-storey town buildings, tower/bridge
   silhouettes, warm fog, and a blue-to-peach sky gradient establish depth.

Use overlap, scale, atmospheric fog, and cast shadows to separate these layers.
Do not fill every open area with decoration; protect a clean silhouette around
the focal action.

## Camera and safe framing

- Alternate establishing/aerial views, three-quarter and over-the-shoulder
  shots, low angles for imposing architecture, and expressive face/mask
  close-ups. Give cuts distinct scale and angle rather than repeating mid-shots.
- Keep the full head, hair/hat, and eyes within the image on every frame,
  including the overshoot of a push-in or shake. Close-ups may crop the torso
  or legs, never the head or eyes.
- Use shot focus points to aim at the subject's face or scene landmark. The
  opening aerial should show the island and bridge while retaining Vexa in
  frame; the ending close-up should center her face.
- Keep animation deterministic from Remotion frame time; do not introduce
  wall-clock animation or random camera movement.

## Subtitles

- Show one narrated word at a time in a bold, rounded, high-weight face, white
  fill, a firm black stroke, and a strong but soft-edged drop shadow.
- Keep text inside the lower portrait safe band (`x=120..960`,
  `y=1340..1500` at 1080x1920), clear of the character's face and key action.
- Preserve natural casing except for deliberate hook/keyword emphasis. Check
  subtitle scale and contrast on the six-frame contact sheet, not just at full
  resolution.

## Anti-clipping and preview checks

- Maintain at least 1.2 world units between explicitly positioned cast members
  unless a shot intentionally calls for contact; do not let character meshes
  intersect accidentally.
- Keep props attached to their owner and leave enough screen-space clearance
  between nearby characters, architecture, and the camera edge.
- The preview pipeline samples average luminance in a central character-region
  estimate. A dark-region result is a warning only: it must never prevent the
  contact sheet from being uploaded.
- Rendered previews remain GitHub Actions artifacts only. Do not publish
  rendered media as a release asset.

## Optional authored models

`src/3d/OptionalGltf.tsx` loads optional models from `public/assets/`:
`vexa.glb`, `kael.glb`, `warden.glb`, `npc_town.glb`, and
`town_corridor.glb`. Character and location components retain their V2.4
procedural scene as the fallback when the corresponding file is missing or
cannot be parsed. Prefer textured, UV-mapped, PBR and rigged CC0 glTF sources;
never substitute plain primitive blockouts for a final character. Verified
starting points are Quaternius [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)
for humanoid source meshes and [Medieval Village MegaKit](https://quaternius.com/packs/medievalvillagemegakit.html)
for modular town assets. Both pages identify the packs as CC0. Kenney's
[Animated Characters Survivors](https://kenney.nl/assets/animated-characters-survivors)
is an optional CC0 source for background NPCs. Record the specific source pack
and license in the asset manifest/credits; do not infer a model's license from
its file format or download location.

Run `npm run assets:inspect` to audit GLB structure, byte size, vertex/triangle
counts, embedded texture bytes, and animation clip names. Review assets against
the configured SwiftShader limits before placing them in `public/assets/`.
Wrong-nebula conditioning applies to these external sources: Hullyeah is for
conservative conditioning/optimization and UV/PBR work; BoneDry is for
compatible re-rigging/animation; Jolteon is for headless lighting previews.
Sculta is reserved for supplementary rigid props/environment geometry.
Conditioning must not silently discard source textures, rigs, or animation.

Models are normalized to their configured target height, centered, grounded
at local `y=0`, and oriented Y-up (Z-up sources can opt into axis correction).
The selected built-in clip is sampled deterministically from Remotion frame
time. Preserve glTF PBR materials and sRGB color handling; scene fill and rim
lights must keep dark characters legible. Missing or invalid optional files
release Remotion's render delay and use the procedural fallback.

## Cinematic look-dev

- Render with ACES filmic tone mapping, a calibrated exposure near `1.1`, and
  sRGB output. Preserve authored base colors and glTF PBR maps.
- Use warm directional key light with soft, biased shadows, cool hemisphere
  fill, and a defined rear rim/accent. The Warden's mask, eyes, and silhouette
  must stay readable in the darkest composition.
- Blend warm horizon fog with the peach/lavender sunset sky. Separate foreground
  lanterns/bunting, mid-ground cast and cobbles, and distant town architecture.
- Keep the opening aerial shot grounded in a continuous bridge/island/city
  composition; do not place buildings or clouds as unsupported floating props.
- Use ALL-CAPS subtitles consistently with a bold white fill, clean black
  outline/shadow, and the lower portrait safe band.
