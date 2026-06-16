export type Sex = "male" | "female" | "other";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type GoalType = "lose" | "maintain" | "gain";

export type NutritionTargetSet = {
  dailyCalories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
};

export type DerivedNutritionTargets = {
  source: "profile" | "tdee" | "goal_fallback";
  targets: NutritionTargetSet;
};

const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const GOAL_MACRO_CONFIG: Record<
  GoalType,
  { fallbackProteinShare: number; fatRatio: number; proteinPerKg: number }
> = {
  lose: { fallbackProteinShare: 0.3, fatRatio: 0.3, proteinPerKg: 1.8 },
  maintain: { fallbackProteinShare: 0.25, fatRatio: 0.3, proteinPerKg: 1.6 },
  gain: { fallbackProteinShare: 0.22, fatRatio: 0.25, proteinPerKg: 1.8 },
};

function roundToNearest(value: number, nearest: number) {
  return Math.round(value / nearest) * nearest;
}

function positiveNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function nonNegativeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function calculateEnergy({
  activityLevel,
  age,
  goalType,
  heightCm,
  sex,
  weightKg,
}: {
  activityLevel: ActivityLevel;
  age: number | null;
  goalType: GoalType;
  heightCm: number | null;
  sex: Sex | null;
  weightKg: number | null;
}) {
  if (!sex || !age || !heightCm || !weightKg) return null;

  const sexConstant = sex === "male" ? 5 : sex === "female" ? -161 : -78;
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + sexConstant;
  const tdee = bmr * ACTIVITY_MULTIPLIERS[activityLevel];
  const adjusted =
    goalType === "lose"
      ? Math.max(1200, tdee - Math.min(500, tdee * 0.2))
      : goalType === "gain"
        ? tdee + 250
        : tdee;

  return {
    calories: roundToNearest(adjusted, 10),
    weightKg,
  };
}

export function calculateGoalAwareMacros({
  calorieTarget,
  currentWeightKg,
  goalType,
  goalWeightKg,
  proteinOverrideG,
}: {
  calorieTarget: number;
  currentWeightKg: number;
  goalType: GoalType;
  goalWeightKg: number | null;
  proteinOverrideG?: number | null;
}) {
  const config = GOAL_MACRO_CONFIG[goalType];
  const referenceWeightKg = Math.min(currentWeightKg, goalWeightKg ?? Infinity, 120);
  let protein = Math.round(
    proteinOverrideG ?? Math.min(180, Math.max(90, referenceWeightKg * config.proteinPerKg)),
  );
  protein = Math.min(180, Math.max(90, protein));

  let desiredFat = Math.round((calorieTarget * config.fatRatio) / 9);

  while (protein > 90 && protein * 4 + desiredFat * 9 > calorieTarget) {
    protein -= 1;
  }

  if (protein * 4 + desiredFat * 9 > calorieTarget) {
    desiredFat = Math.max(0, Math.floor((calorieTarget - protein * 4) / 9));
  }

  let best: { carbs: number; fat: number; score: number } | null = null;
  const maxFat = Math.max(0, Math.floor((calorieTarget - protein * 4) / 9));
  for (let fat = 0; fat <= maxFat; fat += 1) {
    const remainingCalories = calorieTarget - protein * 4 - fat * 9;
    if (remainingCalories < 0 || remainingCalories % 4 !== 0) continue;
    const score = Math.abs(fat - desiredFat);
    if (!best || score < best.score) {
      best = { carbs: remainingCalories / 4, fat, score };
    }
  }

  if (best) return { carbs: best.carbs, fat: best.fat, protein };

  const fat = maxFat;
  const carbs = Math.max(0, Math.round((calorieTarget - protein * 4 - fat * 9) / 4));
  return { carbs, fat, protein };
}

function fallbackCaloriesFromGoal({
  goalType,
  proteinG,
}: {
  goalType: GoalType;
  proteinG: number;
}) {
  const rawCalories = (proteinG * 4) / GOAL_MACRO_CONFIG[goalType].fallbackProteinShare;
  const floor = goalType === "gain" ? 1600 : 1200;
  return roundToNearest(Math.max(floor, rawCalories), 10);
}

export function deriveNutritionTargets({
  activityLevel = "light",
  age,
  goalType = "lose",
  goalWeightKg,
  heightCm,
  persistedTargets,
  sex,
  weightKg,
}: {
  activityLevel?: ActivityLevel;
  age: number | null;
  goalType?: GoalType | null;
  goalWeightKg: number | null;
  heightCm: number | null;
  persistedTargets?: Partial<NutritionTargetSet>;
  sex: Sex | null;
  weightKg: number | null;
}): DerivedNutritionTargets {
  const normalizedGoal = goalType ?? "lose";
  const savedCalories = positiveNumber(persistedTargets?.dailyCalories);
  const savedProtein = positiveNumber(persistedTargets?.proteinG);
  const savedCarbs = nonNegativeNumber(persistedTargets?.carbsG);
  const savedFat = positiveNumber(persistedTargets?.fatG);
  const energy = calculateEnergy({
    activityLevel,
    age,
    goalType: normalizedGoal,
    heightCm,
    sex,
    weightKg,
  });
  const referenceWeight = energy?.weightKg ?? weightKg ?? goalWeightKg ?? 75;
  const fallbackProtein = Math.round(
    Math.min(180, Math.max(90, Math.min(referenceWeight, goalWeightKg ?? Infinity, 120) * 1.6)),
  );
  const baseProtein = savedProtein ?? fallbackProtein;
  const calorieTarget =
    savedCalories ??
    energy?.calories ??
    fallbackCaloriesFromGoal({
      goalType: normalizedGoal,
      proteinG: baseProtein,
    });
  const macroDefaults = calculateGoalAwareMacros({
    calorieTarget,
    currentWeightKg: referenceWeight,
    goalType: normalizedGoal,
    goalWeightKg,
    proteinOverrideG: savedProtein,
  });
  const hasPersistedTarget =
    savedCalories !== null || savedProtein !== null || savedCarbs !== null || savedFat !== null;

  return {
    source: hasPersistedTarget ? "profile" : energy ? "tdee" : "goal_fallback",
    targets: {
      dailyCalories: calorieTarget,
      proteinG: savedProtein ?? macroDefaults.protein,
      carbsG: savedCarbs ?? macroDefaults.carbs,
      fatG: savedFat ?? macroDefaults.fat,
    },
  };
}
