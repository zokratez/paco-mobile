import React, { useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";

export function AuthScreen() {
  const { error, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localMessage, setLocalMessage] = useState<string | null>(null);

  const submit = async () => {
    setIsSubmitting(true);
    setLocalMessage(null);
    try {
      if (mode === "login") await signIn(email, password);
      else {
        await signUp(email, password);
        setLocalMessage("Check your email if confirmation is required.");
      }
    } catch {
      // Auth context surfaces the Supabase error string.
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.wrap}
    >
      <View style={styles.card}>
        <Text style={styles.kicker}>PACO</Text>
        <Text style={styles.title}>Your PACO companion is getting native.</Text>
        <Text style={styles.subtitle}>
          Sign in with your existing PACO account. This first build only proves
          the native auth foundation.
        </Text>

        <View style={styles.modeRow}>
          {(["login", "signup"] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => setMode(item)}
              style={[styles.modeButton, mode === item && styles.modeButtonActive]}
            >
              <Text
                style={[
                  styles.modeText,
                  mode === item && styles.modeTextActive,
                ]}
              >
                {item === "login" ? "Log in" : "Sign up"}
              </Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          autoCapitalize="none"
          autoComplete="email"
          inputMode="email"
          keyboardType="email-address"
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor="rgba(245,239,231,0.42)"
          style={styles.input}
          value={email}
        />
        <TextInput
          autoCapitalize="none"
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor="rgba(245,239,231,0.42)"
          secureTextEntry
          style={styles.input}
          value={password}
        />

        {(error || localMessage) && (
          <Text style={[styles.message, error && styles.error]}>
            {error ?? localMessage}
          </Text>
        )}

        <Pressable
          disabled={isSubmitting || !email || !password}
          onPress={submit}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.primaryPressed,
            (isSubmitting || !email || !password) && styles.primaryDisabled,
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator color={COLORS.bg} />
          ) : (
            <Text style={styles.primaryText}>
              {mode === "login" ? "Log in" : "Create account"}
            </Text>
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    justifyContent: "center",
    padding: 22,
  },
  card: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 30,
    borderWidth: 1,
    padding: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 22 },
    shadowOpacity: 0.36,
    shadowRadius: 34,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 5,
    marginBottom: 18,
  },
  title: {
    color: COLORS.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 38,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 14,
  },
  modeRow: {
    backgroundColor: COLORS.panelStrong,
    borderRadius: RADIUS.pill,
    flexDirection: "row",
    gap: 8,
    marginTop: 24,
    padding: 5,
  },
  modeButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    flex: 1,
    paddingVertical: 11,
  },
  modeButtonActive: {
    backgroundColor: COLORS.brass,
  },
  modeText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: "700",
  },
  modeTextActive: {
    color: COLORS.bg,
  },
  input: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    color: COLORS.text,
    fontSize: 17,
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  message: {
    color: COLORS.success,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 14,
  },
  error: {
    color: COLORS.danger,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    marginTop: 20,
    minHeight: 54,
    justifyContent: "center",
  },
  primaryPressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  primaryDisabled: {
    opacity: 0.44,
  },
  primaryText: {
    color: COLORS.bg,
    fontSize: 16,
    fontWeight: "800",
  },
});
