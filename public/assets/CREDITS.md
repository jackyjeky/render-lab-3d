# Public 3D asset credits

The following optional character GLBs are sourced from Quaternius' free
Universal Base Characters Standard pack and Universal Animation Library
Standard. Both are CC0 1.0; the original license notices are included beside
the GLBs.

| File | Source content | License |
| --- | --- | --- |
| `vexa.glb` | `Superhero_Female_FullBody` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `warden.glb` | `Superhero_Male_FullBody` | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| Both | `Idle_Loop`, `Walk_Loop`, and `Hit_Chest` from the Universal Animation Library Standard | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |

Original pack pages: [Universal Base Characters](https://quaternius.com/packs/universalbasecharacters.html)
and [Universal Animation Library](https://opengameart.org/content/universal-animation-library).
The pinned public mirror and source-file SHA-256 values are recorded in
[`fetch-cc0-assets.mjs`](../../scripts/fetch-cc0-assets.mjs). The fetcher
preserves the authored PBR maps, reduces oversized textures to 1024 px,
retargets the three named clips to the matching humanoid joints, and packages
each result as a self-contained GLB.

These are rigged general-purpose source characters, not bespoke Vexa or
Bell-Ringer sculpts. They are retained as licensed source assets, but the scene
keeps the procedural Vexa and Bell-Ringer rigs enabled because these base meshes
do not match their costumes or silhouettes. Kael, background NPCs, and the town
corridor also continue to use the procedural scene until matching verified
source models are available.
