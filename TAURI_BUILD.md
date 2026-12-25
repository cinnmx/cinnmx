# دليل بناء نسخة سطح المكتب (EXE) — للمالك فقط

هذا الملف مخصّص لك وحدك كمطوّر ولا يظهر للمستخدمين داخل واجهة الموقع أبداً.

## 1. على Windows (الأسهل والأسرع لإنتاج ملف `.exe`)
افتح **PowerShell** داخل مجلد المشروع ثم نفّذ أمراً واحداً فقط:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-exe.ps1
```

أو عن بُعد بعد رفع المشروع إلى GitHub (استبدل `<USER>/<REPO>` باسم حسابك والمستودع):

```powershell
irm https://raw.githubusercontent.com/<USER>/<REPO>/main/scripts/build-exe.ps1 | iex
```

**مكان ملف الـ EXE الناتج:**
```
src-tauri\target\release\bundle\nsis\Cinezo+_1.0.0_x64-setup.exe
```

## 2. على Linux / macOS / Git Bash
نفّذ أمراً واحداً داخل مجلد المشروع:

```bash
bash scripts/build-exe.sh
```

أو عبر `curl`:

```bash
curl -fsSL https://raw.githubusercontent.com/<USER>/<REPO>/main/scripts/build-exe.sh | bash
```

> **ملاحظة:** لبناء `.exe` على Windows تأكد من تثبيت أدوات **Microsoft C++ Build Tools** (يُثبّتها Visual Studio Build Tools أو `winget install Microsoft.VisualStudio.2022.BuildTools`).
