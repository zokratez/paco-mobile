import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import type { UserContextData } from "../contexts/user-context";
import {
  activeFantasmaProvider,
  type FantasmaMessage,
} from "../lib/fantasma-provider";

export function FantasmaChatScreen({
  context,
  observation,
  onBack,
}: {
  context: UserContextData;
  observation: string;
  onBack: () => void;
}) {
  const scrollViewRef = useRef<ScrollViewType | null>(null);
  const [input, setInput] = useState("");
  const [isContextExpanded, setIsContextExpanded] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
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

  const scrollToLatest = () => {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    });
  };

  useEffect(() => {
    scrollToLatest();
  }, [messages.length]);

  const send = async () => {
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    const nextMessages: FantasmaMessage[] = [...messages, { role: "user", content: trimmed }];
    setMessages(nextMessages);
    setInput("");
    setIsSending(true);
    setError(null);
    try {
      const reply = await activeFantasmaProvider.send({
        messages: nextMessages,
        observation,
        context,
      });
      setMessages([...nextMessages, reply]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "El Fantasma no respondió.");
    } finally {
      setIsSending(false);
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
            style={[
              styles.bubble,
              message.role === "user" ? styles.userBubble : styles.assistantBubble,
            ]}
          >
            <Text style={styles.role}>
              {message.role === "user" ? "Tú" : "El Fantasma"}
            </Text>
            <Text style={styles.messageText}>{message.content}</Text>
          </View>
        ))}
      </ScrollView>

      {error && <Text style={styles.error}>{error}</Text>}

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
    paddingBottom: 20,
  },
  bubble: {
    borderColor: COLORS.border,
    borderRadius: 22,
    borderWidth: 1,
    padding: 14,
  },
  userBubble: {
    backgroundColor: COLORS.panelStrong,
  },
  assistantBubble: {
    backgroundColor: COLORS.panel,
  },
  role: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.4,
    marginBottom: 7,
    textTransform: "uppercase",
  },
  messageText: {
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
  },
  error: {
    color: COLORS.danger,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 10,
  },
  composer: {
    gap: 10,
  },
  input: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    color: COLORS.text,
    fontSize: 16,
    minHeight: 82,
    padding: 14,
    textAlignVertical: "top",
  },
  sendButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    minHeight: 50,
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
