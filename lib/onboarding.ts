import { getSupabase } from "./supabase";
import { deriveNutritionTargets, type GoalType } from "./nutrition-targets";

export type PrimaryGoal = "lose_weight" | "build_muscle" | "dial_in_peptides" | "other";
export type GoalPace = "tranquilo" | "constante" | "agresivo";

export type OnboardingPlan = {
  carbsG: number;
  dailyCalories: number;
  fatG: number;
  nutritionGoalType: GoalType;
  proteinG: number;
  source: "profile" | "tdee" | "goal_fallback";
  stepsTarget: number;
};

export type OnboardingDraft = {
  aiProcessingConsent: boolean;
  alertRulesEnabled: boolean;
  birthYear: number | null;
  currentWeightKg: number | null;
  dataImprovementConsent: boolean;
  displayName: string | null;
  goalPace: GoalPace;
  goalWeightKg: number | null;
  medicalDataConsent: boolean;
  peptideDoseMg: number | null;
  peptideName: string | null;
  primaryGoal: PrimaryGoal;
};

const POLICY_VERSION = "2026-06-15";

export const INTRO_MESSAGE =
  "Soy Bukowski: mentor, guía y esa voz incómoda que no te deja olvidar el mapa. Me dices qué quieres cambiar; yo leo tus señales, te recuerdo dónde estabas, dónde estás y hacia dónde vas. No soy médico. Soy biblioteca con pulso.";

function nutritionGoalFor(primaryGoal: PrimaryGoal): GoalType {
  if (primaryGoal === "build_muscle") return "gain";
  if (primaryGoal === "lose_weight") return "lose";
  return "maintain";
}

function stepsForPace(pace: GoalPace) {
  if (pace === "agresivo") return 10000;
  if (pace === "tranquilo") return 6000;
  return 8000;
}

function genericForPeptide(name: string) {
  const normalized = name.toLowerCase();
  if (normalized.includes("tirz") || normalized.includes("mounjaro") || normalized.includes("zepbound")) {
    return "tirzepatide";
  }
  if (normalized.includes("reta")) return "retatrutide";
  if (normalized.includes("lira")) return "liraglutide";
  if (normalized.includes("sema") || normalized.includes("ozempic") || normalized.includes("wegovy")) {
    return "semaglutide";
  }
  return "other";
}

export function buildOnboardingPlan(draft: OnboardingDraft): OnboardingPlan {
  const nutritionGoalType = nutritionGoalFor(draft.primaryGoal);
  const derived = deriveNutritionTargets({
    age: draft.birthYear ? new Date().getFullYear() - draft.birthYear : null,
    goalType: nutritionGoalType,
    goalWeightKg: draft.goalWeightKg,
    heightCm: null,
    sex: null,
    weightKg: draft.currentWeightKg,
  });

  return {
    carbsG: derived.targets.carbsG ?? 0,
    dailyCalories: derived.targets.dailyCalories ?? 1800,
    fatG: derived.targets.fatG ?? 0,
    nutritionGoalType,
    proteinG: derived.targets.proteinG ?? 140,
    source: derived.source,
    stepsTarget: stepsForPace(draft.goalPace),
  };
}

export function planSentence(draft: OnboardingDraft) {
  const plan = buildOnboardingPlan(draft);
  const goalText =
    draft.primaryGoal === "lose_weight" && draft.goalWeightKg
      ? `Para bajar hacia ${draft.goalWeightKg.toFixed(1)} kg`
      : draft.primaryGoal === "build_muscle"
        ? "Para construir músculo sin perder el mapa"
        : draft.primaryGoal === "dial_in_peptides"
          ? "Para afinar tus péptidos sin inventar certezas"
          : "Para empezar con un mapa simple";

  return `${goalText}: ${plan.dailyCalories} kcal, ${plan.proteinG} g proteína, ${plan.stepsTarget.toLocaleString("es-MX")} pasos. Estimado, no orden médica.`;
}

async function currentUserId() {
  const {
    data: { user },
    error,
  } = await getSupabase().auth.getUser();
  if (error || !user) throw new Error(error?.message ?? "Not signed in");
  return user.id;
}

