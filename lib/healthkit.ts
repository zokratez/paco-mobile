import { Platform } from "react-native";

type HealthSignals = {
  steps: number | null;
  activeEnergyKcal: number | null;
  weightKg: number | null;
};

const READ_TYPES = [
  "HKQuantityTypeIdentifierStepCount",
  "HKQuantityTypeIdentifierActiveEnergyBurned",
  "HKQuantityTypeIdentifierBodyMass",
] as const;

function startOfToday() {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

function oneYearAgo() {
  const date = new Date();
  date.setFullYear(date.getFullYear() - 1);
  return date;
}

async function loadHealthKit() {
  if (Platform.OS !== "ios") return null;
  return import("@kingstinct/react-native-healthkit");
}

export async function requestHealthKitSignals() {
  const healthkit = await loadHealthKit();
  if (!healthkit) throw new Error("HealthKit is iOS-only.");
  if (!healthkit.isHealthDataAvailable()) {
    throw new Error("HealthKit is not available on this device.");
  }

  await healthkit.requestAuthorization({
    toRead: [...READ_TYPES],
  });
}

export async function readHealthKitSignals(): Promise<HealthSignals> {
  const healthkit = await loadHealthKit();
  if (!healthkit) return { steps: null, activeEnergyKcal: null, weightKg: null };
  if (!healthkit.isHealthDataAvailable()) {
    return { steps: null, activeEnergyKcal: null, weightKg: null };
  }

  const today = startOfToday();
  const now = new Date();
  const [steps, activeEnergy, weight] = await Promise.all([
    healthkit.queryStatisticsForQuantity(
      "HKQuantityTypeIdentifierStepCount",
      ["cumulativeSum"],
      {
        filter: { date: { startDate: today, endDate: now } },
        unit: "count",
      },
    ),
    healthkit.queryStatisticsForQuantity(
      "HKQuantityTypeIdentifierActiveEnergyBurned",
      ["cumulativeSum"],
      {
        filter: { date: { startDate: today, endDate: now } },
        unit: "kcal",
      },
    ),
    healthkit.queryStatisticsForQuantity(
      "HKQuantityTypeIdentifierBodyMass",
      ["mostRecent"],
      {
        filter: { date: { startDate: oneYearAgo(), endDate: now } },
        unit: "kg",
      },
    ),
  ]);

  return {
    steps: steps.sumQuantity?.quantity ?? null,
    activeEnergyKcal: activeEnergy.sumQuantity?.quantity ?? null,
    weightKg: weight.mostRecentQuantity?.quantity ?? null,
  };
}
