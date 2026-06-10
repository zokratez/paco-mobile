import React, { useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  ViewStyle,
} from "react-native";

import { COLORS, RADIUS } from "../../constants/theme";
import { createFantasmaTTSProvider } from "../../lib/tts/fantasma-tts";
import type {
  TTSIntent,
  TTSLocale,
  TTSProvider,
} from "../../lib/tts/tts-provider";

type PlaybackState = "idle" | "loading" | "playing" | "error";

let stopActivePlayback: (() => void) | null = null;

export function FantasmaMessageAudioButton({
  text,
  intent,
  locale = "es",
  provider = createFantasmaTTSProvider(),
  style,
}: {
  text: string;
  intent: TTSIntent;
  locale?: TTSLocale;
  provider?: TTSProvider;
  style?: ViewStyle;
}) {
  const [state, setState] = useState<PlaybackState>("idle");
  const playbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (playbackTimer.current) clearTimeout(playbackTimer.current);
    playbackTimer.current = null;
    void provider.stop();
    setState("idle");
  };

  const play = async () => {
    if (state === "playing" || state === "loading") {
      stop();
      return;
    }

    stopActivePlayback?.();
    stopActivePlayback = stop;
    setState("loading");

    try {
      const result = await provider.synthesize({
        text,
        intent,
        locale,
      });

      setState("playing");

      // Until the paid provider is funded, the stub simulates output without audio.
      const simulatedDurationMs = result.durationMs ?? 900;
      playbackTimer.current = setTimeout(() => {
        setState("idle");
        if (stopActivePlayback === stop) stopActivePlayback = null;
      }, simulatedDurationMs);
    } catch {
      setState("error");
      playbackTimer.current = setTimeout(() => setState("idle"), 1800);
    }
  };

  const label =
    state === "playing"
      ? locale === "en"
        ? "Stop"
        : "Detener"
      : locale === "en"
        ? "Listen"
        : "Escuchar";

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={play}
      style={({ pressed }) => [
        styles.button,
        pressed && styles.buttonPressed,
        style,
      ]}
    >
      {state === "loading" ? (
        <ActivityIndicator color={COLORS.brass} size="small" />
      ) : (
        <Text style={styles.label}>{state === "error" ? "!" : label}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  buttonPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
  label: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
});

