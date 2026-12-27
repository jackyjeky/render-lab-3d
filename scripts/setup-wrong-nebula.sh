#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
BIN_DIR="${WRONG_NEBULA_BIN_DIR:-$HOME/.local/bin}"
CACHE_DIR="${WRONG_NEBULA_CACHE_DIR:-$HOME/.cache/wrong-nebula}"
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/wrong-nebula.XXXXXX")"
trap 'rm -rf "$TMP_DIR"' EXIT

mkdir -p "$BIN_DIR" "$CACHE_DIR"

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  echo "This bootstrap currently supports Linux x86_64 only." >&2
  exit 1
fi

install_release_archive() {
  local tool="$1"
  local version="$2"
  local archive_name="$3"
  local sha256="$4"
  shift 4
  local archive="$TMP_DIR/$archive_name"
  local extract_dir="$TMP_DIR/$tool"
  local url="https://github.com/wrong-nebula/$tool/releases/download/$version/$archive_name"
  local actual_sha

  echo "Downloading $tool $version from $url"
  curl --fail --location --silent --show-error --retry 3 "$url" --output "$archive"
  actual_sha="$(sha256sum "$archive" | cut -d ' ' -f 1)"
  if [[ "$actual_sha" != "$sha256" ]]; then
    echo "Checksum mismatch for $archive_name: $actual_sha" >&2
    exit 1
  fi

  mkdir -p "$extract_dir"
  while IFS= read -r entry; do
    case "$entry" in
      /*|../*|*/../*|*/..)
        echo "Unsafe path in $archive_name: $entry" >&2
        exit 1
        ;;
    esac
  done < <(tar -tzf "$archive")
  tar --no-same-owner -xzf "$archive" -C "$extract_dir"

  for binary in "$@"; do
    local binary_path
    binary_path="$(find "$extract_dir" -type f -name "$binary" -print -quit)"
    if [[ -z "$binary_path" ]]; then
      echo "Expected $binary in $archive_name, but it was not present." >&2
      exit 1
    fi
    install -m 0755 "$binary_path" "$BIN_DIR/$binary"
  done
}

ensure_cargo() {
  export PATH="$HOME/.cargo/bin:$PATH"
  if command -v cargo >/dev/null 2>&1; then
    return
  fi

  local rustup="$TMP_DIR/rustup-init"
  local checksum="$TMP_DIR/rustup-init.sha256"
  local rustup_url="https://static.rust-lang.org/rustup/dist/x86_64-unknown-linux-gnu/rustup-init"
  local expected_sha="dd881cd289f588cae10e098b675fe77e2dc66cba7246a2ef2381f33a0f363c13"
  echo "Installing the user-local Rust stable toolchain from the official Rust distribution server."
  curl --fail --location --silent --show-error "$rustup_url" --output "$rustup"
  curl --fail --location --silent --show-error "$rustup_url.sha256" --output "$checksum"
  local published_sha
  published_sha="$(awk 'NR == 1 {print $1}' "$checksum")"
  local actual_sha
  actual_sha="$(sha256sum "$rustup" | cut -d ' ' -f 1)"
  if [[ "$published_sha" != "$expected_sha" || "$actual_sha" != "$expected_sha" ]]; then
    echo "Rustup checksum changed or failed verification; review before updating the pinned hash." >&2
    exit 1
  fi

  chmod 0755 "$rustup"
  "$rustup" --yes --profile minimal --default-toolchain stable --no-modify-path
  export PATH="$HOME/.cargo/bin:$PATH"
}

