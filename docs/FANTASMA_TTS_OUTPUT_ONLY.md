# El Fantasma TTS output-only scaffold

Status: dormant. Draft PR only. No paid calls, no microphone, no autoplay, no permissions.

## Provider contract

- `lib/tts/tts-provider.ts` defines `TTSProvider`, `TTSIntent`, and routing.
- `lib/tts/fantasma-tts.ts` defaults to `stubFantasmaTTSProvider`.
- The real path is `createViaFantasmaTTSProvider()`, which posts to the existing web backend.

## Backend route contract

Future via route:

```text
POST /api/fantasma/tts
Authorization: Bearer <Supabase access token>
```

Body:

```json
{
  "text": "string",
  "locale": "es",
  "intent": "fantasma_chat_reply",
  "voiceKey": "fantasma_es",
  "rateLimitKey": "rl:fantasma-tts",
  "requestId": "optional-client-id"
}
```

Response:

```json
{
  "kind": "audio",
  "audioUrl": "signed-or-transient-url",
  "mimeType": "audio/mpeg",
  "durationMs": 1200,
  "transcript": "string"
}
```

## Spend gate

The backend route must keep all provider keys server-side and enforce
`rl:fantasma-tts`. Failed provider calls must not burn quota. Real TTS remains
stubbed until Sam funds the account and Claude verifies one spoken reply plus
the per-reply cost.

## UI handoff

`components/tts/fantasma-message-audio-button.tsx` is a reusable speaker button
that supports tap-to-play, tap-to-stop, and stopping any existing playback when
a new message starts. It is not mounted in this phase because the overnight rail
forbids touching the Fantasma chat files from piece 1.

