import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";

import { RADIUS } from "../constants/theme";
import { readHealthKitSignals, requestHealthKitSignals } from "../lib/healthkit";

const TODAY = {
  accent: "#d2622e",
  border: "#e8cdb8",
  card: "#fff8ef",
  cardStrong: "#f4dfcc",
  muted: "#7a6253",
  text: "#3a2418",
} as const;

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
            Solo pide lo que muestra: pasos, energía activa y peso.
          </Text>
        </View>
      </View>

      {healthQuery.isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator color={TODAY.accent} />
          <Text style={styles.note}>Leyendo HealthKit...</Text>
        </View>
      ) : (
        <View style={styles.grid}>
          <Signal label="Pasos" value={formatNumber(healthQuery.data?.steps)} />
          <Signal
            label="Energía activa"
            value={
              activeEnergy === null ? "—" : `${Math.round(activeEnergy)} kcal`
            }
          />
          <Signal
            label="Peso HK"
            value={
              healthQuery.data?.weightKg === null ||
              healthQuery.data?.weightKg === undefined
                ? "—"
                : `${healthQuery.data.weightKg.toFixed(1)} kg`
            }
          />
          <Signal
            label="In vs out"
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
          <ActivityIndicator color="#fff8ef" />
        ) : (
          <Text style={styles.buttonText}>Activar / actualizar HealthKit</Text>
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
    backgroundColor: TODAY.card,
    borderColor: TODAY.border,
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: {
    color: TODAY.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  note: {
    color: TODAY.muted,
    fontSize: 14,
    lineHeight: 20,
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
    backgroundColor: TODAY.cardStrong,
    borderColor: TODAY.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    width: "48%",
  },
  signalLabel: {
    color: TODAY.muted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  signalValue: {
    color: TODAY.text,
    fontSize: 19,
    fontWeight: "900",
    marginTop: 10,
  },
  message: {
    color: TODAY.muted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 14,
  },
  button: {
    alignItems: "center",
    backgroundColor: TODAY.accent,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    marginTop: 16,
    minHeight: 48,
  },
  buttonText: {
    color: "#fff8ef",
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
