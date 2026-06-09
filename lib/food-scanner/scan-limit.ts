import * as storage from "../storage-adapter";

export const FREE_FOOD_SCAN_DAILY_LIMIT = 5;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function keyFor(userId: string, date = todayKey()) {
  return `paco.food-scans.${userId}.${date}`;
}

export async function getFoodScanUsage(userId: string) {
  const raw = await storage.getItem(keyFor(userId));
  const used = raw ? Number(raw) : 0;
  return Number.isFinite(used) && used > 0 ? used : 0;
}

export async function recordFoodScanUsage(userId: string) {
  const used = await getFoodScanUsage(userId);
  const next = used + 1;
  await storage.setItem(keyFor(userId), String(next));
  return next;
}

export async function assertCanUseFreeFoodScan(userId: string) {
  const used = await getFoodScanUsage(userId);
  if (used >= FREE_FOOD_SCAN_DAILY_LIMIT) {
    throw new Error("Free scan limit reached for today.");
  }
  return {
    used,
    remaining: FREE_FOOD_SCAN_DAILY_LIMIT - used,
    limit: FREE_FOOD_SCAN_DAILY_LIMIT,
  };
}
