import { Platform } from "react-native";

type HealthSignals = {
  steps: number | null;
  activeEnergyKcal: number | null;
  weightKg: number | null;
  heartRateBpm: number | null;
};

const READ_TYPES = [
  "HKQuantityTypeIdentifierStepCount",
  "HKQuantityTypeIdentifierActiveEnergyBurned",
  "HKQuantityTypeIdentifierBodyMass",
  "HKQuantityTypeIdentifierHeartRate",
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
  if (!healthkit) {
    return { steps: null, activeEnergyKcal: null, weightKg: null, heartRateBpm: null };
  }
  if (!healthkit.isHealthDataAvailable()) {
    return { steps: null, activeEnergyKcal: null, weightKg: null, heartRateBpm: null };
  }

  const today = startOfToday();
  const now = new Date();
  const [steps, activeEnergy, weight, heartRate] = await Promise.all([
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
    healthkit.queryStatisticsForQuantity(
      "HKQuantityTypeIdentifierHeartRate",
      ["mostRecent"],
      {
        filter: { date: { startDate: today, endDate: now } },
        unit: "count/min",
      },
    ).catch(() => null),
  ]);

  return {
    steps: steps.sumQuantity?.quantity ?? null,
    activeEnergyKcal: activeEnergy.sumQuantity?.quantity ?? null,
    weightKg: weight.mostRecentQuantity?.quantity ?? null,
    heartRateBpm: heartRate?.mostRecentQuantity?.quantity ?? null,
  };
}
