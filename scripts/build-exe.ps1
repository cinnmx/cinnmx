# Developer-only one-command Windows .exe builder for Cinezo+ (Tauri v2)
# Usage (from repo root): powershell -ExecutionPolicy Bypass -File scripts\build-exe.ps1
# Usage (remote): irm https://raw.githubusercontent.com/<USER>/<REPO>/main/scripts/build-exe.ps1 | iex

$ErrorActionPreference = "Stop"

Write-Host "==> Checking prerequisites..." -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js (>= 18) is required. Install from https://nodejs.org/"
}

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
    Write-Host "==> Installing Rustup toolchain..." -ForegroundColor Cyan
    $rustupInit = "$env:TEMP\rustup-init.exe"
    Invoke-WebRequest -Uri "https://win.rustup.rs/x86_64" -OutFile $rustupInit
    & $rustupInit -y --default-toolchain stable
    $env:Path += ";$env:USERPROFILE\.cargo\bin"
}

Write-Host "==> Installing npm dependencies..." -ForegroundColor Cyan
npm install

Write-Host "==> Generating Windows .ico and desktop icons..." -ForegroundColor Cyan
if (Test-Path "public\pwa-512x512.png") {
    npx --yes @tauri-apps/cli@2 icon public/pwa-512x512.png
}

Write-Host "==> Building Cinezo+ Windows installer (.exe / .msi)..." -ForegroundColor Cyan
npx --yes @tauri-apps/cli@2 build --bundles nsis,msi

Write-Host "==> Done! Find your .exe installer under:" -ForegroundColor Green
Write-Host "    src-tauri\target\release\bundle\nsis\" -ForegroundColor Yellow
