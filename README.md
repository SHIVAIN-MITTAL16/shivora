# SHIVORA

SHIVORA is a voice-first personal companion for everyday planning, reminders and locally stored personal workflows. The Android application combines a Kotlin + Jetpack Compose native shell with the React `web-v2` experience inside a trusted WebView. The current web-v2 UI is the canonical product interface; the older `web` directory and dated `web-backup-*` directory are retained project files and are not the Android bundle source.

## Problem and solution

People often need a quick way to turn spoken, informal requests into clear next steps without filling out long forms or depending on a paid AI service. SHIVORA accepts typed text or device keyboard dictation, applies deterministic local parsing, asks for missing details when needed, and presents actions for review. Saving and native reminder scheduling remain gated behind explicit approval.

## Main capabilities

- Talk and Everyday task planning, with proposal review, editing, approval, local persistence and native reminder controls.
- Medicine reminder workflow in Everyday. It uses only user- or caregiver-provided instructions, asks for a missing time or recurrence, and requires approval before Android scheduling. It does not advise on medication or dosage.
- Native Android reminders using the existing secure WebView message bridge, SQLite storage, AlarmManager, Android notifications and optional Android Text-to-Speech. Android permissions and device power management affect delivery.
- SHIVORA Floating Assistant overlay, activated only after the user grants display-over-other-apps permission.
- Student Planner with deterministic local extraction, editable seven-day drafts and approval-gated local storage.
- Professional Finance & Weekly Planner with deterministic calculations from user-provided data, editable plans and approval-gated local storage. It does not connect to banks or import transactions.
- Memory workflows with explicit user actions and local browser storage.

## Architecture

- `app/`: Kotlin Android application, Compose/native shell, WebView host, secure bridge, native reminder engine and Floating Assistant service.
- `web-v2/`: React + TypeScript + Vite interface, local intelligence/planning modules, tests and production Docker web demo. Android builds and packages this directory's production assets.
- `web/` and `web-backup-*`: earlier web assets retained in the project; not packaged by the current Android Gradle task.
- Reminder proposals are created in web-v2, reviewed and approved in Everyday, then dispatched through the allow-listed Android WebView bridge. Native scheduling and notification delivery stay in the existing Android engine.

## Technology stack

Kotlin, Jetpack Compose, AndroidX WebKit, Android AlarmManager/notifications/Text-to-Speech, React, TypeScript, Vite, Node.js, Nginx and Docker Compose. Web tests use Node's built-in test runner; Android uses Gradle/JUnit tests, with instrumentation tests requiring a connected device or emulator.

## Team — MonteCarlo Systems

- Shivain Mittal — Team Leader
- Charvi Manola
- Jiya Anand

## Requirements

- Web: Node.js 22+ and npm.
- Android: Android Studio/SDK components required by the Gradle project and a supported JDK. Set `ANDROID_HOME`/`ANDROID_SDK_ROOT` to the installed SDK location.
- Docker demo: Docker Engine/Desktop with the Docker Compose plugin.

No paid APIs, API keys, cloud services, banking credentials or AI service are needed to build or run the included workflows.

## Run the web application

From the project root:

```powershell
cd web-v2
npm ci
npm test
npm run build
npm run dev
```

Vite prints the local development URL, normally `http://localhost:5173`. In Windows PowerShell, use `npm.cmd` if the execution policy prevents running `npm.ps1`.

## Run the Docker web demo

From the project root:

```powershell
cd web-v2
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). Verify the container and health endpoint:

```powershell
docker compose ps
Invoke-WebRequest http://localhost:3000/healthz
```

Stop the demo with `docker compose down`. Docker runs the static web-v2 demo behind Nginx; it does not run an Android emulator, APK, AlarmManager, native notifications, Android Text-to-Speech or the Floating Assistant overlay. Browser mode does not fake native scheduling.

## Build and test Android

From the project root in PowerShell:

```powershell
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
.\gradlew.bat :app:testDebugUnitTest
.\gradlew.bat :app:assembleDebug
```

The debug APK is written to `app\build\outputs\apk\debug\app-debug.apk`. For instrumentation tests, start an emulator or connect a device visible to `adb`, then run:

```powershell
.\gradlew.bat :app:connectedDebugAndroidTest
```

The Gradle Android build invokes the web-v2 production build and bundles its assets into the app.

## Dictation, speech and AI distinctions

- **Wispr Flow** is supported only as an external Android keyboard/device dictation option that inserts text into SHIVORA's composer. SHIVORA does not integrate the Wispr Flow SDK or control its microphone.
- **Android Text-to-Speech** is a native, optional read-aloud feature for reminder notifications. It is separate from dictation and depends on Android voices, permissions and background-service restrictions.
- **OpenAI Whisper** is not integrated. SHIVORA does not upload audio or provide its own speech recognition.
- There is no configured LLM or cloud AI service. Parsing and planner calculations are deterministic local logic, not an AI claim.

## Web and native capability differences

The browser/Docker demo can exercise the web workflows and local browser storage, but browser mode does not schedule background reminders, show Android notifications, run Android Text-to-Speech, provide Android permissions or display a system-wide Floating Assistant. The Android application uses local app storage plus its native reminder engine. Browser local storage is not encrypted or synced by SHIVORA; avoid highly sensitive data. Finance calculations use only details the user supplies and do not access bank accounts or transactions.

## Current limitations and external dependencies

- Natural-language understanding is deterministic and limited to supported local patterns; users may need to clarify or edit extracted details.
- Reminder delivery is subject to notification permission, exact-alarm access, Android version and manufacturer battery-management behavior. Android may delay inexact alarms.
- The Floating Assistant requires explicit overlay permission and is not unrestricted phone control. SHIVORA does not inspect other applications' screens, use AccessibilityService, or record audio in the background.
- Wispr Flow availability depends on the device and installed keyboard. Android Text-to-Speech voice availability depends on the device.
- There is no backend, account sync, bank connection, calendar integration, OpenAI Whisper, paid API or cloud inference.
- Docker requires Docker Engine and may download the public Node/Nginx base images on first build.

## Third-party attribution

The Presence gallery interaction is adapted from Skiper UI's free ExpandOnHover source (Skiper 52), with attribution required by the supplied source reference. Sample illustrations from that source are not used.
