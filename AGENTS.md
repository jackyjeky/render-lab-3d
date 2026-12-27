# Agent Instructions — vexas-ledger-factory

## 3D Headless Toolchain (wrong-nebula)
Jangan gunakan Blender untuk modeling, rigging, animasi, atau rendering. Utamakan aset karakter/kota `.glb` CC0 yang bertekstur UV/PBR dan sudah ber-rig dari sumber terverifikasi seperti Quaternius atau Kenney. Tempatkan hasil yang sudah diperiksa di `public/assets/`. Gunakan ekosistem 3D headless berbasis Rust untuk conditioning:
1. **Sculta (`sculta` / `sculta-mcp`)** — Geometri & props kaku (`.glb`, `.step`, `.stl`, `.3mf`).
2. **Hullyeah (`hullyeah`)** — Conditioning, retopo/decimate terukur, UV atlas, PBR bake, collision hulls.
3. **BoneDry (`bonedry`)** — Re-rig/IK dan clip animasi (`.glb` / `.usda`) hanya bila struktur mesh sumber mendukungnya.
4. **Jolteon (`jolteon`)** — Lighting & headless render untuk look-dev.
- Opsional: **RootCause** (terrain/foliage) & **Clipen** (2D vector).
- Jangan membuat karakter final dari kotak primitif polos. Sculta hanya untuk props/lingkungan tambahan, bukan pengganti karakter bertekstur.
- Jangan commit aset yang lisensi atau hak redistribusinya belum diverifikasi. Pertahankan bukti sumber/lisensi di `CREDITS.md` atau manifest aset.

## Workspace & Fallback Rules
- Simpan skrip pipe, aset `.glb`, dan hasil render terstruktur di workspace; aset eksternal boleh masuk ke `assets/` lalu lanjut ke `BoneDry`/`Jolteon`.
- Arahkan model final tervalidasi ke `public/assets/` (`vexa.glb`, `kael.glb`, `warden.glb`, `npc_town.glb`, `town_corridor.glb`) agar dikonsumsi `OptionalGltf.tsx`. Periksa GLB, ukuran, geometri, tekstur, dan klip animasi melalui `npm run assets:inspect`.
- Jika CLI/MCP belum tersedia di runner/Codespaces atau file di `public/assets/` belum ada, lewati step generasi dengan peringatan jelas dan tetap fallback ke rig/scene V2.4.

## Visual & CI Guardrails
- Ikuti `docs/VISUAL_REFERENCE_SPEC.md`: pertahankan rim/accent light anti-siluet gelap pada Warden, framing aerial pembuka & close-up penutup, serta subtitle tebal berkontras tinggi di zona aman.
- Pertahankan `preview.yml` (artifact-only); jangan memicu `render.yml` otomatis.
