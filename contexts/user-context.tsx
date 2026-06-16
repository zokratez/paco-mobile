import React, { createContext, useContext, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "./auth-context";
import { getSupabase } from "../lib/supabase";

export type UserContextData = {
  caloriesIn: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  doseCountToday: number;
  symptomCountToday: number;
  latestWeightKg: number | null;
  latestDoseName: string | null;
  doseTodayName: string | null;
  sleepAvgHours: number | null;
  streaks: {
    foodDays7: number;
    waterDays7: number;
    doseDays7: number;
    loggingDays7: number;
    loggingDays30: number;
  };
  windows: {
    sevenDay: UserContextWindow;
    thirtyDay: UserContextWindow;
  };
  targets: {
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    goalType: string | null;
    primaryGoal: string | null;
    source: string | null;
  };
};

export type UserContextWindow = {
  proteinAvgG: number;
  waterAvgMl: number;
  doseLogged: number;
  doseExpected: number;
  doseAdherencePct: number | null;
  weightDeltaKg: number | null;
};

type SharedUserContextValue = {
  data?: UserContextData;
  error: Error | null;
  isLoading: boolean;
  refresh: () => Promise<void>;
};

const SharedUserContext = createContext<SharedUserContextValue | null>(null);

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function dayKey(value: unknown) {
  return String(value ?? "").slice(0, 10);
}

function uniqueDayCount(rows: Array<Record<string, unknown>>, field: string) {
  return new Set(rows.map((row) => dayKey(row[field])).filter(Boolean)).size;
}

function expectedDosesForFrequency(frequency: unknown, days: number) {
  if (frequency === "twice-daily") return days * 2;
  if (frequency === "every-other-day") return Math.ceil(days / 2);
  if (frequency === "twice-weekly") return Math.ceil((days / 7) * 2);
  if (frequency === "weekly") return Math.ceil(days / 7);
  if (frequency === "daily") return days;
  return 0;
}

function doseExpected(rows: Array<Record<string, unknown>>, days: number): number {
  const byPeptide = new Map<string, unknown>();
  for (const row of rows) {
    const name = String(row.peptide_name ?? "").trim().toLowerCase();
    if (!name || byPeptide.has(name)) continue;
    byPeptide.set(name, row.frequency);
  }
  return Array.from(byPeptide.values()).reduce<number>(
    (sum, frequency) => sum + expectedDosesForFrequency(frequency, days),
    0,
  );
}

function weightDelta(rows: Array<Record<string, unknown>>) {
  const sorted = [...rows]
    .filter((row) => row.measured_at && row.weight_kg !== null && row.weight_kg !== undefined)
    .sort((a, b) => String(a.measured_at).localeCompare(String(b.measured_at)));
  const first = Number(sorted[0]?.weight_kg);
  const last = Number(sorted[sorted.length - 1]?.weight_kg);
  if (!Number.isFinite(first) || !Number.isFinite(last) || sorted.length < 2) return null;
  return last - first;
}

function loggingDays(rowsByField: Array<[Array<Record<string, unknown>>, string]>) {
  const days = new Set<string>();
  for (const [rows, field] of rowsByField) {
    for (const row of rows) {
      const key = dayKey(row[field]);
      if (key) days.add(key);
    }
  }
  return days.size;
}

async function loadUserContext(userId: string): Promise<UserContextData> {
  const supabase = getSupabase();
  const today = todayKey();
  const cutoff7 = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
  const cutoff30 = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);

  const [
    foodTodayRes,
    food7Res,
    food30Res,
    waterTodayRes,
    water7Res,
    water30Res,
    weightRes,
    weight30Res,
    doseRes,
    doseTodayRes,
    dose7Res,
    dose30Res,
    sleepRes,
    symptomTodayRes,
    symptom30Res,
    profileRes,
  ] = await Promise.all([
    supabase
      .from("food_photos")
      .select("eaten_at, calories_estimate, protein_g, carbs_g, fat_g")
      .eq("user_id", userId)
      .gte("eaten_at", today),
    supabase
      .from("food_photos")
      .select("eaten_at")
      .eq("user_id", userId)
      .gte("eaten_at", cutoff7),
    supabase
      .from("food_photos")
      .select("eaten_at, calories_estimate, protein_g, carbs_g, fat_g")
      .eq("user_id", userId)
      .gte("eaten_at", cutoff30),
    supabase
      .from("water_entries")
      .select("drank_at, amount_ml")
      .eq("user_id", userId)
      .gte("drank_at", today),
    supabase
      .from("water_entries")
      .select("drank_at")
      .eq("user_id", userId)
      .gte("drank_at", cutoff7),
    supabase
      .from("water_entries")
      .select("drank_at, amount_ml")
      .eq("user_id", userId)
      .gte("drank_at", cutoff30),
    supabase
      .from("weight_entries")
      .select("weight_kg")
      .eq("user_id", userId)
      .order("measured_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("weight_entries")
      .select("measured_at, weight_kg")
      .eq("user_id", userId)
      .gte("measured_at", cutoff30)
      .order("measured_at", { ascending: true }),
    supabase
      .from("doses")
      .select("peptide_name")
      .eq("user_id", userId)
      .order("taken_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("doses")
      .select("taken_at, peptide_name")
      .eq("user_id", userId)
      .gte("taken_at", today),
    supabase
      .from("doses")
      .select("taken_at, peptide_name, frequency")
      .eq("user_id", userId)
      .gte("taken_at", cutoff7),
    supabase
      .from("doses")
      .select("taken_at, peptide_name, frequency")
      .eq("user_id", userId)
      .gte("taken_at", cutoff30),
    supabase
      .from("sleep_entries")
      .select("slept_at, hours")
      .eq("user_id", userId)
      .gte("slept_at", cutoff30),
    supabase
      .from("side_effects")
      .select("occurred_at")
      .eq("user_id", userId)
      .gte("occurred_at", today),
    supabase
      .from("side_effects")
      .select("occurred_at")
      .eq("user_id", userId)
      .gte("occurred_at", cutoff30),
    supabase
      .from("profiles")
      .select(
        "daily_calorie_target, protein_target_g, carbs_target_g, fat_target_g, nutrition_goal_type, nutrition_targets_source, primary_goal",
      )
      .eq("id", userId)
      .maybeSingle(),
  ]);

  for (const res of [
    foodTodayRes,
    food7Res,
    food30Res,
    waterTodayRes,
    water7Res,
    water30Res,
    weightRes,
    weight30Res,
    doseRes,
    doseTodayRes,
    dose7Res,
    dose30Res,
    sleepRes,
    symptomTodayRes,
    symptom30Res,
    profileRes,
  ]) {
    if (res.error) throw res.error;
  }

  const foodRows = (foodTodayRes.data ?? []).filter((row) => dayKey(row.eaten_at) === today);
  const waterRows = (waterTodayRes.data ?? []).filter((row) => dayKey(row.drank_at) === today);
  const doseTodayRows = (doseTodayRes.data ?? []).filter((row) => dayKey(row.taken_at) === today);
  const symptomTodayRows = (symptomTodayRes.data ?? []).filter(
    (row) => dayKey(row.occurred_at) === today,
  );
  const food30Rows = food30Res.data ?? [];
  const water30Rows = water30Res.data ?? [];
  const dose7Rows = dose7Res.data ?? [];
  const dose30Rows = dose30Res.data ?? [];
  const weight30Rows = weight30Res.data ?? [];
  const symptom30Rows = symptom30Res.data ?? [];
  const food7Rows = food30Rows.filter((row) => dayKey(row.eaten_at) >= cutoff7);
  const water7Rows = water30Rows.filter((row) => dayKey(row.drank_at) >= cutoff7);
  const weight7Rows = weight30Rows.filter((row) => dayKey(row.measured_at) >= cutoff7);
  const symptom7Rows = symptom30Rows.filter((row) => dayKey(row.occurred_at) >= cutoff7);
  const sleep30Rows = sleepRes.data ?? [];
  const sleep7Rows = sleep30Rows.filter((row) => dayKey(row.slept_at) >= cutoff7);
  const profile = profileRes.data;
  const doseExpected7 = doseExpected(dose7Rows, 7);
  const doseExpected30 = doseExpected(dose30Rows, 30);
  const doseAdherence7 = doseExpected7 > 0 ? Math.min(100, (dose7Rows.length / doseExpected7) * 100) : null;
  const doseAdherence30 =
    doseExpected30 > 0 ? Math.min(100, (dose30Rows.length / doseExpected30) * 100) : null;

  return {
    caloriesIn: foodRows.reduce((sum, row) => sum + (Number(row.calories_estimate) || 0), 0),
    proteinG: foodRows.reduce((sum, row) => sum + (Number(row.protein_g) || 0), 0),
    carbsG: foodRows.reduce((sum, row) => sum + (Number(row.carbs_g) || 0), 0),
    fatG: foodRows.reduce((sum, row) => sum + (Number(row.fat_g) || 0), 0),
    waterMl: waterRows.reduce((sum, row) => sum + (Number(row.amount_ml) || 0), 0),
    doseCountToday: doseTodayRows.length,
    symptomCountToday: symptomTodayRows.length,
    latestWeightKg:
      weightRes.data?.weight_kg === undefined || weightRes.data?.weight_kg === null
        ? null
        : Number(weightRes.data.weight_kg),
    latestDoseName: doseRes.data?.peptide_name ?? null,
    doseTodayName: doseTodayRows[0]?.peptide_name ?? null,
    sleepAvgHours:
      sleep7Rows.length > 0
        ? sleep7Rows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0) / sleep7Rows.length
        : null,
    streaks: {
      foodDays7: uniqueDayCount(food7Res.data ?? [], "eaten_at"),
      waterDays7: uniqueDayCount(water7Res.data ?? [], "drank_at"),
      doseDays7: uniqueDayCount(dose7Rows, "taken_at"),
      loggingDays7: loggingDays([
        [food7Rows, "eaten_at"],
        [water7Rows, "drank_at"],
        [dose7Rows, "taken_at"],
        [weight7Rows, "measured_at"],
        [sleep7Rows, "slept_at"],
        [symptom7Rows, "occurred_at"],
      ]),
      loggingDays30: loggingDays([
        [food30Rows, "eaten_at"],
        [water30Rows, "drank_at"],
        [dose30Rows, "taken_at"],
        [weight30Rows, "measured_at"],
        [sleep30Rows, "slept_at"],
        [symptom30Rows, "occurred_at"],
      ]),
    },
    windows: {
      sevenDay: {
        proteinAvgG: food7Rows.reduce((sum, row) => sum + (Number(row.protein_g) || 0), 0) / 7,
        waterAvgMl: water7Rows.reduce((sum, row) => sum + (Number(row.amount_ml) || 0), 0) / 7,
        doseLogged: dose7Rows.length,
        doseExpected: doseExpected7,
        doseAdherencePct: doseAdherence7,
        weightDeltaKg: weightDelta(weight7Rows),
      },
      thirtyDay: {
        proteinAvgG: food30Rows.reduce((sum, row) => sum + (Number(row.protein_g) || 0), 0) / 30,
        waterAvgMl: water30Rows.reduce((sum, row) => sum + (Number(row.amount_ml) || 0), 0) / 30,
        doseLogged: dose30Rows.length,
        doseExpected: doseExpected30,
        doseAdherencePct: doseAdherence30,
        weightDeltaKg: weightDelta(weight30Rows),
      },
    },
    targets: {
      calories:
        profile?.daily_calorie_target === null || profile?.daily_calorie_target === undefined
          ? null
          : Number(profile.daily_calorie_target),
      proteinG:
        profile?.protein_target_g === null || profile?.protein_target_g === undefined
          ? null
          : Number(profile.protein_target_g),
      carbsG:
        profile?.carbs_target_g === null || profile?.carbs_target_g === undefined
          ? null
          : Number(profile.carbs_target_g),
      fatG:
        profile?.fat_target_g === null || profile?.fat_target_g === undefined
          ? null
          : Number(profile.fat_target_g),
      goalType: profile?.nutrition_goal_type ?? null,
      primaryGoal: profile?.primary_goal ?? null,
      source: profile?.nutrition_targets_source ?? null,
    },
  };
}

export function SharedUserContextProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["native-user-context", user?.id],
    queryFn: () => loadUserContext(user!.id),
    enabled: Boolean(user?.id),
  });

  return (
    <SharedUserContext.Provider
      value={{
        data: query.data,
        error: query.error,
        isLoading: query.isLoading,
        refresh: async () => {
          await queryClient.invalidateQueries({ queryKey: ["native-user-context", user?.id] });
        },
      }}
    >
      {children}
    </SharedUserContext.Provider>
  );
}

export function useSharedUserContext() {
  const value = useContext(SharedUserContext);
  if (!value) throw new Error("useSharedUserContext must be used inside SharedUserContextProvider");
  return value;
}
