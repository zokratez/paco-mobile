export type GoalSource = "user" | "paco_recommended";
export type GoalStatus = "active" | "paused" | "completed" | "archived";

export type GoalType =
  | "protein_daily"
  | "water_daily"
  | "weight_target"
  | "food_logging_streak"
  | "dose_adherence"
  | "steps_daily"
  | "active_energy_daily"
  | (string & {});

export type UserGoal = {
  id: string;
  goalType: GoalType;
  targetValue: number;
  targetUnit: string;
  source: GoalSource;
  status: GoalStatus;
  startsAt: string;
  endsAt: string | null;
  metadata?: Record<string, unknown>;
};

export type GoalSignalSnapshot = {
  todayKey: string;
  food: Array<{
    eatenAt: string;
    proteinG?: number | null;
  }>;
  water: Array<{
    drankAt: string;
    amountMl?: number | null;
  }>;
  weights: Array<{
    measuredAt: string;
    weightKg?: number | null;
  }>;
  doses: Array<{
    takenAt: string;
    peptideName?: string | null;
    frequency?: string | null;
  }>;
  healthkit?: {
    stepsToday?: number | null;
    activeEnergyKcalToday?: number | null;
  };
};

export type GoalProgress = {
  goalId: string;
  goalType: GoalType;
  currentValue: number | null;
  targetValue: number;
  unit: string;
  percent: number | null;
  status: "not_started" | "in_progress" | "met" | "unknown";
  derivation: string;
};

function dayKey(value: string) {
  return value.slice(0, 10);
}

function clampPercent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function sum(values: Array<number | null | undefined>): number {
  return values.reduce<number>((total, value) => total + (Number(value) || 0), 0);
}

function uniqueDays(values: string[], startsAt: string, endsAt: string | null) {
  return new Set(
    values
      .map(dayKey)
      .filter((key) => key >= startsAt)
      .filter((key) => (endsAt ? key <= endsAt : true)),
  ).size;
}

function expectedDosesForFrequency(frequency: string | null | undefined, days: number) {
  if (frequency === "twice-daily") return days * 2;
  if (frequency === "every-other-day") return Math.ceil(days / 2);
  if (frequency === "twice-weekly") return Math.ceil((days / 7) * 2);
  if (frequency === "weekly") return Math.ceil(days / 7);
  if (frequency === "daily") return days;
  return 0;
}

function daysBetweenInclusive(start: string, end: string) {
  const startMs = Date.parse(`${start}T00:00:00.000Z`);
  const endMs = Date.parse(`${end}T00:00:00.000Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return 0;
  return Math.floor((endMs - startMs) / 86_400_000) + 1;
}

function doseExpected(goal: UserGoal, snapshot: GoalSignalSnapshot) {
  const end = goal.endsAt && goal.endsAt < snapshot.todayKey ? goal.endsAt : snapshot.todayKey;
  const days = daysBetweenInclusive(goal.startsAt, end);
  const byPeptide = new Map<string, string | null | undefined>();
  for (const dose of snapshot.doses) {
    const key = (dose.peptideName ?? "unknown").trim().toLowerCase();
    if (!byPeptide.has(key)) byPeptide.set(key, dose.frequency);
  }
  return Array.from(byPeptide.values()).reduce<number>(
    (total, frequency) => total + expectedDosesForFrequency(frequency, days),
    0,
  );
}

function result(
  goal: UserGoal,
  currentValue: number | null,
  derivation: string,
): GoalProgress {
  const percent =
    currentValue === null || goal.targetValue <= 0
      ? null
      : clampPercent((currentValue / goal.targetValue) * 100);
  return {
    goalId: goal.id,
    goalType: goal.goalType,
    currentValue,
    targetValue: goal.targetValue,
    unit: goal.targetUnit,
    percent,
    status:
      currentValue === null
        ? "unknown"
        : currentValue <= 0
          ? "not_started"
          : percent !== null && percent >= 100
            ? "met"
            : "in_progress",
    derivation,
  };
}

export function computeGoalProgress(
  goal: UserGoal,
  snapshot: GoalSignalSnapshot,
): GoalProgress {
  if (goal.goalType === "protein_daily") {
    const todayFood = snapshot.food.filter((row) => dayKey(row.eatenAt) === snapshot.todayKey);
    return result(
      goal,
      sum(todayFood.map((row) => row.proteinG)),
      "sum(food_photos.protein_g) for today",
    );
  }

  if (goal.goalType === "water_daily") {
    const todayWater = snapshot.water.filter((row) => dayKey(row.drankAt) === snapshot.todayKey);
    return result(
      goal,
      sum(todayWater.map((row) => row.amountMl)),
      "sum(water_entries.amount_ml) for today",
    );
  }

  if (goal.goalType === "weight_target") {
    const latest = [...snapshot.weights]
      .filter((row) => row.weightKg !== null && row.weightKg !== undefined)
      .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt))[0];
    if (!latest?.weightKg) {
      return result(goal, null, "latest(weight_entries.weight_kg)");
    }
    const startWeight = Number(goal.metadata?.startWeightKg);
    const target = goal.targetValue;
    const current = latest.weightKg;
    const totalDelta = Math.abs((Number.isFinite(startWeight) ? startWeight : current) - target);
    const progressDelta = Math.abs((Number.isFinite(startWeight) ? startWeight : current) - current);
    const progressValue = totalDelta <= 0 ? 0 : progressDelta;
    return {
      ...result(goal, progressValue, "latest weight compared with metadata.startWeightKg and target"),
      percent: totalDelta <= 0 ? null : clampPercent((progressDelta / totalDelta) * 100),
    };
  }

  if (goal.goalType === "food_logging_streak") {
    return result(
      goal,
      uniqueDays(
        snapshot.food.map((row) => row.eatenAt),
        goal.startsAt,
        goal.endsAt,
      ),
      "count unique days with food_photos rows in goal window",
    );
  }

  if (goal.goalType === "dose_adherence") {
    const expected = doseExpected(goal, snapshot);
    const logged = uniqueDays(
      snapshot.doses.map((row) => row.takenAt),
      goal.startsAt,
      goal.endsAt,
    );
    const adherence = expected > 0 ? clampPercent((logged / expected) * 100) : null;
    return result(
      goal,
      adherence,
      "unique logged dose days divided by expected dose count from frequency",
    );
  }

  if (goal.goalType === "steps_daily") {
    return result(goal, snapshot.healthkit?.stepsToday ?? null, "HealthKit step count for today");
  }

  if (goal.goalType === "active_energy_daily") {
    return result(
      goal,
      snapshot.healthkit?.activeEnergyKcalToday ?? null,
      "HealthKit active energy for today",
    );
  }

  return result(goal, null, "unknown goal_type; no progress derivation registered");
}
