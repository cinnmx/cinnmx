# دليل بناء نسخة سطح المكتب (EXE) — للمالك فقط

هذا الملف مخصّص لك وحدك كمطوّر ولا يظهر للمستخدمين داخل واجهة الموقع أبداً.

## 1. أمر واحد على Windows (PowerShell) لإنتاج `.exe`
```powershell
irm https://raw.githubusercontent.com/cinnmx/cinnmx/main/scripts/build-exe.ps1 | iex
```
(يقوم تلقائياً بتنزيل المستودع وتثبيت Rust واعتماديات Node وتوليد الأيقونة وبناء ملف الـ `.exe`).

أو إذا كان المشروع موجوداً لديك محلياً:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-exe.ps1
```

**مكان ملف الـ EXE الناتج:**
```
src-tauri\target\release\bundle\nsis\Cinezo+_1.0.0_x64-setup.exe
```

## 2. أمر واحد على Linux / macOS / Git Bash
```bash
curl -fsSL https://raw.githubusercontent.com/cinnmx/cinnmx/main/scripts/build-exe.sh | bash
```

أو محلياً:
```bash
bash scripts/build-exe.sh
```

> **ملاحظة:** لبناء `.exe` على Windows تأكد من تثبيت **Microsoft C++ Build Tools** (عبر `winget install Microsoft.VisualStudio.2022.BuildTools`).
