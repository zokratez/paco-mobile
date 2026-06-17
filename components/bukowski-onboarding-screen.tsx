import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { requestHealthKitSignals } from "../lib/healthkit";
import {
  appendOnboardingMessage,
  buildOnboardingPlan,
  finishOnboarding,
  INTRO_MESSAGE,
  planSentence,
  startOnboardingThread,
  type GoalPace,
  type OnboardingDraft,
  type PrimaryGoal,
} from "../lib/onboarding";

type OnboardingScreenProps = {
  onComplete: () => void;
};

type StepKey =
  | "intro"
  | "goal"
  | "specifics"
  | "plan"
  | "peptides"
  | "permissions"
  | "identity"
  | "privacy"
  | "alerts"
  | "done";

const STEP_ORDER: StepKey[] = [
  "intro",
  "goal",
  "specifics",
  "plan",
  "peptides",
  "permissions",
  "identity",
  "privacy",
  "alerts",
  "done",
];

const INITIAL_DRAFT: OnboardingDraft = {
  aiProcessingConsent: false,
  alertRulesEnabled: true,
  birthYear: null,
  currentWeightKg: null,
  dataImprovementConsent: false,
  displayName: null,
  goalPace: "constante",
  goalWeightKg: null,
  medicalDataConsent: false,
  peptideDoseMg: null,
  peptideName: null,
  primaryGoal: "lose_weight",
};

const GOAL_OPTIONS: Array<{ label: string; value: PrimaryGoal }> = [
  { label: "Bajar de peso", value: "lose_weight" },
  { label: "Ganar músculo", value: "build_muscle" },
  { label: "Afinar mis péptidos", value: "dial_in_peptides" },
  { label: "Otro", value: "other" },
];

const PACE_OPTIONS: Array<{ label: string; value: GoalPace }> = [
  { label: "Tranquilo", value: "tranquilo" },
  { label: "Constante", value: "constante" },
  { label: "Agresivo", value: "agresivo" },
];

