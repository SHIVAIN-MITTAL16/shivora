<p align="center">
  <img src="web-v2/src/image.png" alt="SHIVORA — MonteCarlo Systems | Scaler × Wispr Flow | Everyday Access" width="100%">
</p>

# SHIVORA
### An intelligence that grows with you.

**A voice-first everyday companion for Bharat.** SHIVORA helps people turn ordinary spoken requests into clear plans, reminders and practical next steps—without navigating a maze of forms.

<p align="center">
  <a href="https://github.com/SHIVAIN-MITTAL16/shivora"><img src="https://img.shields.io/badge/status-hackathon%20prototype-0f766e" alt="Hackathon prototype"></a>
  <a href="https://github.com/SHIVAIN-MITTAL16/shivora"><img src="https://img.shields.io/badge/platform-Android%20%7C%20Web-111827" alt="Android and Web"></a>
  <a href="https://www.docker.com/"><img src="https://img.shields.io/badge/run-Docker%20Compose-2496ED?logo=docker&logoColor=white" alt="Docker Compose"></a>
  <a href="https://wisprflow.ai/"><img src="https://img.shields.io/badge/voice%20input-Wispr%20Flow-6D5CE8" alt="Wispr Flow"></a>
</p>

---

## The idea

India does not need another interface that assumes everyone is comfortable typing, navigating complex menus or completing long forms. People already know what they want to do; the interface should make it easier to express that intent.

SHIVORA explores a simpler interaction:

**Speak naturally → clarify what is missing → review the proposed action → approve → act.**

It is designed around everyday access: helping students organise study, helping working adults plan finances and commitments, and helping older adults manage user-provided medicine reminders.

This is a focused prototype, not a claim that every digital task can already be completed by voice.

## Built for Bharat | Scaler × Wispr Flow

SHIVORA is aligned with the **Everyday Access** theme of the *India Runs on Voice — Build for Bharat* hackathon by Scaler and Wispr Flow.

The track highlights independence and easier access to digital tools for older adults and people with disabilities. SHIVORA approaches that challenge through conversational, low-friction everyday workflows: users can dictate a request instead of composing a detailed form, answer follow-up questions, and approve a clearly presented action.

**Why voice matters:** speech can reduce the effort of entering information, particularly when typing or navigating multi-step interfaces is a barrier. Voice input is not a complete accessibility solution by itself, so SHIVORA retains visible review, editing and approval controls.

