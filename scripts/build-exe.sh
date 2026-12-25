#!/usr/bin/env bash
set -euo pipefail

# Developer-only one-command builder for Cinezo+ Tauri v2 desktop bundle (.exe on Windows / installer on current OS)
# Usage (from repo root): bash scripts/build-exe.sh
# Usage (remote): curl -fsSL https://raw.githubusercontent.com/<USER>/<REPO>/main/scripts/build-exe.sh | bash

echo "==> Checking prerequisites..."

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 18) is required. Install from https://nodejs.org/" >&2
  exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
  echo "==> Installing Rust toolchain via rustup..."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
  # shellcheck disable=SC1091
  source "$HOME/.cargo/env"
fi

echo "==> Installing npm dependencies..."
npm install

echo "==> Generating desktop icons from public/pwa-512x512.png..."
if [ -f "public/pwa-512x512.png" ]; then
  npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
fi

echo "==> Building frontend and Tauri desktop bundle..."
if [[ "$(uname -s)" == MINGW* || "$(uname -s)" == MSYS* || "$(uname -s)" == CYGWIN* ]]; then
  npx --yes @tauri-apps/cli@2 build --bundles nsis,msi
else
  # Cross-compiling Windows .exe from Linux/macOS requires NSIS + mingw/cargo-xwin or GitHub Actions Windows runner
  if command -v cargo-xwin >/dev/null 2>&1 && command -v makensis >/dev/null 2>&1; then
    rustup target add x86_64-pc-windows-msvc
    npx --yes @tauri-apps/cli@2 build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
  else
    echo "==> Building native bundle for $(uname -s). For Windows .exe, run scripts/build-exe.ps1 on Windows."
    npx --yes @tauri-apps/cli@2 build
  fi
fi

echo "==> Build finished! Output artifacts are inside: src-tauri/target/release/bundle/"