function parsePositiveNumber(value: string) {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function TypewriterText({ text }: { text: string }) {
  const [visible, setVisible] = useState("");

  useEffect(() => {
    setVisible("");
    let index = 0;
    const interval = setInterval(() => {
      index += 2;
      setVisible(text.slice(0, index));
      if (index >= text.length) clearInterval(interval);
    }, 16);
    return () => clearInterval(interval);
  }, [text]);

  return <Text style={styles.bukowskiText}>{visible}</Text>;
}

export function BukowskiOnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const scrollRef = useRef<ScrollView | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_DRAFT);
  const [freeText, setFreeText] = useState("");
  const [currentWeightText, setCurrentWeightText] = useState("");
  const [targetWeightText, setTargetWeightText] = useState("");
  const [birthYearText, setBirthYearText] = useState("");
  const [displayNameText, setDisplayNameText] = useState("");
  const [peptideText, setPeptideText] = useState("");
  const [doseText, setDoseText] = useState("");
  const [healthMessage, setHealthMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const step = STEP_ORDER[stepIndex];
  const plan = useMemo(() => buildOnboardingPlan(draft), [draft]);
  const assistantLine = useMemo(() => lineForStep(step, draft), [draft, step]);

  useEffect(() => {
    let alive = true;
    void startOnboardingThread()
      .then((id) => {
        if (alive) setThreadId(id);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "No pude abrir el hilo.");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ animated: true, y: 0 }));
  }, [stepIndex]);

  const saveTurn = async (content: string) => {
    if (!threadId || !content.trim()) return;
    await appendOnboardingMessage({ content, role: "user", threadId });
  };

  const goNext = async (summary?: string) => {
    setError(null);
    try {
      if (summary) await saveTurn(summary);
      setFreeText("");
      setStepIndex((value) => Math.min(STEP_ORDER.length - 1, value + 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pude guardar la respuesta.");
    }
  };

  const finishMutation = useMutation({
    mutationFn: async () => {
      await finishOnboarding(draft, threadId);
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "No pude cerrar onboarding.");
    },
    onSuccess: onComplete,
  });

  const submitFreeText = async () => {
    const text = freeText.trim();
    if (!text) return;
    await goNext(text);
  };

  const skip = async () => {
    if (step === "privacy") return;
    await goNext(`Salté: ${labelForStep(step)}`);
  };

  const canFinish = draft.medicalDataConsent && draft.aiProcessingConsent;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.wrap}
    >
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.kicker}>BUKOWSKI</Text>
          <Text style={styles.progress}>
            {stepIndex + 1}/{STEP_ORDER.length}
          </Text>
        </View>

        <View style={styles.bukowskiCard}>
          <Text style={styles.bukowskiLabel}>Bukowski escribe</Text>
          <TypewriterText text={assistantLine} />
        </View>

        {threadId === null && (
          <View style={styles.threadState}>
            <ActivityIndicator color={COLORS.brass} />
            <Text style={styles.threadStateText}>Abriendo el primer hilo...</Text>
          </View>
        )}

        {step === "intro" && (
          <StepShell
            primaryLabel="Empecemos"
            secondaryLabel="Lo hago después"
            onPrimary={() => goNext("Empecemos")}
            onSecondary={skip}
          >
            <Text style={styles.helper}>
              El onboarding es una conversación. Si tienes prisa, toca y salta. Si quieres
              profundidad, escribe.
            </Text>
          </StepShell>
        )}

        {step === "goal" && (
          <StepShell primaryLabel="Seguir" onPrimary={() => goNext(goalLabel(draft.primaryGoal))}>
            <Text style={styles.question}>¿Qué quieres cambiar?</Text>
            <ChipRow
              options={GOAL_OPTIONS}
              value={draft.primaryGoal}
              onChange={(primaryGoal) => setDraft((current) => ({ ...current, primaryGoal }))}
            />
          </StepShell>
        )}

        {step === "specifics" && (
          <StepShell
            primaryLabel="Calcular plan"
            secondaryLabel="Saltar"
            onPrimary={() => {
              const currentWeightKg = parsePositiveNumber(currentWeightText);
              const goalWeightKg = parsePositiveNumber(targetWeightText);
              setDraft((current) => ({
                ...current,
                currentWeightKg,
                goalWeightKg,
              }));
              void goNext(
                `Peso actual ${currentWeightKg ?? "sin dato"}, meta ${goalWeightKg ?? "sin dato"}, paso ${draft.goalPace}`,
              );
            }}
            onSecondary={skip}
          >
            <Text style={styles.question}>Dame dos números y el paso.</Text>
            <Field
              keyboardType="decimal-pad"
              label="Peso actual (kg)"
              onChangeText={setCurrentWeightText}
              placeholder="92.4"
              value={currentWeightText}
            />
            <Field
              keyboardType="decimal-pad"
              label="Peso meta (kg)"
              onChangeText={setTargetWeightText}
              placeholder="84.0"
              value={targetWeightText}
            />
            <ChipRow
              options={PACE_OPTIONS}
              value={draft.goalPace}
              onChange={(goalPace) => setDraft((current) => ({ ...current, goalPace }))}
            />
          </StepShell>
        )}

        {step === "plan" && (
          <StepShell
            primaryLabel="Guardar este plan"
            onPrimary={() =>
              goNext(
                `Plan: ${plan.dailyCalories} kcal, ${plan.proteinG}g proteína, ${plan.stepsTarget} pasos`,
              )
            }
          >
            <Text style={styles.planLine}>{planSentence(draft)}</Text>
            <View style={styles.planGrid}>
              <PlanPill label="Kcal" value={String(plan.dailyCalories)} />
              <PlanPill label="Proteína" value={`${plan.proteinG} g`} />
              <PlanPill label="Carbs" value={`${plan.carbsG} g`} />
              <PlanPill label="Grasa" value={`${plan.fatG} g`} />
            </View>
          </StepShell>
        )}

        {step === "peptides" && (
          <StepShell
            primaryLabel="Seguir"
            secondaryLabel="No uso péptidos"
            onPrimary={() => {
              setDraft((current) => ({
                ...current,
                peptideDoseMg: parsePositiveNumber(doseText),
                peptideName: peptideText.trim() || null,
              }));
              void goNext(peptideText.trim() ? `Péptido: ${peptideText.trim()}` : "Sin péptido");
            }}
            onSecondary={() => {
              setDraft((current) => ({ ...current, peptideDoseMg: null, peptideName: null }));
              void goNext("No uso péptidos");
            }}
          >
            <Text style={styles.question}>Si estás usando algo, lo pongo en el mapa.</Text>
            <Text style={styles.helper}>
              La literatura sirve para preguntar mejor. Tu dosis y decisiones van con tu médico.
            </Text>
            <Field label="Péptido" onChangeText={setPeptideText} placeholder="Semaglutida" value={peptideText} />
            <Field
              keyboardType="decimal-pad"
              label="Dosis (mg), opcional"
              onChangeText={setDoseText}
              placeholder="2.4"
              value={doseText}
            />
          </StepShell>
        )}

        {step === "permissions" && (
          <StepShell primaryLabel="Seguir" secondaryLabel="Después" onPrimary={() => goNext("Permisos revisados")} onSecondary={skip}>
            <Text style={styles.question}>Pasos y pulso, solo si quieres.</Text>
            <Text style={styles.helper}>PACO pide HealthKit para leer pasos y pulso en este mapa.</Text>
            <Pressable
              onPress={async () => {
                setHealthMessage("Abriendo HealthKit...");
                try {
                  await requestHealthKitSignals();
                  setHealthMessage("Solicitud enviada. Si aceptaste, PACO leerá esas señales en Home.");
                } catch (err) {
                  setHealthMessage(err instanceof Error ? err.message : "No pude abrir HealthKit.");
                }
              }}
              style={styles.outlineButton}
            >
              <Text style={styles.outlineText}>Activar HealthKit</Text>
            </Pressable>
            {healthMessage && <Text style={styles.helperStrong}>{healthMessage}</Text>}
          </StepShell>
        )}

        {step === "identity" && (
          <StepShell
            primaryLabel="Seguir"
            secondaryLabel="Saltar"
            onPrimary={() => {
              setDraft((current) => ({
                ...current,
                birthYear: parsePositiveNumber(birthYearText),
                displayName: displayNameText.trim() || null,
              }));
              void goNext(displayNameText.trim() ? `Me llamo ${displayNameText.trim()}` : "Identidad saltada");
            }}
            onSecondary={skip}
          >
            <Text style={styles.question}>¿Cómo te llamo?</Text>
            <Field label="Nombre" onChangeText={setDisplayNameText} placeholder="Sam" value={displayNameText} />
            <Field
              keyboardType="numeric"
              label="Año de nacimiento"
              onChangeText={setBirthYearText}
              placeholder="1988"
              value={birthYearText}
            />
          </StepShell>
        )}

        {step === "privacy" && (
          <StepShell
            primaryLabel="Acepto y sigo"
            disabled={!canFinish}
            onPrimary={() => goNext("Consentimientos revisados")}
          >
            <Text style={styles.question}>Tus datos médicos son tuyos.</Text>
            <ToggleRow
              body="Necesario para guardar tu mapa privado."
              label="Guardar datos médicos"
              value={draft.medicalDataConsent}
              onChange={(medicalDataConsent) =>
                setDraft((current) => ({ ...current, medicalDataConsent }))
              }
            />
            <ToggleRow
              body="Opcional. Datos anónimos para mejorar PACO."
              label="Mejorar PACO"
              value={draft.dataImprovementConsent}
              onChange={(dataImprovementConsent) =>
                setDraft((current) => ({ ...current, dataImprovementConsent }))
              }
            />
            <ToggleRow
              body="Necesario para que Bukowski lea tu registro con IA."
              label="Procesamiento con IA"
              value={draft.aiProcessingConsent}
              onChange={(aiProcessingConsent) =>
                setDraft((current) => ({ ...current, aiProcessingConsent }))
              }
            />
            {!canFinish && (
              <Text style={styles.errorText}>
                Para continuar, acepta guardar tu mapa y el procesamiento con IA.
              </Text>
            )}
          </StepShell>
        )}

        {step === "alerts" && (
          <StepShell primaryLabel="Último paso" secondaryLabel="No por ahora" onPrimary={() => goNext("Alertas activadas")} onSecondary={() => {
            setDraft((current) => ({ ...current, alertRulesEnabled: false }));
            void goNext("Alertas saltadas");
          }}>
            <Text style={styles.question}>¿Te aviso cuando algo se salga del mapa?</Text>
            <ToggleRow
              body="Dosis pendiente y proteína corta, suave. No sermón."
              label="Alertas de PACO"
              value={draft.alertRulesEnabled}
              onChange={(alertRulesEnabled) =>
                setDraft((current) => ({ ...current, alertRulesEnabled }))
              }
            />
          </StepShell>
        )}

        {step === "done" && (
          <StepShell
            disabled={!canFinish || finishMutation.isPending}
            loading={finishMutation.isPending}
            primaryLabel="Abrir mi Home"
            onPrimary={() => finishMutation.mutate()}
          >
            <Text style={styles.question}>Listo. Ya tengo tu mapa.</Text>
            <Text style={styles.helper}>Yo te aviso. Y si quieres cambiar algo, la meta vive contigo.</Text>
          </StepShell>
        )}

        <View style={styles.freeTextBox}>
          <TextInput
            multiline
            onChangeText={setFreeText}
            placeholder="O habla con Bukowski..."
            placeholderTextColor="rgba(245,239,231,0.42)"
            style={styles.freeText}
            value={freeText}
          />
          <Pressable disabled={!freeText.trim()} onPress={submitFreeText} style={styles.freeTextButton}>
            <Text style={styles.freeTextButtonText}>Enviar</Text>
          </Pressable>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function lineForStep(step: StepKey, draft: OnboardingDraft) {
  if (step === "intro") return INTRO_MESSAGE;
  if (step === "goal") return "Primero: una dirección. Sin dirección, cualquier dato se vuelve ruido.";
  if (step === "specifics") return "Dame peso actual, peso meta y ritmo. Si no lo tienes, saltamos. El mapa también empieza incompleto.";
  if (step === "plan") return planSentence(draft);
  if (step === "peptides") return "Péptidos: los observo como parte del mapa, no como orden médica. La literatura ayuda; tu médico decide contigo.";
  if (step === "permissions") return "Los pasos y el pulso son señales. Te pido HealthKit aquí porque aquí los voy a usar.";
  if (step === "identity") return "Un nombre ayuda. No es indispensable. El mapa no necesita teatro.";
  if (step === "privacy") return "Tus datos médicos son tuyos. Nunca los vendemos ni compartimos. Cada permiso vive separado.";
  if (step === "alerts") return "Puedo tocarte el hombro si falta una dosis o si la proteína se queda corta.";
  return "Listo. Ya tengo tu mapa. Yo te aviso.";
}

