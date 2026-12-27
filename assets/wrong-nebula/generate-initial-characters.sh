#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/../.." && pwd)"
BIN_DIR="${WRONG_NEBULA_BIN_DIR:-$HOME/.local/bin}"
mkdir -p "$REPO_ROOT/public/assets"

for character in warden vexa; do
  stage_dir="$SCRIPT_DIR/$character"
  stem="$character"

  (
    cd "$stage_dir"
    "$BIN_DIR/sculta" eval \
      --strict --critique --scene \
      --out "${stem}_sculta.glb" \
      --render "${stem}_sculta_preview.png" \
      --size 1024 --view quad \
      "${stem}.sculta"

    "$BIN_DIR/hullyeah" eval \
      --in "${stem}_sculta.glb" \
      --strict \
      --glb "${stem}_conditioned.glb" \
      --render "${stem}_hullyeah_preview.png" \
      --draw "${stem}_uv_atlas.svg" \
      -e "$(cat "${stem}.hull")"

    "$BIN_DIR/bonedry" eval \
      --strict \
      --out "${stem}_rigged.glb" \
      --out "${stem}_bonedry.telemetry.png" \
      "${stem}.bd"

    "$BIN_DIR/jolteon" render "${stem}_rigged.glb" \
      --mode fast --backend cpu \
      --env product_dark_rim --res 1024x1024 --spp 8 \
      --strict --out "${stem}_jolteon_preview.png"

    "$BIN_DIR/sculta" inspect --yup --json "${stem}_rigged.glb" \
      > "${stem}_final_inspect.json"
    test -s "${stem}_rigged.glb"
    node "$REPO_ROOT/scripts/finalize-wrong-nebula-glb.mjs" \
      "${stem}_sculta.glb" \
      "${stem}_rigged.glb" \
      "$REPO_ROOT/public/assets/${stem}.glb"
    test -s "$REPO_ROOT/public/assets/${stem}.glb"
  )

  echo "Generated public/assets/${stem}.glb via Sculta -> Hullyeah -> BoneDry -> Jolteon."
done
