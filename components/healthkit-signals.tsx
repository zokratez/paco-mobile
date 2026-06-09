import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { readHealthKitSignals, requestHealthKitSignals } from "../lib/healthkit";

export function HealthKitSignals({ caloriesIn }: { caloriesIn: number }) {
  const [message, setMessage] = useState<string | null>(null);
  const [isRequesting, setIsRequesting] = useState(false);
  const healthQuery = useQuery({
    queryKey: ["healthkit-signals"],
    queryFn: readHealthKitSignals,
    retry: false,
  });

  const activeEnergy = healthQuery.data?.activeEnergyKcal ?? null;
  const balance =
    activeEnergy === null ? null : Math.round(caloriesIn - activeEnergy);

  async function requestAndRefresh() {
    setIsRequesting(true);
    setMessage(null);
    try {
      await requestHealthKitSignals();
      await healthQuery.refetch();
      setMessage("HealthKit connected.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "HealthKit failed.");
    } finally {
      setIsRequesting(false);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.label}>HealthKit</Text>
          <Text style={styles.note}>
            Requests only the data shown here: steps, active energy, and weight.
          </Text>
        </View>
      </View>

      {healthQuery.isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={COLORS.brass} />
          <Text style={styles.note}>Checking HealthKit...</Text>
        </View>
      ) : (
        <View style={styles.grid}>
          <Signal label="Steps" value={formatNumber(healthQuery.data?.steps)} />
          <Signal
            label="Active energy"
            value={
              activeEnergy === null ? "—" : `${Math.round(activeEnergy)} kcal`
            }
          />
          <Signal
            label="HK weight"
            value={
              healthQuery.data?.weightKg === null ||
              healthQuery.data?.weightKg === undefined
                ? "—"
                : `${healthQuery.data.weightKg.toFixed(1)} kg`
            }
          />
          <Signal
            label="In vs active out"
            value={balance === null ? "—" : `${balance >= 0 ? "+" : ""}${balance} kcal`}
          />
        </View>
      )}

      {message && <Text style={styles.message}>{message}</Text>}

      <Pressable
        disabled={isRequesting}
        onPress={requestAndRefresh}
        style={({ pressed }) => [
          styles.button,
          pressed && styles.pressed,
          isRequesting && styles.disabled,
        ]}
      >
        {isRequesting ? (
          <ActivityIndicator color={COLORS.bg} />
        ) : (
          <Text style={styles.buttonText}>Enable / refresh HealthKit</Text>
        )}
      </Pressable>
    </View>
  );
}

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return String(Math.round(value));
}

function Signal({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.signal}>
      <Text style={styles.signalLabel}>{label}</Text>
      <Text style={styles.signalValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  note: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  loadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  signal: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    width: "48%",
  },
  signalLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  signalValue: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
    marginTop: 10,
  },
  message: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 14,
  },
  button: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 48,
  },
  buttonText: {
    color: COLORS.bg,
    fontSize: 14,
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
