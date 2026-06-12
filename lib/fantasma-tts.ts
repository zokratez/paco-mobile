import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";
import { File, Paths } from "expo-file-system";

import { getSupabase } from "./supabase";

const DEFAULT_WEB_BASE_URL = "https://www.pacopeptide.com";

type FantasmaTtsErrorCode = "trial_expired" | "unauthorized" | "generic";

export class FantasmaTtsError extends Error {
  code: FantasmaTtsErrorCode;
  status?: number;

  constructor(code: FantasmaTtsErrorCode, message: string, status?: number) {
    super(message);
    this.name = "FantasmaTtsError";
    this.code = code;
    this.status = status;
  }
}

let activePlayer: AudioPlayer | null = null;
let activeFile: File | null = null;
let activeSubscription: { remove: () => void } | null = null;

function currentLocale(): "es" | "en" {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

function ttsErrorMessage(code: unknown, locale: "es" | "en") {
  if (code === "trial_expired") {
    return locale === "en"
      ? "Your El Fantasma trial messages ended. Go Pro to hear this voice."
      : "Tus mensajes de prueba de El Fantasma terminaron. Hazte Pro para escuchar esta voz.";
  }
  if (code === "unauthorized") {
    return locale === "en"
      ? "Sign in to hear El Fantasma."
      : "Inicia sesión para escuchar a El Fantasma.";
  }
  return locale === "en"
    ? "El Fantasma could not play audio. Try again."
    : "El Fantasma no pudo reproducir audio. Inténtalo de nuevo.";
}

function ttsErrorCode(code: unknown): FantasmaTtsErrorCode {
  if (code === "trial_expired") return "trial_expired";
  if (code === "unauthorized") return "unauthorized";
  return "generic";
}

async function cleanupCurrentPlayback() {
  try {
    activeSubscription?.remove();
    activePlayer?.pause();
    activePlayer?.remove();
  } catch {
    // Best-effort cleanup only.
  }

  try {
    if (activeFile?.exists) activeFile.delete();
  } catch {
    // Cache cleanup should never block the UI.
  }

  activeSubscription = null;
  activePlayer = null;
  activeFile = null;
}

export async function stopFantasmaTts() {
  await cleanupCurrentPlayback();
}

export async function speakFantasmaReply(text: string, onFinished?: () => void) {
  const locale = currentLocale();
  const cleanText = text.replace(/\s+/g, " ").trim();
  if (!cleanText) return;

  const {
    data: { session },
  } = await getSupabase().auth.getSession();
  if (!session?.access_token) {
    throw new FantasmaTtsError("unauthorized", ttsErrorMessage("unauthorized", locale));
  }

  const baseUrl =
    process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, "") ??
    DEFAULT_WEB_BASE_URL;
  const ttsUrl = `${baseUrl}/api/fantasma/tts`;

  console.log("[fantasma-tts] POST", ttsUrl, "session", Boolean(session.access_token));
  const response = await fetch(ttsUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: cleanText }),
  });
  console.log("[fantasma-tts] status", response.status);

  const payload = (await response.json().catch(() => ({}))) as {
    audio_base64?: string;
    error?: string;
  };

  if (!response.ok) {
    const code = ttsErrorCode(payload.error);
    throw new FantasmaTtsError(code, ttsErrorMessage(code, locale), response.status);
  }
  if (!payload.audio_base64) {
    throw new FantasmaTtsError("generic", ttsErrorMessage("generic", locale));
  }

  await cleanupCurrentPlayback();
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
    shouldRouteThroughEarpiece: false,
  });

  const file = new File(Paths.cache, `paco-fantasma-tts-${Date.now()}.mp3`);
  file.create({ overwrite: true });
  file.write(payload.audio_base64, { encoding: "base64" });

  const player = createAudioPlayer({ uri: file.uri }, { keepAudioSessionActive: false });
  activeFile = file;
  activePlayer = player;
  activeSubscription = player.addListener("playbackStatusUpdate", (status) => {
    if (status.didJustFinish) {
      void cleanupCurrentPlayback().finally(() => onFinished?.());
    }
  });
  player.play();
}
