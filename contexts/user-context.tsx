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
  };
  targets: {
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    goalType: string | null;
    source: string | null;
  };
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

async function loadUserContext(userId: string): Promise<UserContextData> {
  const supabase = getSupabase();
  const today = todayKey();
  const cutoff7 = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);

  const [
    foodTodayRes,
    food7Res,
    waterTodayRes,
    water7Res,
    weightRes,
    doseRes,
    doseTodayRes,
    dose7Res,
    sleepRes,
    symptomTodayRes,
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
      .from("doses")
      .select("taken_at, peptide_name")
      .eq("user_id", userId)
      .gte("taken_at", today),
    supabase
      .from("doses")
      .select("taken_at")
      .eq("user_id", userId)
      .gte("taken_at", cutoff7),
    supabase
      .from("sleep_entries")
      .select("slept_at, hours")
      .eq("user_id", userId)
      .gte("slept_at", cutoff7),
    supabase
      .from("side_effects")
      .select("occurred_at")
      .eq("user_id", userId)
      .gte("occurred_at", today),
    supabase
      .from("profiles")
      .select(
        "daily_calorie_target, protein_target_g, carbs_target_g, fat_target_g, nutrition_goal_type, nutrition_targets_source",
      )
      .eq("id", userId)
      .maybeSingle(),
  ]);

  for (const res of [
    foodTodayRes,
    food7Res,
    waterTodayRes,
    water7Res,
    weightRes,
    doseRes,
    doseTodayRes,
    dose7Res,
    sleepRes,
    symptomTodayRes,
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
  const sleepRows = sleepRes.data ?? [];
  const profile = profileRes.data;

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
      sleepRows.length > 0
        ? sleepRows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0) / sleepRows.length
        : null,
    streaks: {
      foodDays7: uniqueDayCount(food7Res.data ?? [], "eaten_at"),
      waterDays7: uniqueDayCount(water7Res.data ?? [], "drank_at"),
      doseDays7: uniqueDayCount(dose7Res.data ?? [], "taken_at"),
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
