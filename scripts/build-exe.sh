#!/usr/bin/env bash
set -euo pipefail

# Developer-only one-command builder for Cinezo+ Tauri v2 Windows .exe
# Local:  bash scripts/build-exe.sh
# Remote: curl -fsSL https://raw.githubusercontent.com/cinnmx/cinnmx/main/scripts/build-exe.sh | bash

REPO_URL="https://github.com/cinnmx/cinnmx.git"
REPO_DIR="cinnmx"

echo "==> Checking prerequisites..."

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 18) is required. Install from https://nodejs.org/" >&2
  exit 1
fi

if [ ! -f "package.json" ] || [ ! -d "src-tauri" ]; then
  if ! command -v git >/dev/null 2>&1; then
    echo "Error: git is required when running remotely. Install from https://git-scm.com/" >&2
    exit 1
  fi
  if [ -d "$REPO_DIR/.git" ]; then
    echo "==> Updating existing repository ($REPO_DIR)..."
    git -C "$REPO_DIR" pull --ff-only
  else
    echo "==> Cloning $REPO_URL..."
    git clone "$REPO_URL" "$REPO_DIR"
  fi
  cd "$REPO_DIR"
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

echo "==> Building frontend and Windows .exe via Tauri v2..."
OS_NAME="$(uname -s)"
if [[ "$OS_NAME" == MINGW* || "$OS_NAME" == MSYS* || "$OS_NAME" == CYGWIN* ]]; then
  npx --yes @tauri-apps/cli@2 build --bundles nsis,msi
  echo "==> Done! Output: src-tauri/target/release/bundle/nsis/"
elif [[ "$OS_NAME" == "Linux" ]]; then
  SUDO=""
  if [ "$(id -u)" -ne 0 ] && command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  fi

  if command -v apt-get >/dev/null 2>&1; then
    echo "==> Installing Linux cross-compile tools for Windows .exe (nsis, clang, lld, llvm)..."
    $SUDO apt-get update -qq
    DEBIAN_FRONTEND=noninteractive $SUDO apt-get install -y -qq nsis llvm clang lld libssl-dev pkg-config
  fi

  if ! command -v cargo-xwin >/dev/null 2>&1; then
    echo "==> Installing cargo-xwin..."
    cargo install --locked cargo-xwin
  fi

  echo "==> Adding Windows MSVC Rust target..."
  rustup target add x86_64-pc-windows-msvc

  echo "==> Cross-compiling Windows .exe installer..."
  npx --yes @tauri-apps/cli@2 build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis
  echo "==> Done! Output: src-tauri/target/x86_64-pc-windows-msvc/release/bundle/nsis/"
else
  echo "==> Building native bundle for $OS_NAME. For Windows .exe, run scripts/build-exe.ps1 on Windows."
  npx --yes @tauri-apps/cli@2 build
  echo "==> Done! Output: src-tauri/target/release/bundle/"
fi
