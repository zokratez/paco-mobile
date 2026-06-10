import { getSupabase } from "./supabase";
import type { FoodScanImage } from "./food-scanner/types";

export type DoseUnit = "mg" | "mcg";
export type DoseFrequency =
  | "daily"
  | "twice-daily"
  | "every-other-day"
  | "twice-weekly"
  | "weekly"
  | "cyclic"
  | "custom";
export type DoseRoute =
  | "subcutaneous"
  | "intramuscular"
  | "topical"
  | "nasal"
  | "oral"
  | "other";
export type InjectionSite =
  | "abdomen_left"
  | "abdomen_right"
  | "thigh_left"
  | "thigh_right"
  | "arm_left"
  | "arm_right";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack" | "meal";
export type SymptomCategory =
  | "nausea"
  | "fatigue"
  | "constipation"
  | "headache"
  | "injection_site"
  | "other";

function base64ToArrayBuffer(base64: string) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = base64.replace(/=+$/, "");
  const bytes: number[] = [];

  for (let index = 0; index < clean.length; index += 4) {
    const chunk =
      (chars.indexOf(clean[index] ?? "A") << 18) |
      (chars.indexOf(clean[index + 1] ?? "A") << 12) |
      ((chars.indexOf(clean[index + 2] ?? "A") & 63) << 6) |
      (chars.indexOf(clean[index + 3] ?? "A") & 63);

    bytes.push((chunk >> 16) & 255);
    if (index + 2 < clean.length) bytes.push((chunk >> 8) & 255);
    if (index + 3 < clean.length) bytes.push(chunk & 255);
  }

  return new Uint8Array(bytes).buffer;
}

function storageExtension(mimeType?: string) {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

async function currentUserId() {
  const {
    data: { user },
    error,
  } = await getSupabase().auth.getUser();
  if (error || !user) throw new Error(error?.message ?? "Not signed in");
  return user.id;
}

function doseToMg(amount: number, unit: DoseUnit) {
  return unit === "mcg" ? amount / 1000 : amount;
}

export async function logDose(input: {
  peptideName: string;
  doseAmount: number;
  doseUnit: DoseUnit;
  frequency: DoseFrequency;
  frequencyDetail: string | null;
  route: DoseRoute;
  injectionSite: InjectionSite | null;
  takenAt: Date;
  notes: string | null;
}) {
  const userId = await currentUserId();
  const routeIsInjection =
    input.route === "subcutaneous" || input.route === "intramuscular";
  const { error } = await getSupabase().from("doses").insert({
    user_id: userId,
    medication_id: null,
    peptide_name: input.peptideName.trim(),
    taken_at: input.takenAt.toISOString(),
    dose_mg: doseToMg(input.doseAmount, input.doseUnit),
    frequency: input.frequency,
    frequency_detail: input.frequencyDetail,
    route: input.route,
    injection_site: routeIsInjection ? input.injectionSite : null,
    notes: input.notes,
  });
  if (error) throw error;
}

export async function logWeight(input: {
  weightKg: number;
  waistCm: number | null;
  bodyFatPct: number | null;
  measuredAt: Date;
}) {
  const userId = await currentUserId();
  const { error } = await getSupabase().from("weight_entries").insert({
    user_id: userId,
    measured_at: input.measuredAt.toISOString(),
    weight_kg: input.weightKg,
    waist_cm: input.waistCm,
    body_fat_pct: input.bodyFatPct,
  });
  if (error) throw error;
}

export async function logFood(input: {
  eatenAt: Date;
  mealType: MealType;
  description: string | null;
  calories: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  image?: FoodScanImage | null;
}) {
  const userId = await currentUserId();
  const supabase = getSupabase();
  let storagePath: string | null = null;

  if (input.image?.base64) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    storagePath = `${userId}/${id}.${storageExtension(input.image.mimeType)}`;
    const upload = await supabase.storage
      .from("food-photos")
      .upload(storagePath, base64ToArrayBuffer(input.image.base64), {
        cacheControl: "3600",
        contentType: input.image.mimeType ?? "image/jpeg",
        upsert: false,
      });

    if (upload.error) throw upload.error;
  }

  const { error } = await supabase.from("food_photos").insert({
    user_id: userId,
    eaten_at: input.eatenAt.toISOString(),
    storage_path: storagePath,
    meal_type: input.mealType,
    description: input.description,
    calories_estimate: input.calories,
    protein_g: input.proteinG,
    carbs_g: input.carbsG,
    fat_g: input.fatG,
  });
  if (error) {
    if (storagePath) await supabase.storage.from("food-photos").remove([storagePath]);
    throw error;
  }
}

export async function logWater(input: {
  drankAt: Date;
  amountMl: number;
  note: string | null;
}) {
  const userId = await currentUserId();
  const { error } = await getSupabase().from("water_entries").insert({
    user_id: userId,
    drank_at: input.drankAt.toISOString(),
    amount_ml: input.amountMl,
    note: input.note,
  });
  if (error) throw error;
}

export async function logSleep(input: {
  sleptAt: string;
  hours: number;
  quality: number;
  notes: string | null;
}) {
  const userId = await currentUserId();
  const { error } = await getSupabase().from("sleep_entries").insert({
    user_id: userId,
    slept_at: input.sleptAt,
    hours: input.hours,
    quality: input.quality,
    notes: input.notes,
  });
  if (error) throw error;
}

export async function logSymptom(input: {
  occurredAt: Date;
  category: SymptomCategory;
  severity: number;
  notes: string | null;
}) {
  const userId = await currentUserId();
  const { error } = await getSupabase().from("side_effects").insert({
    user_id: userId,
    occurred_at: input.occurredAt.toISOString(),
    category: input.category,
    severity: input.severity,
    notes: input.notes,
  });
  if (error) throw error;
}
