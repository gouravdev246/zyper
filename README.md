<div align="center">

<img src="desktop/public/logo.png" alt="Zyper Logo" width="88" />

# Zyper

**Always-On Windows Desktop & Voice AI Agent**

Say **"Hyy Zypee"** (or press `Ctrl + Shift + Z`) from anywhere on Windows to launch apps, arrange workspaces, automate desktop UIs, and control Chrome.

![Platform](https://img.shields.io/badge/Platform-Windows%2010%2F11-0f172a?style=flat-square&logo=windows)
![Electron](https://img.shields.io/badge/Desktop-Electron%20%2B%20React-14b8a6?style=flat-square&logo=electron)
![Backend](https://img.shields.io/badge/Backend-Express%20%2B%20TypeScript-2563eb?style=flat-square&logo=typescript)
![Voice](https://img.shields.io/badge/Voice-SAPI%20%2B%20openWakeWord%20%2B%20Groq%20Whisper-7c3aed?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)

</div>

---

## Architecture Overview

Zyper runs as a unified desktop application with an embedded local backend and a low-CPU local voice sidecar:

```mermaid
flowchart LR
    subgraph Desktop["Desktop App (Electron + React)"]
        Tray["System Tray & Global Hotkey<br/>(Ctrl+Shift+Z)"]
        UI["Chat UI, Wake Controls<br/>& Settings"]
        Sound["Wake Chime<br/>(weakupsound.mp3)"]
    end

    subgraph Sidecar["Local Voice Sidecar"]
        SAPI["Windows SAPI<br/>('Hyy Zypee')"]
        VAD["listener.py / zyper-listener.exe<br/>(Silero VAD + openWakeWord)"]
    end

    subgraph Backend["Agent Backend (Express :5001)"]
        STT["Groq Whisper<br/>(/api/agent/voice)"]
        Agent["Nebius LLM Agent<br/>(Multi-step Tool Loop)"]
        Redis[("Redis<br/>Session Memory")]
        Apps["appTools<br/>Launch / Close / Workspaces"]
        UIA["desktopTools<br/>Win32 UIA + Gemini Vision"]
        CDP["browserTools<br/>Chrome CDP (playwright-core)"]
    end

    SAPI -->|Wake Detected| Tray
    Tray --> Sound
    Tray -->|Capture Command| VAD
    VAD -->|WAV Audio| UI
    UI -->|POST /api/agent/voice| STT
    STT -->|Transcript| Agent
    Agent <--> Redis
    Agent --> Apps
    Agent --> UIA
    Agent --> CDP
```

---

## Hands-Free Voice Flow

```mermaid
sequenceDiagram
    actor User
    participant Wake as Voice Sidecar (SAPI / openWakeWord)
    participant App as Electron Desktop
    participant API as Express Backend (:5001)
    participant Win as Windows / Chrome

    User->>Wake: "Hyy Zypee"
    Wake-->>App: wakeword:detected
    App->>User: Plays weakupsound.mp3 & focuses window
    Wake->>Wake: Records command via Silero VAD until silence
    Wake-->>App: WAV audio buffer
    App->>API: POST /api/agent/voice
    API->>API: Transcribes audio with Groq Whisper
    API->>Win: Executes appTools / desktopTools / browserTools
    API-->>App: Returns transcript + action reply
    App-->>User: Displays command & execution result
```

---

## Key Capabilities

| Area | Capabilities | Implementation |
| :--- | :--- | :--- |
| **Always-On Wake & Tray** | Background system-tray lifecycle, Windows login auto-start, `"Hyy Zypee"` wake phrase, custom `.onnx` model drop-in, `Ctrl+Shift+Z` shortcut, live mic RMS meter | [index.js](desktop/src/main/index.js), [tray.js](desktop/src/main/tray.js), [wakeword.js](desktop/src/main/wakeword.js), [zyper_sapi.ps1](desktop/wakeword-sidecar/zyper_sapi.ps1) |
| **Voice Command Pipeline** | Silero VAD speech endpointing, wake chime playback, Groq Whisper (`whisper-large-v3`) transcription | [listener.py](desktop/wakeword-sidecar/listener.py), [agent.service.ts](backend/src/modules/agent/agent.service.ts) |
| **App & Workspace Control** | `get_installed_apps`, `launch_app`, `close_app`, `current_running_apps`, `open_workspace`, `launch_multiple_apps`, `close_multiple_apps` | [appTools.ts](backend/src/tools/appTools.ts) |
| **Desktop UI & Vision** | `desktop_focus_window`, `desktop_click_element` (Windows UI Automation with Gemini Vision coordinate fallback), `desktop_type_text`, `desktop_press_hotkey` | [desktopTools.ts](backend/src/tools/desktopTools.ts), [uiaEngine.ts](backend/src/tools/desktop/uiaEngine.ts), [visionEngine.ts](backend/src/tools/desktop/visionEngine.ts) |
| **Browser Automation** | `browser_navigate`, `browser_get_page_snapshot`, `browser_click`, `browser_type`, `browser_scroll` over Chrome CDP | [browserTools.ts](backend/src/tools/browserTools.ts) |
| **In-App Settings** | Visual workspace builder and API key / model manager saved locally | [Settings.tsx](desktop/src/components/Settings.tsx), [service.controller.ts](backend/src/modules/services/service.controller.ts) |

---

## Project Structure

```text
zyper/
├── backend/
│   ├── server.ts                       # Express server entry (:5001)
│   └── src/
│       ├── app.ts                      # Express app & routes
│       ├── config/dataPaths.ts         # ZYPER_DATA_DIR / userData resolution
│       ├── modules/
│       │   ├── agent/                  # Chat & voice agent (/api/agent/chat, /voice)
│       │   └── services/               # Installed apps, workspaces, config API
│       └── tools/
│           ├── appTools.ts             # Windows Start Apps, process & workspace tools
│           ├── browserTools.ts         # Chrome DevTools Protocol automation
│           ├── desktopTools.ts         # UIA + Vision + keyboard automation
│           └── desktop/                # uiaEngine, inputEngine, visionEngine
├── desktop/
│   ├── build/icon.ico                  # Windows app & installer icon
│   ├── public/weakupsound.mp3          # Wake chime sound
│   ├── resources/wakeword/             # Optional custom *.onnx wake-word models
│   ├── wakeword-sidecar/
│   │   ├── listener.py                 # openWakeWord + Silero VAD command capture
│   │   ├── zyper_sapi.ps1              # Windows System.Speech "Hyy Zypee" watcher
│   │   └── requirements.txt            # Python sidecar dependencies
│   └── src/
│       ├── main/                       # Electron main, tray, backend & wakeword managers
│       ├── components/                 # ChatWindow, WakeWordControls, Settings, History
│       └── api/api.tsx                 # Backend HTTP client
└── LICENSE                             # MIT License
```

---

## Quick Start (Development)

### Prerequisites
- **Windows 10 / 11**
- **Node.js 20+**
- **Python 3.10+** (only needed for running the sidecar from source; packaged `.exe`/`.msi` builds bundle it)
- *(Optional)* **Redis** on `127.0.0.1:6379` for persistent short-term conversation memory

### 1. Setup & Run Backend
```powershell
cd backend
npm install --legacy-peer-deps
npm run dev
```

Create `backend/.env` (or configure keys later inside Zyper's **Settings** UI):
```env
NEBIUS_API_KEY=your_nebius_key
GROQ_API_KEY=your_groq_key
GOOGLE_API_KEY=your_gemini_key
REDIS_URL=redis://127.0.0.1:6379
```

### 2. Setup Python Voice Sidecar
```powershell
cd desktop
python -m venv wakeword-sidecar\.venv
.\wakeword-sidecar\.venv\Scripts\pip.exe install -r wakeword-sidecar\requirements.txt
```

### 3. Run Desktop App
```powershell
cd desktop
npm install
npm run build
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm start
```

> **Tip:** To run with Vite hot-reload during UI development, start `npm run dev` in one terminal and `npm run dev:electron` in another.

---

## Building Standalone Windows Installers (`.exe` / `.msi`)

Zyper packages the React frontend, bundled Express backend (`esbuild`), and standalone `zyper-listener.exe` (`PyInstaller`) into a single installer that works on any Windows x64 PC without Node.js or Python installed.

```powershell
# 1. Build standalone wake-word binary (whenever listener.py changes)
cd desktop
.\wakeword-sidecar\.venv\Scripts\pip.exe install pyinstaller
.\wakeword-sidecar\.venv\Scripts\pyinstaller.exe --noconfirm --clean --onedir --console --name zyper-listener --collect-all openwakeword --collect-all onnxruntime --distpath wakeword-sidecar/dist --workpath wakeword-sidecar/build --specpath wakeword-sidecar wakeword-sidecar/listener.py

# 2. Build both NSIS (.exe) and MSI (.msi) installers into desktop/release/
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
npm run dist
```

Other packaging scripts in [desktop/package.json](desktop/package.json):
- `npm run dist:exe` — build NSIS `.exe` installer only
- `npm run dist:msi` — build `.msi` installer only

---

## Configuration Reference

| Variable | Location | Purpose |
| :--- | :--- | :--- |
| `NEBIUS_API_KEY` | `backend/.env` or `%APPDATA%\zyper\.env` | Primary LLM reasoning & tool calling |
| `GROQ_API_KEY` | `backend/.env` or `%APPDATA%\zyper\.env` | Voice transcription via Groq Whisper |
| `GOOGLE_API_KEY` | `backend/.env` or `%APPDATA%\zyper\.env` | Gemini Vision fallback for desktop UI clicks |
| `REDIS_URL` | `backend/.env` | Optional Redis connection for chat history memory |
| `OPENWAKEWORD_BUILTIN_MODEL` | `desktop/.env` | `"none"` (default `"Hyy Zypee"` via SAPI) or `hey_jarvis`, `alexa`, etc. |
| `OPENWAKEWORD_THRESHOLD` | `desktop/.env` | Wake-word detection threshold (`0.05`–`0.95`, default `0.25`) |
| `MIC_DEVICE_INDEX` | `desktop/.env` | Input device index (`-1` = system default mic) |

---

## License

Licensed under the [MIT License](LICENSE).
