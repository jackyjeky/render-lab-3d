# Agent Instructions — vexas-ledger-factory

## 3D Headless Toolchain (wrong-nebula)
Jangan gunakan Blender untuk modeling, rigging, animasi, atau rendering. Gunakan ekosistem 3D headless berbasis Rust:
1. **Sculta (`sculta` / `sculta-mcp`)** — Geometri & props kaku (`.glb`, `.step`, `.stl`, `.3mf`).
2. **Hullyeah (`hullyeah`)** — Retopo, UV atlas, PBR bake, collision hulls.
3. **BoneDry (`bonedry`)** — Auto-rig/IK, XPBD kain/rambut, clip animasi (`.glb` / `.usda`).
4. **Jolteon (`jolteon`)** — Lighting & headless render.
- Opsional: **RootCause** (terrain/foliage) & **Clipen** (2D vector).

## Workspace & Fallback Rules
- Simpan skrip pipe, aset `.glb`, dan hasil render terstruktur di workspace; aset eksternal boleh masuk ke `assets/` lalu lanjut ke `BoneDry`/`Jolteon`.
- Arahkan output animasi final ke `public/assets/` (`vexa.glb`, `kael.glb`, `warden.glb`, `npc_town.glb`, `town_corridor.glb`) agar dikonsumsi `OptionalGltf.tsx`.
- Jika CLI/MCP belum tersedia di runner/Codespaces atau file di `public/assets/` belum ada, lewati step generasi dengan peringatan jelas dan tetap fallback ke rig/scene V2.4.

## Visual & CI Guardrails
- Ikuti `docs/VISUAL_REFERENCE_SPEC.md`: pertahankan rim/accent light anti-siluet gelap pada Warden, framing aerial pembuka & close-up penutup, serta subtitle tebal berkontras tinggi di zona aman.
- Pertahankan `preview.yml` (artifact-only); jangan memicu `render.yml` otomatis.
