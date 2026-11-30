# SHIVORA web-v2

This directory contains the current React and TypeScript application. Android bundles its production build in a trusted local WebView. The Docker demo serves the same web build in a browser; it does not run Android or provide Android-only services.

## Run locally

Requirements: Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Vite prints the development URL (normally `http://localhost:5173`). For a production build:

```sh
npm test
npm run build
```

On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`.

## Docker web demo

From this directory:

```sh
docker compose up --build -d
```

Open [http://localhost:3000](http://localhost:3000). Check the health endpoint with `curl http://localhost:3000/healthz` or PowerShell's `Invoke-WebRequest http://localhost:3000/healthz`. The service builds the app in a Node stage and serves static output through Nginx. No paid API, key, cloud service, or secret is required.

Stop the demo with:

```sh
docker compose down
```

Docker runs only the web demo. It does not run the Android app, an emulator, AlarmManager, native notifications, Android Text-to-Speech, or a Floating Assistant overlay. Browser mode does not fake native reminder scheduling.

## Current integrations and limitations

- Talk accepts typed text and Android keyboard dictation, including Wispr Flow when installed and enabled on the device. This is keyboard dictation; there is no Wispr Flow SDK integration.
- SHIVORA does not integrate OpenAI Whisper, an LLM, a backend, or cloud inference. Planner and finance understanding uses deterministic local logic and may ask for clarification or need user correction.
- The browser demo stores approved planner data in browser local storage. It has no native background reminder delivery, bank connectivity, transaction import, or cross-device sync.
- The Android app uses the existing secure WebView bridge and native reminder engine for approved reminders. Delivery depends on Android notification/alarm permissions and device power-management behavior. Android Text-to-Speech is separate from keyboard dictation and is optional.
- Floating Assistant requires the user's explicit Android display-over-other-apps permission. It does not read other applications' screens or use AccessibilityService.
- Local browser storage is not encrypted or synced by SHIVORA. Do not put highly sensitive details in the demo.

## Motion source attribution

The Presence gallery interaction is adapted from Skiper UI's free ExpandOnHover source (Skiper 52). Attribution is required by the supplied source reference. Its sample illustrations are not used.