- Hackathon: [India Runs on Voice — Scaler × Wispr Flow](https://hackos.scaler.com/wispr/)
- Theme and tracks: [Build for Bharat](https://hackos.scaler.com/wispr/dashboard.html)
- Voice input: [Get Wispr Flow](https://wisprflow.ai/)

## Wispr Flow × SHIVORA

<p align="center">
  <strong>Talk naturally. Let Wispr Flow handle dictation. Let SHIVORA organise the next step.</strong>
</p>

Wispr Flow is an important part of the intended voice-first experience. On a supported Android device, a user selects the SHIVORA text composer, invokes **Wispr Flow** as the keyboard/dictation input, speaks naturally, and the dictated text appears in SHIVORA. SHIVORA then interprets supported details locally, asks for missing information where needed, and presents a proposal for review.

**The distinction matters:**
- **Wispr Flow** provides external voice-to-text dictation through the device input method.
- **SHIVORA** handles the resulting text and its supported planning/reminder workflows.
- SHIVORA does **not** embed the Wispr Flow SDK, control Wispr's microphone, or claim to provide its own speech recognition.
- Wispr Flow availability and language support depend on the installed app, device and its configuration.

We encourage builders to try [Wispr Flow](https://wisprflow.ai/) and experience how voice dictation can make existing tools easier to use. Learn more about the hackathon at [Scaler × Wispr Flow](https://hackos.scaler.com/wispr/).

## What SHIVORA can do today

| Everyday need | What the prototype does |
|---|---|
| **Student Planner** | Turns study requests into an editable seven-day plan, asks for missing details, and saves only after approval. |
| **Professional Finance & Weekly Planner** | Organises user-entered income, expenses, EMI and savings goals; calculates summaries and drafts a week plan from supplied commitments. |
| **Medicine Reminder** | Helps a user or caregiver create a reminder from supplied medicine instructions; asks for missing time or recurrence and requires approval before scheduling. It does not provide medical advice. |
| **Everyday task planning** | Converts supported requests into structured, reviewable task proposals. |
| **Floating Assistant (Android)** | Provides a draggable, system-level entry point after the user explicitly grants overlay permission. |

### A simple interaction model

1. **Express:** type a request or dictate it using Wispr Flow.
2. **Understand:** SHIVORA applies supported local parsing rules.
3. **Clarify:** if a required detail is missing, SHIVORA asks a follow-up instead of guessing.
4. **Review:** inspect and edit the proposed plan or reminder.
5. **Approve:** explicitly confirm before saving or scheduling.
6. **Use:** access saved plans or, on Android, receive native reminders where permissions and device settings allow.

## How it is built

```text
User speaks
    │
    ▼
Wispr Flow (external keyboard dictation on Android)
    │
    ▼
SHIVORA composer
    │
    ▼
Local, deterministic intent parsing
    │
    ├── Missing detail? ──► Ask a follow-up
    │
    ▼
Review and edit proposal
    │
    ▼
Explicit user approval
    │
    ├── Web ──► Browser-local storage
    │
    └── Android ──► Secure WebView bridge
                       │
                       ▼
                 Native reminder engine
                 SQLite · AlarmManager
                 Notifications · Android TTS
```

### Technology

- **Android:** Kotlin, Jetpack Compose, AndroidX WebKit, AlarmManager, Android notifications, SQLite and Android Text-to-Speech.
- **Web interface:** React 19, TypeScript, Vite, Tailwind CSS and Motion.
- **Delivery:** Docker Compose and Nginx.
- **Testing:** Node.js built-in test runner and Gradle/JUnit unit tests.

## Run it

### One-command Docker launch

Requirements: Docker Engine or Docker Desktop with the Docker Compose plugin.

From the repository root:

```bash
docker compose up --build
```

Open **http://localhost:3000**.

Check service health:

```bash
docker compose ps
```

The health endpoint is **http://localhost:3000/healthz**.

Stop the app:

```bash
docker compose down
```

Docker serves the browser-based `web-v2` application through Nginx. It does not run an Android emulator or provide Android-only services.

### Run the web app in development

Requirements: Node.js 22+ and npm.

```bash
cd web-v2
npm ci
npm run dev
```

For tests and a production build:

```bash
npm test
npm run build
```

Vite normally serves the development app at **http://localhost:5173**.

### Build the Android app

Requirements: Android Studio/Android SDK and a supported JDK.

From the repository root in Windows PowerShell:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
.\gradlew.bat :app:testDebugUnitTest
.\gradlew.bat :app:assembleDebug
```

The debug APK is generated at:

```text
app/build/outputs/apk/debug/app-debug.apk
```

To run instrumentation tests, connect an Android device or start an emulator visible to ADB:

```powershell
.\gradlew.bat :app:connectedDebugAndroidTest
```

## Android and browser: what is different?

| Capability | Android app | Browser / Docker demo |
|---|---:|---:|
| Conversational planning workflows | Yes | Yes |
| Wispr Flow keyboard dictation | Through supported Android keyboard setup | Depends on device/browser input method |
| Save approved plans locally | App-local storage | Browser local storage |
| Native scheduled reminders | Yes, with permissions | No |
| Android notifications and TTS | Yes, subject to device settings | No |
| System-wide Floating Assistant | Yes, after overlay permission | No |
| Bank connection or transaction import | No | No |

## Important limitations and responsible use

- SHIVORA currently uses **deterministic local parsing**, not a general-purpose LLM. It supports defined patterns and may ask users to clarify or correct extracted information.
- No OpenAI Whisper integration, cloud inference, paid AI API, backend account system or cross-device sync is included.
- Wispr Flow is an external dictation tool; it is not bundled as an SDK integration.
- Android reminder delivery depends on notification permission, exact-alarm access where applicable, Android version and manufacturer battery-management settings.
- The Floating Assistant requires explicit display-over-other-apps permission. It is not unrestricted phone control and does not inspect other apps' screens or use AccessibilityService.
- Medicine reminders use instructions entered by the user or caregiver. SHIVORA does not diagnose, prescribe, recommend medicines or change dosage.
- Finance summaries are calculated only from user-entered figures. SHIVORA does not connect to bank accounts or retrieve transactions.
- Browser local storage is not encrypted or synced by SHIVORA. Do not enter highly sensitive information into the demo.
- This is a working hackathon prototype; not every workflow is available in every platform mode.

## Project structure

```text
.
├── app/                 # Native Android app (Kotlin / Compose)
├── web-v2/              # Current React + TypeScript application
│   ├── src/              # UI and local workflow logic
│   ├── tests/            # Web workflow and UI tests
│   ├── Dockerfile
│   └── docker-compose.yml
├── web/                 # Earlier web implementation
└── README.md
```

The Android Gradle build packages the production assets generated from `web-v2`. The older `web` directory is retained and is not the current Android web bundle source.

## Team | MonteCarlo Systems

| Member | Role |
|---|---|
| **Shivain Mittal** | Team Leader |
| **Charvi Manola** | Team Member |
| **Jiya Anand** | Team Member |

## Links

- **GitHub:** [SHIVORA repository](https://github.com/SHIVAIN-MITTAL16/shivora)
- **Wispr Flow:** [Official website and download](https://wisprflow.ai/)
- **Hackathon:** [India Runs on Voice — Scaler × Wispr Flow](https://hackos.scaler.com/wispr/)

## Credits

The Presence gallery interaction adapts Skiper UI's free **ExpandOnHover (Skiper 52)** source. Attribution is retained here as required by the supplied source reference. The source's sample illustrations are not used.

---

<p align="center">
  **SHIVORA — An intelligence that grows with you.**<br>
  Built by MonteCarlo Systems for a more accessible, voice-first everyday experience.
</p>
