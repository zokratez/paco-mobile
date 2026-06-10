import { getSupabase } from "../supabase";
import type {
  TTSSynthesisRequest,
  TTSSynthesisResult,
  TTSProvider,
} from "./tts-provider";
import { routeTTSIntent } from "./tts-provider";

const DEFAULT_WEB_BASE_URL = "https://www.pacopeptide.com";

const STUB_REPLY_ES =
  "Voz de El Fantasma preparada. Aun no reproduzco audio real hasta que Sam abra el gasto y Claude verifique el costo.";
const STUB_REPLY_EN =
  "El Fantasma voice is prepared. I do not play real audio until Sam opens the spend gate and Claude verifies cost.";

export const stubFantasmaTTSProvider: TTSProvider = {
  async synthesize(request: TTSSynthesisRequest): Promise<TTSSynthesisResult> {
    return {
      kind: "stub",
      audioUrl: null,
      mimeType: null,
      durationMs: null,
      transcript: request.locale === "en" ? STUB_REPLY_EN : STUB_REPLY_ES,
    };
  },
  async stop() {
    // The stub has no playback handle. Real providers release audio here.
  },
};

export function createViaFantasmaTTSProvider(): TTSProvider {
  let activeAbortController: AbortController | null = null;

  return {
    async synthesize(request: TTSSynthesisRequest): Promise<TTSSynthesisResult> {
      const {
        data: { session },
      } = await getSupabase().auth.getSession();
      if (!session?.access_token) {
        throw new Error(
          request.locale === "en"
            ? "Sign in to hear El Fantasma."
            : "Inicia sesion para escuchar a El Fantasma.",
        );
      }

      activeAbortController?.abort();
      activeAbortController = new AbortController();

      const baseUrl =
        process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, "") ??
        DEFAULT_WEB_BASE_URL;
      const route = routeTTSIntent({
        intent: request.intent,
        locale: request.locale,
      });

      const response = await fetch(`${baseUrl}/api/fantasma/tts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          "Content-Type": "application/json",
        },
        signal: activeAbortController.signal,
        body: JSON.stringify({
          text: request.text,
          locale: request.locale,
          intent: request.intent,
          voiceKey: route.voiceKey,
          rateLimitKey: route.rateLimitKey,
          requestId: request.requestId,
        }),
      });

      if (response.status === 429) {
        throw new Error(
          request.locale === "en"
            ? "Voice limit reached for today."
            : "Limite de voz alcanzado por hoy.",
        );
      }
      if (!response.ok) {
        throw new Error(
          request.locale === "en"
            ? `Voice unavailable (${response.status}).`
            : `Voz no disponible (${response.status}).`,
        );
      }

      const payload = (await response.json()) as TTSSynthesisResult;
      return payload;
    },
    async stop() {
      activeAbortController?.abort();
      activeAbortController = null;
    },
  };
}

export function createFantasmaTTSProvider({
  mode = "stub",
}: {
  mode?: "stub" | "via";
} = {}): TTSProvider {
  if (mode === "via") return createViaFantasmaTTSProvider();
  return stubFantasmaTTSProvider;
}

