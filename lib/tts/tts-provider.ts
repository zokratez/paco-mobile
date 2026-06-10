export type TTSLocale = "es" | "en";

export type TTSIntent =
  | "fantasma_observation"
  | "fantasma_chat_reply"
  | "fantasma_goal_nudge"
  | "fantasma_celebration";

export type TTSRoute = {
  provider: "stub" | "via";
  voiceKey: "fantasma_es" | "fantasma_en";
  rateLimitKey: "rl:fantasma-tts";
};

export type TTSSynthesisRequest = {
  text: string;
  locale: TTSLocale;
  intent: TTSIntent;
  requestId?: string;
};

export type TTSSynthesisResult = {
  kind: "audio" | "stub";
  audioUrl: string | null;
  mimeType: "audio/mpeg" | "audio/wav" | null;
  durationMs: number | null;
  transcript: string;
};

export type TTSProvider = {
  synthesize(request: TTSSynthesisRequest): Promise<TTSSynthesisResult>;
  stop(): Promise<void>;
};

export function routeTTSIntent({
  intent,
  locale,
}: {
  intent: TTSIntent;
  locale: TTSLocale;
}): TTSRoute {
  const voiceKey = locale === "en" ? "fantasma_en" : "fantasma_es";

  switch (intent) {
    case "fantasma_goal_nudge":
    case "fantasma_celebration":
    case "fantasma_observation":
    case "fantasma_chat_reply":
    default:
      return {
        provider: "stub",
        voiceKey,
        rateLimitKey: "rl:fantasma-tts",
      };
  }
}

