import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  type ScrollView as ScrollViewType,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { COLORS, RADIUS } from "../constants/theme";
import { type UserContextData, useSharedUserContext } from "../contexts/user-context";
import {
  activeFantasmaProvider,
  FantasmaProviderError,
  type FantasmaMessage,
  type FantasmaProposedAction,
} from "../lib/fantasma-provider";
import { speakFantasmaReply, stopFantasmaTts } from "../lib/fantasma-tts";
import { logFood, logWater, logWeight } from "../lib/logging";

function currentLocale(): "es" | "en" {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

function trialExpiredCopy(locale: "es" | "en") {
  if (locale === "en") {
    return {
      title: "El Fantasma trial ended",
      body: "Your trial messages ended. Go Pro to keep this inner voice open.",
      action: "Go Pro",
      placeholder: "Native Pro checkout arrives with SAM-71.",
    };
  }

  return {
    title: "TU PRUEBA DE EL FANTASMA TERMINÓ",
    body: "Tus mensajes de prueba terminaron. Hazte Pro para seguir la conversación.",
    action: "Hazte Pro",
    placeholder: "El pago nativo llega con SAM-71.",
  };
}

function trialRemainingLine(remaining: number) {
  if (remaining === 1) return "Te queda 1 mensaje de prueba.";
  return `Te quedan ${remaining} mensajes de prueba.`;
}

function actionPrompt(action: FantasmaProposedAction) {
  if (action.type === "water") return `¿Registro ${Math.round(action.amountMl)} ml de agua?`;
  if (action.type === "weight") return `¿Registro ${action.weightKg.toFixed(1)} kg?`;
  return `¿Registro ${action.description}?`;
}

function voiceCopy(locale: "es" | "en") {
  if (locale === "en") {
    return {
      listen: "Listen",
      loading: "Loading voice...",
      playing: "Playing",
      stop: "Stop",
      error: "Voice could not play. Try again.",
    };
  }

  return {
    listen: "Escuchar",
    loading: "Cargando voz...",
    playing: "Reproduciendo",
    stop: "Detener",
    error: "No se pudo reproducir la voz. Inténtalo de nuevo.",
  };
}

export function FantasmaChatScreen({
  context,
  observation,
  onBack,
  onOpenPaywall,
}: {
  context: UserContextData;
  observation: string;
  onBack: () => void;
  onOpenPaywall?: () => void;
}) {
  const sharedUserContext = useSharedUserContext();
  const scrollViewRef = useRef<ScrollViewType | null>(null);
  const messageLayoutsRef = useRef<Record<number, { height: number; y: number }>>({});
  const pendingReplyIndexRef = useRef<number | null>(null);
  const [input, setInput] = useState("");
  const [isContextExpanded, setIsContextExpanded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isTrialExpired, setIsTrialExpired] = useState(false);
  const [trialMessagesRemaining, setTrialMessagesRemaining] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ttsLoadingIndex, setTtsLoadingIndex] = useState<number | null>(null);
  const [ttsPlayingIndex, setTtsPlayingIndex] = useState<number | null>(null);
  const [ttsErrors, setTtsErrors] = useState<Record<number, string>>({});
  const [messages, setMessages] = useState<FantasmaMessage[]>([
    {
      role: "assistant",
      content: observation,
    },
  ]);
  const hasConversation = messages.length > 1;
  const contextSummary = `${Math.round(context.proteinG)}g prot · ${Math.round(
    context.waterMl,
  )}ml · ${context.doseCountToday} dosis`;
  const expiredCopy = trialExpiredCopy("es");
  const locale = currentLocale();
  const voice = voiceCopy(locale);

  const scrollToLatest = () => {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    });
  };

  const scrollToMessageTop = (index: number) => {
    requestAnimationFrame(() => {
      const layout = messageLayoutsRef.current[index];
      if (!layout) return;
      scrollViewRef.current?.scrollTo({
        animated: true,
        y: Math.max(0, layout.y - 10),
      });
    });
  };

  const handleMessageLayout = (index: number, event: LayoutChangeEvent) => {
    messageLayoutsRef.current[index] = event.nativeEvent.layout;
    if (pendingReplyIndexRef.current === index) {
      pendingReplyIndexRef.current = null;
      scrollToMessageTop(index);
    }
  };

  useEffect(() => {
    if (pendingReplyIndexRef.current === null) {
      scrollToLatest();
    }
  }, [messages.length]);

  useEffect(() => {
    return () => {
      void stopFantasmaTts();
    };
  }, []);

  const toggleVoice = async (message: FantasmaMessage, index: number) => {
    if (message.role !== "assistant" || !message.content.trim()) return;

    if (ttsPlayingIndex === index || ttsLoadingIndex === index) {
      await stopFantasmaTts();
      setTtsPlayingIndex(null);
      setTtsLoadingIndex(null);
      return;
    }

    setTtsErrors((current) => {
      const next = { ...current };
      delete next[index];
      return next;
    });
    setTtsPlayingIndex(null);
    setTtsLoadingIndex(index);

    try {
      await speakFantasmaReply(message.content, () => {
        setTtsPlayingIndex((current) => (current === index ? null : current));
      });
      setTtsPlayingIndex(index);
    } catch (err) {
      console.error("[fantasma-tts]", err);
      setTtsErrors((current) => ({
        ...current,
        [index]: err instanceof Error ? err.message : voice.error,
      }));
    } finally {
      setTtsLoadingIndex((current) => (current === index ? null : current));
    }
  };

  const send = async () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    const nextMessages: FantasmaMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setInput("");
    setIsSending(true);
    setIsTrialExpired(false);
    setError(null);
    try {
      const reply = await activeFantasmaProvider.send({
        messages: nextMessages,
        observation,
        context,
      });
      setTrialMessagesRemaining(reply.trialMessagesRemaining);
      pendingReplyIndexRef.current = nextMessages.length;
      setMessages([
        ...nextMessages,
        {
          ...reply.message,
          actionState: reply.message.proposedAction ? "pending" : undefined,
        },
      ]);
    } catch (err) {
      if (err instanceof FantasmaProviderError && err.code === "trial_expired") {
        setIsTrialExpired(true);
        setTrialMessagesRemaining(0);
      }
      setError(err instanceof Error ? err.message : "El Fantasma no respondió.");
    } finally {
      setIsSending(false);
    }
  };

  const updateMessageActionState = (
    index: number,
    actionState: NonNullable<FantasmaMessage["actionState"]>,
    actionError: string | null = null,
  ) => {
    setMessages((current) =>
      current.map((message, messageIndex) =>
        messageIndex === index ? { ...message, actionState, actionError } : message,
      ),
    );
  };

  const confirmProposedAction = async (message: FantasmaMessage, index: number) => {
    const action = message.proposedAction;
    if (!action || message.actionState === "logging" || message.actionState === "logged") return;

    updateMessageActionState(index, "logging");
    try {
      if (action.type === "water") {
        await logWater({
          drankAt: new Date(),
          amountMl: action.amountMl,
          note: action.note ?? "Sugerido por El Fantasma",
        });
      } else if (action.type === "food") {
        await logFood({
          eatenAt: new Date(),
          mealType: action.mealType,
          description: action.description,
          calories: action.calories,
          proteinG: action.proteinG,
          carbsG: action.carbsG,
          fatG: action.fatG,
        });
      } else {
        await logWeight({
          measuredAt: new Date(),
          weightKg: action.weightKg,
          waistCm: null,
          bodyFatPct: null,
        });
      }

      await sharedUserContext.refresh();
      updateMessageActionState(index, "logged");
    } catch (err) {
      console.error("[fantasma-action]", err);
      updateMessageActionState(index, "error", "No se pudo registrar. Inténtalo de nuevo.");
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={18}
      style={styles.wrap}
    >
      {hasConversation ? (
        <View style={styles.compactHeader}>
          <Pressable onPress={onBack} style={styles.compactBackButton}>
            <Text style={styles.backText}>Volver</Text>
          </Pressable>
          <Text style={styles.compactTitle}>EL FANTASMA</Text>
        </View>
      ) : (
        <>
          <Pressable onPress={onBack} style={styles.backButton}>
            <Text style={styles.backText}>Volver</Text>
          </Pressable>
          <Text style={styles.kicker}>EL FANTASMA</Text>
          <Text style={styles.title}>Conversación</Text>
          <Text style={styles.subtitle}>
            Recibe tu observación y el mapa actual como contexto inicial.
          </Text>
        </>
      )}

      <Pressable
        onPress={() => setIsContextExpanded((current) => !current)}
        style={styles.contextChip}
      >
        <Text style={styles.contextChipText}>
          Mapa: {contextSummary} {isContextExpanded ? "▴" : "▾"}
        </Text>
      </Pressable>

      {isContextExpanded && (
        <View style={styles.contextCard}>
          <Text style={styles.contextLabel}>Mapa cargado</Text>
          <Text style={styles.contextText}>
            {Math.round(context.proteinG)} g proteína · {Math.round(context.waterMl)} ml agua ·{" "}
            {context.doseCountToday} dosis hoy · {context.streaks.loggingDays7}/7 días con señales
          </Text>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.threadContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={scrollToLatest}
        ref={scrollViewRef}
        style={styles.thread}
      >
        {messages.map((message, index) => (
          <View
            key={`${message.role}-${index}`}
            onLayout={(event) => handleMessageLayout(index, event)}
            style={[
              styles.messageGroup,
              message.role === "user" ? styles.userRow : styles.assistantRow,
            ]}
          >
            <View
              style={[
                styles.bubble,
                message.role === "user" ? styles.userBubble : styles.assistantBubble,
              ]}
            >
              <Text style={styles.messageText}>{message.content}</Text>
            </View>

            {message.role === "assistant" ? (
              <View style={styles.voiceRow}>
                <Pressable
                  disabled={ttsLoadingIndex === index}
                  onPress={() => toggleVoice(message, index)}
                  style={({ pressed }) => [
                    styles.voiceButton,
                    pressed && styles.pressed,
                    ttsPlayingIndex === index && styles.voiceButtonActive,
                    ttsLoadingIndex === index && styles.disabled,
                  ]}
                >
                  {ttsLoadingIndex === index ? (
                    <ActivityIndicator color={COLORS.brass} size="small" />
                  ) : (
                    <Text style={styles.voiceButtonText}>
                      {ttsPlayingIndex === index ? `■ ${voice.stop}` : `▶ ${voice.listen}`}
                    </Text>
                  )}
                </Pressable>
                {ttsPlayingIndex === index && (
                  <Text style={styles.voiceStatus}>{voice.playing}</Text>
                )}
                {ttsLoadingIndex === index && (
                  <Text style={styles.voiceStatus}>{voice.loading}</Text>
                )}
              </View>
            ) : null}

            {ttsErrors[index] ? <Text style={styles.voiceError}>{ttsErrors[index]}</Text> : null}

            {message.role === "assistant" && message.proposedAction ? (
              <View style={styles.actionCard}>
                <Text style={styles.actionText}>{actionPrompt(message.proposedAction)}</Text>

                {(message.actionState === undefined || message.actionState === "pending") && (
                  <View style={styles.actionButtons}>
                    <Pressable
                      onPress={() => confirmProposedAction(message, index)}
                      style={({ pressed }) => [styles.actionPrimary, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionPrimaryText}>Registrar</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => updateMessageActionState(index, "dismissed")}
                      style={({ pressed }) => [styles.actionSecondary, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionSecondaryText}>No</Text>
                    </Pressable>
                  </View>
                )}

                {message.actionState === "logging" && (
                  <View style={styles.actionStatusRow}>
                    <ActivityIndicator color={COLORS.brass} size="small" />
                    <Text style={styles.actionStatus}>Registrando...</Text>
                  </View>
                )}

                {message.actionState === "logged" && (
                  <Text style={styles.actionStatus}>Registrado.</Text>
                )}

                {message.actionState === "dismissed" && (
                  <Text style={styles.actionStatus}>No registrado.</Text>
                )}

                {message.actionState === "error" && (
                  <>
                    <Text style={styles.actionError}>
                      {message.actionError ?? "No se pudo registrar. Inténtalo de nuevo."}
                    </Text>
                    <View style={styles.actionButtons}>
                      <Pressable
                        onPress={() => confirmProposedAction(message, index)}
                        style={({ pressed }) => [styles.actionPrimary, pressed && styles.pressed]}
                      >
                        <Text style={styles.actionPrimaryText}>Reintentar</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => updateMessageActionState(index, "dismissed")}
                        style={({ pressed }) => [styles.actionSecondary, pressed && styles.pressed]}
                      >
                        <Text style={styles.actionSecondaryText}>No</Text>
                      </Pressable>
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      {isTrialExpired ? (
        <View style={styles.trialCard}>
          <Text style={styles.trialTitle}>{expiredCopy.title}</Text>
          <Text style={styles.trialBody}>{expiredCopy.body}</Text>
          <Pressable
            onPress={() => {
              if (onOpenPaywall) {
                onOpenPaywall();
                return;
              }
              setError(expiredCopy.placeholder);
            }}
            style={styles.proButton}
          >
            <Text style={styles.proButtonText}>{expiredCopy.action}</Text>
          </Pressable>
        </View>
      ) : (
        error && <Text style={styles.error}>{error}</Text>
      )}

      {!isTrialExpired && trialMessagesRemaining !== null && (
        <Text style={styles.trialRemaining}>{trialRemainingLine(trialMessagesRemaining)}</Text>
      )}

      <View style={styles.composer}>
        <TextInput
          multiline
          onChangeText={setInput}
          placeholder="Habla con El Fantasma..."
          placeholderTextColor="rgba(245,239,231,0.42)"
          style={styles.input}
          value={input}
        />
        <Pressable
          disabled={isSending || !input.trim()}
          onPress={send}
          style={({ pressed }) => [
            styles.sendButton,
            pressed && styles.pressed,
            (isSending || !input.trim()) && styles.disabled,
          ]}
        >
          {isSending ? (
            <ActivityIndicator color={COLORS.bg} />
          ) : (
            <Text style={styles.sendText}>Enviar</Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
  },
  backButton: {
    alignSelf: "flex-start",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  backText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  compactHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    marginBottom: 10,
  },
  compactBackButton: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  compactTitle: {
    color: COLORS.brass,
    flex: 1,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 3,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 4,
    marginBottom: 10,
  },
  title: {
    color: COLORS.text,
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  contextCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 8,
    padding: 14,
  },
  contextChip: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  contextChipText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  contextLabel: {
    color: COLORS.brass,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.6,
    textTransform: "uppercase",
  },
  contextText: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
  },
  thread: {
    flex: 1,
    marginTop: 10,
  },
  threadContent: {
    gap: 12,
    paddingBottom: 14,
  },
  messageGroup: {
    maxWidth: "82%",
  },
  bubble: {
    borderColor: COLORS.border,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
  },
  assistantRow: {
    alignSelf: "flex-start",
  },
  userRow: {
    alignSelf: "flex-end",
  },
  userBubble: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.brass,
  },
  assistantBubble: {
    backgroundColor: COLORS.panel,
  },
  messageText: {
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
  },
  voiceRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 7,
  },
  voiceButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  voiceButtonActive: {
    borderColor: COLORS.brass,
  },
  voiceButtonText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
  },
  voiceStatus: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "700",
  },
  voiceError: {
    color: COLORS.danger,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  actionCard: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    marginTop: 8,
    padding: 12,
  },
  actionText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
  },
  actionButtons: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  actionPrimary: {
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionPrimaryText: {
    color: COLORS.bg,
    fontSize: 12,
    fontWeight: "900",
  },
  actionSecondary: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionSecondaryText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "900",
  },
  actionStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  actionStatus: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  actionError: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
  },
  error: {
    color: COLORS.danger,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  trialRemaining: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 8,
  },
  trialCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.brass,
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    marginBottom: 10,
    padding: 14,
  },
  trialTitle: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  trialBody: {
    color: COLORS.text,
    fontSize: 14,
    lineHeight: 20,
  },
  proButton: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  proButtonText: {
    color: COLORS.bg,
    fontSize: 13,
    fontWeight: "900",
  },
  composer: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 10,
    paddingTop: 10,
  },
  input: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    color: COLORS.text,
    flex: 1,
    fontSize: 16,
    maxHeight: 108,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 12,
    textAlignVertical: "top",
  },
  sendButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  sendText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "900",
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.45,
  },
});
