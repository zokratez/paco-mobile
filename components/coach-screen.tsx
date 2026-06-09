import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { type CoachMessage, sendCoachMessage } from "../lib/coach-api";

export function CoachScreen() {
  const [threadId, setThreadId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<CoachMessage[]>([
    {
      role: "assistant",
      content:
        "Bukowski listo. Pregunta algo concreto; soy biblioteca, no médico.",
    },
  ]);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async (content: string) => {
      const nextMessages: CoachMessage[] = [...messages, { role: "user", content }];
      const result = await sendCoachMessage({ messages: nextMessages, threadId });
      return { result, nextMessages };
    },
    onSuccess: ({ result, nextMessages }) => {
      setThreadId(result.threadId);
      setMessages([
        ...nextMessages,
        { role: "assistant", content: result.content },
      ]);
      setInput("");
      setError(null);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Coach unavailable.");
    },
  });

  const submit = () => {
    const trimmed = input.trim();
    if (!trimmed || mutation.isPending) return;
    setError(null);
    mutation.mutate(trimmed);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.kicker}>BUKOWSKI</Text>
      <Text style={styles.title}>Coach</Text>
      <Text style={styles.subtitle}>
        Reuses the web coach endpoint, system prompt, guardrails, and free-tier
        limits.
      </Text>

      <ScrollView style={styles.thread} contentContainerStyle={styles.threadContent}>
        {messages.map((message, index) => (
          <View
            key={`${message.role}-${index}`}
            style={[
              styles.bubble,
              message.role === "user" ? styles.userBubble : styles.assistantBubble,
            ]}
          >
            <Text style={styles.role}>{message.role === "user" ? "You" : "Bukowski"}</Text>
            <Text style={styles.messageText}>{message.content}</Text>
          </View>
        ))}
      </ScrollView>

      {error && <Text style={styles.error}>{error}</Text>}

      <View style={styles.composer}>
        <TextInput
          multiline
          onChangeText={setInput}
          placeholder="Pregunta a Bukowski..."
          placeholderTextColor="rgba(245,239,231,0.42)"
          style={styles.input}
          value={input}
        />
        <Pressable
          disabled={mutation.isPending || !input.trim()}
          onPress={submit}
          style={({ pressed }) => [
            styles.sendButton,
            pressed && styles.pressed,
            (mutation.isPending || !input.trim()) && styles.disabled,
          ]}
        >
          {mutation.isPending ? (
            <ActivityIndicator color={COLORS.bg} />
          ) : (
            <Text style={styles.sendText}>Send</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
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
  thread: {
    flex: 1,
    marginTop: 16,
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