build_from_pinned_source() {
  local repo="$1"
  local revision="$2"
  shift 2
  local source_dir="$CACHE_DIR/source-$repo"
  local source_url="https://github.com/wrong-nebula/$repo.git"

  if [[ ! -d "$source_dir/.git" ]]; then
    git clone --filter=blob:none --no-checkout "$source_url" "$source_dir"
  elif [[ "$(git -C "$source_dir" remote get-url origin)" != "$source_url" ]]; then
    echo "Unexpected origin in $source_dir; refusing to reuse it." >&2
    exit 1
  fi

  if [[ -n "$(git -C "$source_dir" ls-files)" ]] &&
    [[ -n "$(git -C "$source_dir" status --porcelain)" ]]; then
    echo "Source cache $source_dir has local changes; refusing to overwrite them." >&2
    exit 1
  fi

  git -C "$source_dir" fetch --depth 1 origin "$revision"
  git -C "$source_dir" checkout --detach "$revision"
  if [[ "$(git -C "$source_dir" rev-parse HEAD)" != "$revision" ]]; then
    echo "Could not check out pinned $repo revision $revision." >&2
    exit 1
  fi
  if [[ -n "$(git -C "$source_dir" status --porcelain)" ]]; then
    echo "Pinned source checkout $source_dir is not clean after checkout." >&2
    exit 1
  fi

  (
    cd "$source_dir"
    cargo build --locked --release "$@"
  )
}

install_release_archive \
  sculta v0.5.1 sculta-linux-x86_64-musl.tar.gz \
  21dab1a66b001a521b266c1b82877d50501f5e684f0ff15185d5ae989104d10d \
  sculta sculta-mcp
install_release_archive \
  hullyeah v0.4.0 hullyeah-v0.4.0-linux-x86_64.tar.gz \
  772c232a56312ce4855d66f5ea34df7d39a2e8681815933a3aedc187dc7eaf94 \
  hullyeah hullyeah-mcp
install_release_archive \
  bonedry v0.2.0 bonedry-linux-x86_64.tar.gz \
  bfde84eb3750ac05fd2ba50cca4dab8423e83b8ca3776bfcbca9ad2a5cafb1d1 \
  bonedry
install_release_archive \
  clipen v0.6.0 clipen-linux-x86_64-musl.tar.gz \
  db6864b8a6d522de1b142918a99ecf3ff94fedf2669e8523538e1358ebd7b0b5 \
  clipen

ensure_cargo
export PATH="$HOME/.cargo/bin:$PATH"

JOLTEON_REVISION="69f0825a118a519257e09b38261cd80d39f4ec34"
build_from_pinned_source jolteon "$JOLTEON_REVISION" --bin jolteon --bin jolteon-mcp
install -m 0755 "$CACHE_DIR/source-jolteon/target/release/jolteon" "$BIN_DIR/jolteon"
install -m 0755 "$CACHE_DIR/source-jolteon/target/release/jolteon-mcp" "$BIN_DIR/jolteon-mcp"

ROOTCAUSE_REVISION="3c993c50bb1ac86576d937660b1fc7a65131b9a1"
build_from_pinned_source rootcause "$ROOTCAUSE_REVISION" -p rootcause-cli
install -m 0755 "$CACHE_DIR/source-rootcause/target/release/rootcause" "$BIN_DIR/rootcause"

export PATH="$BIN_DIR:$PATH"
for binary in sculta hullyeah bonedry jolteon rootcause clipen; do
  if [[ ! -x "$BIN_DIR/$binary" ]]; then
    echo "Installation verification failed: $BIN_DIR/$binary is missing or not executable." >&2
    exit 1
  fi
  case "$binary" in
    jolteon) "$BIN_DIR/$binary" --help >/dev/null ;;
    rootcause) "$BIN_DIR/$binary" spec >/dev/null ;;
    *) "$BIN_DIR/$binary" --version >/dev/null ;;
  esac
  echo "Verified $binary"
done

for binary in sculta-mcp hullyeah-mcp jolteon-mcp; do
  if [[ ! -x "$BIN_DIR/$binary" ]]; then
    echo "Installation verification failed: $BIN_DIR/$binary is missing or not executable." >&2
    exit 1
  fi
  echo "Installed MCP command: $binary"
done

cd "$REPO_ROOT"
WRONG_NEBULA_BIN_DIR="$BIN_DIR" node scripts/verify-wrong-nebula-mcp.mjs
echo "wrong-nebula tools installed under $BIN_DIR."
echo "No episode assets were generated or copied into public/assets."
