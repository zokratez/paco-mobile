import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import { revenueCatConfig } from "../lib/revenuecat";

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { signOut, user } = useAuth();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 28 }]}>
      <Text style={styles.kicker}>PACO</Text>
      <Text style={styles.title}>Native foundation is alive.</Text>
      <Text style={styles.subtitle}>
        This is the empty authenticated home. Food scanner, native signals,
        logging, and El Fantasma begin after Sam approves Phase 0 Step 1.
      </Text>

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Signed in</Text>
        <Text style={styles.statusValue}>{user?.email ?? user?.id}</Text>
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>RevenueCat scaffold</Text>
        <Text style={styles.statusValue}>
          {revenueCatConfig.iosApiKey ? "Configured" : "Waiting for PACO keys"}
        </Text>
      </View>

      <Pressable onPress={signOut} style={styles.secondaryButton}>
        <Text style={styles.secondaryText}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    padding: 22,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 5,
    marginBottom: 22,
  },
  title: {
    color: COLORS.text,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1.4,
    lineHeight: 44,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 16,
    lineHeight: 24,
    marginTop: 16,
    marginBottom: 28,
  },
  statusCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  statusLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  statusValue: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
    marginTop: 8,
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: "auto",
    paddingVertical: 16,
  },
  secondaryText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
  },
});
