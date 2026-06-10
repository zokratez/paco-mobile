import {
  computeGoalProgress,
  type GoalSignalSnapshot,
  type UserGoal,
} from "./progress";

function assertEqual(actual: unknown, expected: unknown, label: string) {
  if (!Object.is(actual, expected)) {
    throw new Error(`${label}: expected ${String(expected)}, received ${String(actual)}`);
  }
}

const snapshot: GoalSignalSnapshot = {
  todayKey: "2026-06-10",
  food: [
    { eatenAt: "2026-06-10T09:00:00.000Z", proteinG: 35 },
    { eatenAt: "2026-06-10T14:00:00.000Z", proteinG: 30 },
    { eatenAt: "2026-06-09T14:00:00.000Z", proteinG: 20 },
  ],
  water: [
    { drankAt: "2026-06-10T10:00:00.000Z", amountMl: 500 },
    { drankAt: "2026-06-10T16:00:00.000Z", amountMl: 750 },
  ],
  weights: [
    { measuredAt: "2026-06-01T08:00:00.000Z", weightKg: 100 },
    { measuredAt: "2026-06-10T08:00:00.000Z", weightKg: 97 },
  ],
  doses: [
    {
      takenAt: "2026-06-04T08:00:00.000Z",
      peptideName: "Tirzepatida",
      frequency: "weekly",
    },
    {
      takenAt: "2026-06-10T08:00:00.000Z",
      peptideName: "Tirzepatida",
      frequency: "weekly",
    },
  ],
  healthkit: {
    stepsToday: 8400,
    activeEnergyKcalToday: 620,
  },
};

const baseGoal = {
  source: "user",
  status: "active",
  startsAt: "2026-06-04",
  endsAt: null,
} satisfies Pick<UserGoal, "source" | "status" | "startsAt" | "endsAt">;

const goals: Record<string, UserGoal> = {
  protein: {
    ...baseGoal,
    id: "protein",
    goalType: "protein_daily",
    targetValue: 100,
    targetUnit: "g",
  },
  water: {
    ...baseGoal,
    id: "water",
    goalType: "water_daily",
    targetValue: 2000,
    targetUnit: "ml",
  },
  weight: {
    ...baseGoal,
    id: "weight",
    goalType: "weight_target",
    targetValue: 95,
    targetUnit: "kg",
    metadata: { startWeightKg: 100 },
  },
  streak: {
    ...baseGoal,
    id: "streak",
    goalType: "food_logging_streak",
    targetValue: 2,
    targetUnit: "days",
  },
  dose: {
    ...baseGoal,
    id: "dose",
    goalType: "dose_adherence",
    targetValue: 100,
    targetUnit: "percent",
  },
  steps: {
    ...baseGoal,
    id: "steps",
    goalType: "steps_daily",
    targetValue: 10000,
    targetUnit: "steps",
  },
};

assertEqual(computeGoalProgress(goals.protein, snapshot).currentValue, 65, "protein");
assertEqual(computeGoalProgress(goals.water, snapshot).currentValue, 1250, "water");
assertEqual(computeGoalProgress(goals.weight, snapshot).currentValue, 3, "weight");
assertEqual(computeGoalProgress(goals.streak, snapshot).currentValue, 2, "streak");
assertEqual(computeGoalProgress(goals.dose, snapshot).currentValue, 100, "dose");
assertEqual(computeGoalProgress(goals.steps, snapshot).currentValue, 8400, "steps");
