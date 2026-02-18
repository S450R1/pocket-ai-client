# Pocket AI — Mobile Client

A React Native (Expo) mobile app that captures voice input and sends it to the Pocket AI backend for processing.

## What It Does

Pocket AI turns your phone into a voice-powered assistant. Press a button, speak, and get an AI-generated response — either as text or spoken audio.

### Modes

| Mode       | Description                                                        |
| ---------- | ------------------------------------------------------------------ |
| **Chat**   | Voice → transcription → LLM response → speech (voice-to-voice AI) |
| **Search** | Voice → web search → LLM summary → speech                         |
| **Music**  | Voice → find matching music on YouTube → play audio                |
| **Custom** | Reserved for future extensions                                     |

## Tech Stack

- **Expo SDK 54** / React Native
- **expo-audio** — microphone recording & audio playback
- **expo-file-system** — base64 encoding / temp file management
- **expo-linear-gradient** / **expo-haptics** — UI polish
- **React Navigation** — screen routing

## Getting Started

```bash
npm install
npx expo start
```

Scan the QR code with Expo Go on your device.

## API

The app communicates with a backend server via:

- `POST /voice-chat` — send a mode + base64-encoded voice → receive transcription, text response, and optional audio response
- `GET /health` — liveness check
- `GET /modes` — list supported modes

Configure the backend URL in `src/config.js`.
