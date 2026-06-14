import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  type LayoutChangeEvent,
  Platform,
  ScrollView,
  type ScrollView as ScrollViewType,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import { type UserContextData, useSharedUserContext } from "../contexts/user-context";
import {
  activeFantasmaProvider,
  FantasmaProviderError,
  type FantasmaMessage,
  type FantasmaProposedAction,
} from "../lib/fantasma-provider";
import { speakFantasmaReply, stopFantasmaTts } from "../lib/fantasma-tts";
import { logFood, logWater, logWeight } from "../lib/logging";
import { pacoAiDisclaimerLine } from "../lib/paco-compliance";
import { AlivePressable } from "./alive-pressable";

type ChatTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type ChatStyles = ReturnType<typeof createChatStyles>;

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
}: {
  context: UserContextData;
  observation: string;
  onBack: () => void;
}) {
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const themeStyles = React.useMemo(() => createChatStyles(theme), [theme]);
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
  const locale = currentLocale();
  const expiredCopy = trialExpiredCopy(locale);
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
      style={[styles.wrap, themeStyles.wrap]}
    >
      {hasConversation ? (
        <View style={styles.compactHeader}>
          <AlivePressable
            onPress={onBack}
            overlayColor={theme.pressOverlay}
            style={[styles.compactBackButton, themeStyles.compactBackButton]}
          >
            <Text style={[styles.backText, themeStyles.backText]}>Volver</Text>
          </AlivePressable>
          <Text style={[styles.compactTitle, themeStyles.compactTitle]}>EL FANTASMA</Text>
        </View>
      ) : (
        <>
          <AlivePressable
            onPress={onBack}
            overlayColor={theme.pressOverlay}
            style={[styles.backButton, themeStyles.backButton]}
          >
            <Text style={[styles.backText, themeStyles.backText]}>Volver</Text>
          </AlivePressable>
          <Text style={[styles.kicker, themeStyles.kicker]}>EL FANTASMA</Text>
          <Text style={[styles.title, themeStyles.title]}>Conversación</Text>
          <Text style={[styles.subtitle, themeStyles.subtitle]}>
            Recibe tu observación y el mapa actual como contexto inicial.
          </Text>
        </>
      )}

      <AlivePressable
        onPress={() => setIsContextExpanded((current) => !current)}
        overlayColor={theme.pressOverlay}
        style={[styles.contextChip, themeStyles.contextChip]}
      >
        <Text style={[styles.contextChipText, themeStyles.contextChipText]}>
          Mapa: {contextSummary} {isContextExpanded ? "▴" : "▾"}
        </Text>
      </AlivePressable>

      {isContextExpanded && (
        <View style={[styles.contextCard, themeStyles.contextCard]}>
          <Text style={[styles.contextLabel, themeStyles.contextLabel]}>Mapa cargado</Text>
          <Text style={[styles.contextText, themeStyles.contextText]}>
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
                message.role === "user"
                  ? [styles.userBubble, themeStyles.userBubble]
                  : [styles.assistantBubble, themeStyles.assistantBubble],
              ]}
            >
              <Text
                style={[
                  styles.messageText,
                  message.role === "user"
                    ? themeStyles.userMessageText
                    : themeStyles.assistantMessageText,
                ]}
              >
                {message.content}
              </Text>
            </View>

            {message.role === "assistant" ? (
              <View style={styles.voiceRow}>
                <AlivePressable
                  disabled={ttsLoadingIndex === index}
                  onPress={() => toggleVoice(message, index)}
                  overlayColor={theme.pressOverlay}
                  style={[
                    styles.voiceButton,
                    themeStyles.voiceButton,
                    ttsPlayingIndex === index && styles.voiceButtonActive,
                    ttsPlayingIndex === index && themeStyles.voiceButtonActive,
                    ttsLoadingIndex === index && styles.disabled,
                  ]}
                >
                  {ttsLoadingIndex === index ? (
                    <ActivityIndicator color={theme.voice} size="small" />
                  ) : (
                    <Text style={[styles.voiceButtonText, themeStyles.voiceButtonText]}>
                      {ttsPlayingIndex === index ? `■ ${voice.stop}` : `▶ ${voice.listen}`}
                    </Text>
                  )}
                </AlivePressable>
                {ttsPlayingIndex === index && (
                  <Text style={[styles.voiceStatus, themeStyles.voiceStatus]}>{voice.playing}</Text>
                )}
                {ttsLoadingIndex === index && (
                  <Text style={[styles.voiceStatus, themeStyles.voiceStatus]}>{voice.loading}</Text>
                )}
              </View>
            ) : null}

            {ttsErrors[index] ? (
              <Text style={[styles.voiceError, themeStyles.voiceError]}>{ttsErrors[index]}</Text>
            ) : null}

            {message.role === "assistant" && message.proposedAction ? (
              <View style={[styles.actionCard, themeStyles.actionCard]}>
                <Text style={[styles.actionText, themeStyles.actionText]}>{actionPrompt(message.proposedAction)}</Text>

                {(message.actionState === undefined || message.actionState === "pending") && (
                  <View style={styles.actionButtons}>
                    <AlivePressable
                      onPress={() => confirmProposedAction(message, index)}
                      overlayColor={theme.pressOverlay}
                      style={[styles.actionPrimary, themeStyles.actionPrimary]}
                    >
                      <Text style={[styles.actionPrimaryText, themeStyles.actionPrimaryText]}>Registrar</Text>
                    </AlivePressable>
                    <AlivePressable
                      onPress={() => updateMessageActionState(index, "dismissed")}
                      overlayColor={theme.pressOverlay}
                      style={[styles.actionSecondary, themeStyles.actionSecondary]}
                    >
                      <Text style={[styles.actionSecondaryText, themeStyles.actionSecondaryText]}>No</Text>
                    </AlivePressable>
                  </View>
                )}

                {message.actionState === "logging" && (
                  <View style={styles.actionStatusRow}>
                    <ActivityIndicator color={theme.voice} size="small" />
                    <Text style={[styles.actionStatus, themeStyles.actionStatus]}>Registrando...</Text>
                  </View>
                )}

                {message.actionState === "logged" && (
                  <Text style={[styles.actionStatus, themeStyles.actionStatus]}>Registrado.</Text>
                )}

                {message.actionState === "dismissed" && (
                  <Text style={[styles.actionStatus, themeStyles.actionStatus]}>No registrado.</Text>
                )}

                {message.actionState === "error" && (
                  <>
                    <Text style={[styles.actionError, themeStyles.actionError]}>
                      {message.actionError ?? "No se pudo registrar. Inténtalo de nuevo."}
                    </Text>
                    <View style={styles.actionButtons}>
                      <AlivePressable
                        onPress={() => confirmProposedAction(message, index)}
                        overlayColor={theme.pressOverlay}
                        style={[styles.actionPrimary, themeStyles.actionPrimary]}
                      >
                        <Text style={[styles.actionPrimaryText, themeStyles.actionPrimaryText]}>Reintentar</Text>
                      </AlivePressable>
                      <AlivePressable
                        onPress={() => updateMessageActionState(index, "dismissed")}
                        overlayColor={theme.pressOverlay}
                        style={[styles.actionSecondary, themeStyles.actionSecondary]}
                      >
                        <Text style={[styles.actionSecondaryText, themeStyles.actionSecondaryText]}>No</Text>
                      </AlivePressable>
                    </View>
                  </>
                )}
              </View>
            ) : null}
          </View>
        ))}
      </ScrollView>

      {isTrialExpired ? (
        <View style={[styles.trialCard, themeStyles.trialCard]}>
          <Text style={[styles.trialTitle, themeStyles.trialTitle]}>{expiredCopy.title}</Text>
          <Text style={[styles.trialBody, themeStyles.trialBody]}>{expiredCopy.body}</Text>
          <AlivePressable
            onPress={() => setError(expiredCopy.placeholder)}
            overlayColor={theme.pressOverlay}
            style={[styles.proButton, themeStyles.proButton]}
          >
            <Text style={[styles.proButtonText, themeStyles.proButtonText]}>{expiredCopy.action}</Text>
          </AlivePressable>
        </View>
      ) : (
        error && <Text style={[styles.error, themeStyles.error]}>{error}</Text>
      )}

      {!isTrialExpired && trialMessagesRemaining !== null && (
        <Text style={[styles.trialRemaining, themeStyles.trialRemaining]}>{trialRemainingLine(trialMessagesRemaining)}</Text>
      )}

      <Text style={[styles.disclaimer, themeStyles.disclaimer]}>
        {pacoAiDisclaimerLine(locale)}
      </Text>

      <View style={[styles.composer, themeStyles.composer]}>
        <TextInput
          multiline
          onChangeText={setInput}
          placeholder="Habla con El Fantasma..."
          placeholderTextColor={theme.textQuiet}
          style={[styles.input, themeStyles.input]}
          value={input}
        />
        <AlivePressable
          disabled={isSending || !input.trim()}
          onPress={send}
          overlayColor={theme.pressOverlay}
          style={[
            styles.sendButton,
            themeStyles.sendButton,
            (isSending || !input.trim()) && styles.disabled,
          ]}
        >
          {isSending ? (
            <ActivityIndicator color={theme.background} />
          ) : (
            <Text style={[styles.sendText, themeStyles.sendText]}>Enviar</Text>
          )}
        </AlivePressable>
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  backText: {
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  compactTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 3,
  },
  kicker: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  contextCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 8,
    padding: 14,
  },
  contextChip: {
    alignSelf: "flex-start",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  contextChipText: {
    fontSize: 12,
    fontWeight: "800",
  },
  contextLabel: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.6,
    textTransform: "uppercase",
  },
  contextText: {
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
  userBubble: {},
  assistantBubble: {},
  messageText: {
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  voiceButtonActive: {},
  voiceButtonText: {
    fontSize: 12,
    fontWeight: "900",
  },
  voiceStatus: {
    fontSize: 11,
    fontWeight: "700",
  },
  voiceError: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 6,
  },
  actionCard: {
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    marginTop: 8,
    padding: 12,
  },
  actionText: {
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionPrimaryText: {
    fontSize: 12,
    fontWeight: "900",
  },
  actionSecondary: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionSecondaryText: {
    fontSize: 12,
    fontWeight: "900",
  },
  actionStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  actionStatus: {
    fontSize: 12,
    fontWeight: "800",
  },
  actionError: {
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
  },
  error: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  trialRemaining: {
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 8,
  },
  disclaimer: {
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 16,
    marginBottom: 8,
    textAlign: "center",
  },
  trialCard: {
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    marginBottom: 10,
    padding: 14,
  },
  trialTitle: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  trialBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  proButton: {
    alignSelf: "flex-start",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  proButtonText: {
    fontSize: 13,
    fontWeight: "900",
  },
  composer: {
    alignItems: "flex-end",
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 8,
  },
  input: {
    borderRadius: RADIUS.input,
    flex: 1,
    fontSize: 16,
    maxHeight: 108,
    minHeight: 54,
    paddingHorizontal: 10,
    paddingVertical: 10,
    textAlignVertical: "top",
  },
  sendButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  sendText: {
    fontSize: 15,
    fontWeight: "900",
  },
  disabled: {
    opacity: 0.45,
  },
});

function createChatStyles(theme: ChatTheme) {
  return StyleSheet.create({
    wrap: {
      backgroundColor: theme.background,
    },
    backButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    compactBackButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    backText: {
      color: theme.textPrimary,
    },
    compactTitle: {
      color: theme.voice,
    },
    kicker: {
      color: theme.voice,
    },
    title: {
      color: theme.textPrimary,
    },
    subtitle: {
      color: theme.textQuiet,
    },
    contextCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    contextChip: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    contextChipText: {
      color: theme.textSecondary,
    },
    contextLabel: {
      color: theme.voice,
    },
    contextText: {
      color: theme.textQuiet,
    },
    userBubble: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.borderStrong,
    },
    assistantBubble: {
      backgroundColor: theme.observationFill,
      borderColor: theme.border,
    },
    userMessageText: {
      color: theme.textPrimary,
    },
    assistantMessageText: {
      color: theme.voice,
      fontFamily: "Iowan Old Style",
      fontSize: 17,
      lineHeight: 25,
    },
    voiceButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    voiceButtonActive: {
      borderColor: theme.borderStrong,
    },
    voiceButtonText: {
      color: theme.voice,
    },
    voiceStatus: {
      color: theme.textQuiet,
    },
    voiceError: {
      color: theme.danger,
    },
    actionCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    actionText: {
      color: theme.textPrimary,
    },
    actionPrimary: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    actionPrimaryText: {
      color: theme.textPrimary,
    },
    actionSecondary: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    actionSecondaryText: {
      color: theme.textSecondary,
    },
    actionStatus: {
      color: theme.textQuiet,
    },
    actionError: {
      color: theme.danger,
    },
    error: {
      color: theme.danger,
    },
    trialRemaining: {
      color: theme.textQuiet,
    },
    disclaimer: {
      color: theme.textQuiet,
    },
    trialCard: {
      backgroundColor: theme.surface,
      borderColor: theme.borderStrong,
    },
    trialTitle: {
      color: theme.voice,
    },
    trialBody: {
      color: theme.textPrimary,
    },
    proButton: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    proButtonText: {
      color: theme.textPrimary,
    },
    composer: {
      backgroundColor: theme.observationFill,
      borderColor: theme.border,
    },
    input: {
      color: theme.textPrimary,
    },
    sendButton: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    sendText: {
      color: theme.textPrimary,
    },
  });
}
