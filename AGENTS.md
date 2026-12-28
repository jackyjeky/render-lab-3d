# Agent Instructions — vexas-ledger-factory

Follow the V4 engine contract in [SKILL.md](./SKILL.md) for all episode, visual, determinism, rendering, and QC decisions.

- Do not use Blender or external GLB assets. Build all characters, props, environments, and textures from code.
- Render frames as deterministic functions of the episode JSON and frame number.
- Keep `preview.yml` artifact-only. Do not edit or trigger `render.yml` unless explicitly requested.
- Store generated renders under `out/`; do not commit render outputs.