export async function loadOnboardingCompletedAt(userId: string) {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("onboarding_completed_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.onboarding_completed_at ?? null;
}

export async function startOnboardingThread() {
  const userId = await currentUserId();
  const supabase = getSupabase();
  const { data: thread, error: threadError } = await supabase
    .from("coach_threads")
    .insert({ title: "Bukowski onboarding", user_id: userId })
    .select("id")
    .single();
  if (threadError || !thread) throw threadError ?? new Error("Could not create onboarding thread");

  const { error: messageError } = await supabase.from("coach_messages").insert({
    content: INTRO_MESSAGE,
    role: "assistant",
    thread_id: thread.id,
    user_id: userId,
  });
  if (messageError) throw messageError;
  return thread.id as string;
}

export async function appendOnboardingMessage({
  content,
  role,
  threadId,
}: {
  content: string;
  role: "assistant" | "user";
  threadId: string;
}) {
  const userId = await currentUserId();
  const { error } = await getSupabase().from("coach_messages").insert({
    content,
    role,
    thread_id: threadId,
    user_id: userId,
  });
  if (error) throw error;
}

export async function finishOnboarding(draft: OnboardingDraft, threadId: string | null) {
  const userId = await currentUserId();
  const supabase = getSupabase();
  const plan = buildOnboardingPlan(draft);
  const now = new Date().toISOString();
  const displayName = draft.displayName?.trim() || null;
  const peptideName = draft.peptideName?.trim() || null;

  if (draft.currentWeightKg) {
    const { error } = await supabase.from("weight_entries").insert({
      body_fat_pct: null,
      measured_at: now,
      user_id: userId,
      waist_cm: null,
      weight_kg: draft.currentWeightKg,
    });
    if (error) throw error;
  }

  let medicationId: string | null = null;
  if (peptideName) {
    const { data: medication, error } = await supabase
      .from("medications")
      .insert({
        concentration_mg_per_ml: null,
        generic_name: genericForPeptide(peptideName),
        is_active: true,
        name: peptideName,
        user_id: userId,
      })
      .select("id")
      .single();
    if (error || !medication) throw error ?? new Error("Could not save medication");
    medicationId = medication.id as string;
  }

  if (peptideName && draft.peptideDoseMg) {
    const { error } = await supabase.from("doses").insert({
      dose_mg: draft.peptideDoseMg,
      frequency: "weekly",
      frequency_detail: "captured_onboarding",
      injection_site: null,
      medication_id: medicationId,
      notes: "Capturado en onboarding. Verifica el plan con tu médico.",
      peptide_name: peptideName,
      route: "subcutaneous",
      taken_at: now,
      user_id: userId,
    });
    if (error) throw error;
  }

  const consentRows = [
    { consent_type: "medical_data_storage", granted: draft.medicalDataConsent },
    { consent_type: "data_use_for_improvement", granted: draft.dataImprovementConsent },
    { consent_type: "ai_processing", granted: draft.aiProcessingConsent },
  ].map((row) => ({
    ...row,
    granted_at: row.granted ? now : null,
    policy_version: POLICY_VERSION,
    revoked_at: null,
    user_id: userId,
  }));
  const { error: consentError } = await supabase.from("consents").insert(consentRows);
  if (consentError) throw consentError;

  if (draft.alertRulesEnabled) {
    const { error: alertError } = await supabase.from("alert_rules").insert([
      {
        comparator: "=",
        enabled: true,
        message: "Si no aparece tu dosis del día, PACO te avisa.",
        metric: "dose_count_today",
        rule_type: "dose_missed",
        threshold: 0,
        user_id: userId,
      },
      {
        comparator: "<",
        enabled: true,
        message: "Si la proteína se queda corta, PACO lo pone en el mapa.",
        metric: "protein_g",
        rule_type: "metric_below",
        threshold: plan.proteinG,
        user_id: userId,
      },
    ]);
    if (alertError) throw alertError;
  }

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      avatar_color: displayName ? "#C99B6A" : null,
      birth_year: draft.birthYear,
      carbs_target_g: plan.carbsG,
      daily_calorie_target: plan.dailyCalories,
      display_name: displayName,
      fat_target_g: plan.fatG,
      goal_weight_kg: draft.goalWeightKg,
      nutrition_goal_type: plan.nutritionGoalType,
      nutrition_targets_source: "onboarding",
      onboarding_completed_at: now,
      primary_goal: draft.primaryGoal,
      protein_target_g: plan.proteinG,
    })
    .eq("id", userId);
  if (profileError) throw profileError;

  if (threadId) {
    await appendOnboardingMessage({
      content: "Listo. Ya tengo tu mapa. Yo te aviso.",
      role: "assistant",
      threadId,
    });
  }
}