function labelForStep(step: StepKey) {
  return {
    alerts: "alertas",
    done: "terminar",
    goal: "meta",
    identity: "identidad",
    intro: "intro",
    peptides: "péptidos",
    permissions: "permisos",
    plan: "plan",
    privacy: "privacidad",
    specifics: "detalles",
  }[step];
}

function goalLabel(goal: PrimaryGoal) {
  return GOAL_OPTIONS.find((option) => option.value === goal)?.label ?? "Otro";
}

function StepShell({
  children,
  disabled,
  loading,
  onPrimary,
  onSecondary,
  primaryLabel,
  secondaryLabel,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  onPrimary: () => void;
  onSecondary?: () => void;
  primaryLabel: string;
  secondaryLabel?: string;
}) {
  return (
    <View style={styles.stepCard}>
      {children}
      <Pressable
        disabled={disabled || loading}
        onPress={onPrimary}
        style={({ pressed }) => [
          styles.primaryButton,
          pressed && styles.pressed,
          (disabled || loading) && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={COLORS.bg} />
        ) : (
          <Text style={styles.primaryText}>{primaryLabel}</Text>
        )}
      </Pressable>
      {onSecondary && secondaryLabel && (
        <Pressable onPress={onSecondary} style={styles.skipButton}>
          <Text style={styles.skipText}>{secondaryLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

function ChipRow<T extends string>({
  onChange,
  options,
  value,
}: {
  onChange: (value: T) => void;
  options: Array<{ label: string; value: T }>;
  value: T;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            style={[styles.chip, active && styles.chipActive]}
          >
            <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Field({
  keyboardType = "default",
  label,
  onChangeText,
  placeholder,
  value,
}: {
  keyboardType?: "default" | "decimal-pad" | "numeric";
  label: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="rgba(245,239,231,0.42)"
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function PlanPill({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.planPill}>
      <Text style={styles.planPillLabel}>{label}</Text>
      <Text style={styles.planPillValue}>{value}</Text>
    </View>
  );
}

function ToggleRow({
  body,
  label,
  onChange,
  value,
}: {
  body: string;
  label: string;
  onChange: (value: boolean) => void;
  value: boolean;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.toggleLabel}>{label}</Text>
        <Text style={styles.toggleBody}>{body}</Text>
      </View>
      <Switch
        ios_backgroundColor={COLORS.panelStrong}
        onValueChange={onChange}
        thumbColor={value ? COLORS.brass : COLORS.textMuted}
        trackColor={{ false: COLORS.panelStrong, true: COLORS.border }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.bg,
    flex: 1,
  },
  content: {
    padding: 22,
    paddingBottom: 44,
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
    marginTop: 18,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 4,
  },
  progress: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
  },
  bukowskiCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 28,
    borderWidth: 1,
    padding: 18,
  },
  bukowskiLabel: {
    color: COLORS.brass,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2,
    marginBottom: 10,
    textTransform: "uppercase",
  },
  bukowskiText: {
    color: COLORS.text,
    fontSize: 18,
    fontWeight: "700",
    lineHeight: 27,
  },
  threadState: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  threadStateText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  stepCard: {
    marginTop: 18,
  },
  question: {
    color: COLORS.text,
    fontSize: 26,
    fontWeight: "900",
    letterSpacing: -0.5,
    lineHeight: 31,
    marginBottom: 14,
  },
  helper: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 10,
  },
  helperStrong: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
    lineHeight: 20,
    marginTop: 10,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  chip: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  chipText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },
  chipTextActive: {
    color: COLORS.bg,
  },
  field: {
    gap: 8,
    marginBottom: 12,
  },
  fieldLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    borderWidth: 1,
    color: COLORS.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    marginTop: 20,
    minHeight: 54,
  },
  primaryText: {
    color: COLORS.bg,
    fontSize: 16,
    fontWeight: "900",
  },
  skipButton: {
    alignItems: "center",
    paddingVertical: 14,
  },
  skipText: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: "800",
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.48,
  },
  planLine: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "800",
    lineHeight: 28,
  },
  planGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  planPill: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    width: "47%",
  },
  planPillLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  planPillValue: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: "900",
    marginTop: 8,
  },
  outlineButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 52,
  },
  outlineText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "900",
  },
  toggleRow: {
    alignItems: "center",
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between",
    marginBottom: 10,
    padding: 14,
  },
  toggleCopy: {
    flex: 1,
  },
  toggleLabel: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "900",
  },
  toggleBody: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 5,
  },
  freeTextBox: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 22,
    borderWidth: 1,
    marginTop: 20,
    padding: 12,
  },
  freeText: {
    color: COLORS.text,
    fontSize: 15,
    minHeight: 62,
    textAlignVertical: "top",
  },
  freeTextButton: {
    alignItems: "center",
    alignSelf: "flex-end",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  freeTextButtonText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "900",
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
  },
});
