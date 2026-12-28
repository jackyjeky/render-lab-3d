# V4 Visual Reference Contract

The V4 render contract is maintained in the root [SKILL.md](../SKILL.md).
This document records the runtime-facing summary for visual review.

- Use deterministic, code-generated, beveled blocky-anime geometry and seeded
  CanvasTextures only. Do not use Blender or external GLB assets.
- Keep Vexa's purple layered hair, anime decal face, multi-layer costume, and
  the Warden's readable mask and warm rim lighting consistent. No near-black
  antagonist albedo or unlit character silhouettes.
- Compose a dense town in three layers: foreground lanterns and bunting,
  grounded cast on cobblestone midground, and a 360-degree building/roof/
  mountain horizon under gradient sky and preset-matched fog.
- Vary aerial, wide, medium, over-the-shoulder, close, punch, and whip shots.
  Keep heads and eyes in frame and preserve the subtitle safe band.
- Use ACES filmic tone mapping, sRGB output, soft shadows, PMREM IBL, and the
  ordered RenderPass, BokehPass, UnrealBloomPass, OutputPass, and grade passes.
- Render one caption word at a time in Poppins 800 ALL CAPS, white with a
  dark stroke and shadow; pop it in over three frames.
- QC the generated six-panel `out/contact_sheet.jpg`. Preview outputs are
  workflow artifacts only, never GitHub Release assets.
