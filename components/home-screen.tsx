import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import { getSupabase } from "../lib/supabase";
import {
  DoseLogScreen,
  FoodLogScreen,
  SleepLogScreen,
  SymptomLogScreen,
  WaterLogScreen,
  WeightLogScreen,
} from "./logging-screens";

type ScreenKey =
  | "today"
  | "dose"
  | "food"
  | "weight"
  | "water"
  | "sleep"
  | "symptom";

type HomeData = {
  caloriesIn: number;
  proteinG: number;
  waterMl: number;
  latestWeightKg: number | null;
  latestDoseName: string | null;
  sleepAvgHours: number | null;
};

const logTabs: Array<{ key: ScreenKey; label: string }> = [
  { key: "dose", label: "Dose" },
  { key: "food", label: "Food" },
  { key: "weight", label: "Weight" },
  { key: "water", label: "Water" },
  { key: "sleep", label: "Sleep" },
  { key: "symptom", label: "Symptom" },
];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function loadHomeData(userId: string): Promise<HomeData> {
  const supabase = getSupabase();
  const today = todayKey();
  const cutoff7 = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

  const [foodRes, waterRes, weightRes, doseRes, sleepRes] = await Promise.all([
    supabase
      .from("food_photos")
      .select("eaten_at, calories_estimate, protein_g")
      .eq("user_id", userId)
      .gte("eaten_at", today),
    supabase
      .from("water_entries")
      .select("drank_at, amount_ml")
      .eq("user_id", userId)
      .gte("drank_at", today),
    supabase
      .from("weight_entries")
      .select("weight_kg")
      .eq("user_id", userId)
      .order("measured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("doses")
      .select("peptide_name")
      .eq("user_id", userId)
      .order("taken_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("sleep_entries")
      .select("slept_at, hours")
      .eq("user_id", userId)
      .gte("slept_at", cutoff7),
  ]);

  if (foodRes.error) throw foodRes.error;
  if (waterRes.error) throw waterRes.error;
  if (weightRes.error) throw weightRes.error;
  if (doseRes.error) throw doseRes.error;
  if (sleepRes.error) throw sleepRes.error;

  const foodRows = (foodRes.data ?? []).filter((row) =>
    String(row.eaten_at).startsWith(today),
  );
  const waterRows = (waterRes.data ?? []).filter((row) =>
    String(row.drank_at).startsWith(today),
  );
  const caloriesIn = foodRows.reduce(
    (sum, row) => sum + (Number(row.calories_estimate) || 0),
    0,
  );
  const proteinG = foodRows.reduce(
    (sum, row) => sum + (Number(row.protein_g) || 0),
    0,
  );
  const waterMl = waterRows.reduce(
    (sum, row) => sum + (Number(row.amount_ml) || 0),
    0,
  );
  const sleepRows = sleepRes.data ?? [];
  const sleepAvgHours =
    sleepRows.length > 0
      ? sleepRows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0) /
        sleepRows.length
      : null;

  return {
    caloriesIn,
    proteinG,
    waterMl,
    latestWeightKg:
      weightRes.data?.weight_kg === undefined || weightRes.data?.weight_kg === null
        ? null
        : Number(weightRes.data.weight_kg),
    latestDoseName: doseRes.data?.peptide_name ?? null,
    sleepAvgHours,
  };
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { signOut, user } = useAuth();
  const [screen, setScreen] = useState<ScreenKey>("today");

  const homeQuery = useQuery({
    queryKey: ["native-home", user?.id],
    queryFn: () => loadHomeData(user!.id),
    enabled: Boolean(user?.id),
  });

  const onSaved = () => setScreen("today");

  const content = useMemo(() => {
    if (screen === "dose") return <DoseLogScreen onSaved={onSaved} />;
    if (screen === "food") return <FoodLogScreen onSaved={onSaved} />;
    if (screen === "weight") return <WeightLogScreen onSaved={onSaved} />;
    if (screen === "water") return <WaterLogScreen onSaved={onSaved} />;
    if (screen === "sleep") return <SleepLogScreen onSaved={onSaved} />;
    if (screen === "symptom") return <SymptomLogScreen onSaved={onSaved} />;
    return (
      <TodayContent
        data={homeQuery.data}
        error={homeQuery.error}
        isLoading={homeQuery.isLoading}
        onSignOut={signOut}
        userLabel={user?.email ?? user?.id ?? "Signed in"}
      />
    );
  }, [homeQuery.data, homeQuery.error, homeQuery.isLoading, screen, signOut, user?.email, user?.id]);

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 18 }]}>
      <View style={styles.topNav}>
        <Pressable onPress={() => setScreen("today")} style={styles.homeButton}>
          <Text style={styles.homeButtonText}>PACO</Text>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {logTabs.map((tab) => {
            const active = screen === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setScreen(tab.key)}
                style={[styles.tab, active && styles.tabActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={styles.content}>{content}</View>
    </View>
  );
}

function TodayContent({
  data,
  error,
  isLoading,
  onSignOut,
  userLabel,
}: {
  data?: HomeData;
  error: Error | null;
  isLoading: boolean;
  onSignOut: () => void;
  userLabel: string;
}) {
  return (
    <ScrollView contentContainerStyle={styles.todayContent}>
      <Text style={styles.kicker}>PACO</Text>
      <Text style={styles.title}>Today</Text>
      <Text style={styles.subtitle}>
        Native Step 2 starts with shared web data: logs written here appear in
        pacopeptide.com too.
      </Text>

      {isLoading && (
        <View style={styles.loadingCard}>
          <ActivityIndicator color={COLORS.brass} />
          <Text style={styles.loadingText}>Loading your signals...</Text>
        </View>
      )}

      {error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error.message}</Text>
        </View>
      )}

      {data && (
        <View style={styles.grid}>
          <Metric label="Calories in" value={`${Math.round(data.caloriesIn)} kcal`} />
          <Metric label="Protein" value={`${Math.round(data.proteinG)} g`} />
          <Metric label="Water" value={`${Math.round(data.waterMl)} mL`} />
          <Metric
            label="Weight"
            value={data.latestWeightKg === null ? "—" : `${data.latestWeightKg.toFixed(1)} kg`}
          />
          <Metric label="Last dose" value={data.latestDoseName ?? "—"} />
          <Metric
            label="Sleep avg"
            value={data.sleepAvgHours === null ? "—" : `${data.sleepAvgHours.toFixed(1)} h`}
          />
        </View>
      )}

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Signed in</Text>
        <Text style={styles.statusValue}>{userLabel}</Text>
      </View>

      <Pressable onPress={onSignOut} style={styles.secondaryButton}>
        <Text style={styles.secondaryText}>Sign out</Text>
      </Pressable>
    </ScrollView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
  },
  topNav: {
    borderBottomColor: COLORS.border,
    borderBottomWidth: 1,
    gap: 12,
    paddingBottom: 14,
    paddingHorizontal: 18,
  },
  homeButton: {
    alignSelf: "flex-start",
  },
  homeButtonText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 5,
  },
  tabRow: {
    gap: 8,
    paddingRight: 18,
  },
  tab: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  tabActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  tabText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  tabTextActive: {
    color: COLORS.bg,
  },
  content: {
    flex: 1,
    padding: 18,
  },
  todayContent: {
    paddingBottom: 120,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 5,
    marginBottom: 12,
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
    marginBottom: 24,
    marginTop: 12,
  },
  loadingCard: {
    alignItems: "center",
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 16,
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 14,
  },
  errorCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.danger,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 16,
  },
  errorText: {
    color: COLORS.danger,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 18,
  },
  metric: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 22,
    borderWidth: 1,
    minHeight: 104,
    padding: 15,
    width: "48%",
  },
  metricLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  metricValue: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "800",
    marginTop: 14,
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
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  statusValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 8,
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 16,
  },
  secondaryText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
  },
});
