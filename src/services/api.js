import { File } from 'expo-file-system';
import { API_URL } from '../config';

/**
 * Convert an ArrayBuffer to a base64 string.
 */
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// ─── Health Check ───────────────────────────────────────────────────────────────
/**
 * GET /health
 * @returns {Promise<{ status: string, version: string }>}
 */
export async function healthCheck() {
  const url = `${API_URL}/health`;
  console.log('[API] GET', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Health check failed: ${res.status}`);
  return res.json();
}

// ─── Get Modes ──────────────────────────────────────────────────────────────────
/**
 * GET /modes
 * @returns {Promise<{ modes: string[] }>}
 */
export async function getModes() {
  const url = `${API_URL}/modes`;
  console.log('[API] GET', url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Get modes failed: ${res.status}`);
  return res.json();
}

// ─── Voice Chat ─────────────────────────────────────────────────────────────────
/**
 * Reads an audio file from disk, base64-encodes it, and POSTs it to
 * the /voice-chat endpoint.
 *
 * @param {string}  uri       – local file URI returned by the recorder
 * @param {string}  mode      – "chat" | "music" | "search" | "custom"
 * @param {object}  [opts]    – optional overrides
 * @param {string}  [opts.language]       – ISO-639-1 code (auto-detected if omitted)
 * @param {string}  [opts.system_prompt]  – custom system prompt (chat mode only)
 * @param {number}  [opts.max_tokens]     – max LLM tokens (default 1024)
 * @param {number}  [opts.temperature]    – LLM temperature (default 0.7)
 *
 * @returns {Promise<{
 *   mode: string,
 *   response_audio_base64: string | null,
 *   transcribed_text: string,
 *   response_text: string,
 *   detected_language: string,
 *   detected_language_name: string,
 * }>}
 */
export async function sendVoiceChat(uri, mode, opts = {}) {
  const url = `${API_URL}/voice-chat`;

  // 1. Read & encode the audio file
  console.log('[API] Reading audio file:', uri);
  let base64Audio;
  try {
    const file = new File(uri);
    const buffer = await file.arrayBuffer();
    base64Audio = arrayBufferToBase64(buffer);
    console.log('[API] Audio encoded — base64 length:', base64Audio.length);
  } catch (fileError) {
    console.error('[API] Failed to read audio file:', fileError);
    throw new Error(`Failed to read audio file: ${fileError.message}`);
  }

  // 2. Build request body (VoiceChatRequest)
  const body = {
    mode,
    voice_base64: base64Audio,
  };
  if (opts.language)      body.language = opts.language;
  if (opts.system_prompt) body.system_prompt = opts.system_prompt;
  if (opts.max_tokens)    body.max_tokens = opts.max_tokens;
  if (opts.temperature != null) body.temperature = opts.temperature;

  // 3. Send
  console.log('[API] POST', url, '— mode:', mode);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    console.log('[API] Response status:', response.status);

    if (!response.ok) {
      let detail = 'Unknown error';
      try {
        const errJson = await response.json();
        detail = errJson.detail || JSON.stringify(errJson);
      } catch {
        detail = await response.text().catch(() => 'Unknown error');
      }
      throw new Error(`Server responded with ${response.status}: ${detail}`);
    }

    const json = await response.json();
    console.log('[API] Success — mode:', json.mode,
      '| transcribed:', json.transcribed_text?.slice(0, 80),
      '| response:', json.response_text?.slice(0, 80),
      '| has audio:', !!json.response_audio_base64,
      '| lang:', json.detected_language_name);
    return json;
  } catch (fetchError) {
    if (fetchError.message?.startsWith('Server responded')) throw fetchError;
    console.error('[API] Network error:', {
      message: fetchError.message,
      name: fetchError.name,
      url,
      mode,
      audioSize: base64Audio?.length ?? 0,
    });
    throw new Error(
      `Network request to ${url} failed: ${fetchError.message}. ` +
      `Make sure the server is running and the device can reach it. ` +
      `(Hint: "localhost" on a phone means the phone itself — use your computer's LAN IP instead.)`
    );
  }
}
