import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, useColorScheme, View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { PACO_TODAY_THEMES } from "../constants/theme";
import { nowDateTimeInput, parseDateInput, parseDateTimeInput, todayDateInput } from "../lib/datetime";
import {
  type DoseFrequency,
  type DoseRoute,
  type DoseUnit,
  type InjectionSite,
  type MealType,
  type SymptomCategory,
  logDose,
  logFood,
  logSleep,
  logSymptom,
  logWater,
  logWeight,
} from "../lib/logging";
import { optionalText, parseOptionalNumber, parseRequiredNumber } from "../lib/numbers";
import { Tile } from "./glass-primitives";
import { Field, Message, OptionChips, SubmitButton } from "./native-form";

type LogTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type LogStyles = ReturnType<typeof createLogStyles>;

type LogScreenProps = {
  onSaved: () => void;
};

const doseUnitOptions = [
  { label: "mg", value: "mg" },
  { label: "mcg", value: "mcg" },
] satisfies Array<{ label: string; value: DoseUnit }>;

const frequencyOptions = [
  { label: "Daily", value: "daily" },
  { label: "2x/day", value: "twice-daily" },
  { label: "Every other day", value: "every-other-day" },
  { label: "2x/week", value: "twice-weekly" },
  { label: "Weekly", value: "weekly" },
  { label: "Cyclic", value: "cyclic" },
  { label: "Custom", value: "custom" },
] satisfies Array<{ label: string; value: DoseFrequency }>;

const routeOptions = [
  { label: "SubQ", value: "subcutaneous" },
  { label: "IM", value: "intramuscular" },
  { label: "Topical", value: "topical" },
  { label: "Nasal", value: "nasal" },
  { label: "Oral", value: "oral" },
  { label: "Other", value: "other" },
] satisfies Array<{ label: string; value: DoseRoute }>;

const injectionSiteOptions = [
  { label: "Abdomen L", value: "abdomen_left" },
  { label: "Abdomen R", value: "abdomen_right" },
  { label: "Thigh L", value: "thigh_left" },
  { label: "Thigh R", value: "thigh_right" },
  { label: "Arm L", value: "arm_left" },
  { label: "Arm R", value: "arm_right" },
] satisfies Array<{ label: string; value: InjectionSite }>;

const mealTypeOptions = [
  { label: "Meal", value: "meal" },
  { label: "Breakfast", value: "breakfast" },
  { label: "Lunch", value: "lunch" },
  { label: "Dinner", value: "dinner" },
  { label: "Snack", value: "snack" },
] satisfies Array<{ label: string; value: MealType }>;

const symptomOptions = [
  { label: "Nausea", value: "nausea" },
  { label: "Fatigue", value: "fatigue" },
  { label: "Constipation", value: "constipation" },
  { label: "Headache", value: "headache" },
  { label: "Injection site", value: "injection_site" },
  { label: "Other", value: "other" },
] satisfies Array<{ label: string; value: SymptomCategory }>;

const qualityOptions = [1, 2, 3, 4, 5].map((value) => ({
  label: String(value),
  value: String(value),
}));

function useLogMutation(action: () => Promise<void>, onSaved: () => void) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const [tone, setTone] = useState<"error" | "success">("success");
  const mutation = useMutation({
    mutationFn: action,
    onSuccess: async () => {
      setTone("success");
      setMessage("Saved.");
      await queryClient.invalidateQueries({ queryKey: ["native-home"] });
      await queryClient.invalidateQueries({ queryKey: ["native-user-context"] });
      onSaved();
    },
    onError: (error) => {
      setTone("error");
      setMessage(error instanceof Error ? error.message : "Could not save.");
    },
  });

  return { mutation, message, tone, setMessage, setTone };
}

export function DoseLogScreen({ onSaved }: LogScreenProps) {
  const [peptideName, setPeptideName] = useState("Tirzepatida");
  const [doseAmount, setDoseAmount] = useState("");
  const [doseUnit, setDoseUnit] = useState<DoseUnit>("mg");
  const [frequency, setFrequency] = useState<DoseFrequency>("weekly");
  const [frequencyDetail, setFrequencyDetail] = useState("");
  const [route, setRoute] = useState<DoseRoute>("subcutaneous");
  const [injectionSite, setInjectionSite] = useState<InjectionSite>("abdomen_left");
  const [takenAt, setTakenAt] = useState(nowDateTimeInput());
  const [notes, setNotes] = useState("");

  const { mutation, message, tone, setMessage, setTone } = useLogMutation(async () => {
    const amount = parseRequiredNumber(doseAmount);
    const taken = parseDateTimeInput(takenAt);
    if (!peptideName.trim() || !amount || amount <= 0 || !taken) {
      throw new Error("Peptide, dose, and date are required.");
    }
    await logDose({
      peptideName,
      doseAmount: amount,
      doseUnit,
      frequency,
      frequencyDetail: optionalText(frequencyDetail),
      route,
      injectionSite,
      takenAt: taken,
      notes: optionalText(notes),
    });
  }, onSaved);

  const isInjection = route === "subcutaneous" || route === "intramuscular";

  return (
    <LogScreen title="Dose" subtitle="Writes to the same doses table as web.">
      <Field label="Peptide name" value={peptideName} onChangeText={setPeptideName} />
      <Field label="Dose amount" value={doseAmount} onChangeText={setDoseAmount} keyboardType="decimal-pad" placeholder="5" />
      <OptionChips label="Unit" options={doseUnitOptions} value={doseUnit} onChange={setDoseUnit} />
      <OptionChips label="Frequency" options={frequencyOptions} value={frequency} onChange={setFrequency} />
      {(frequency === "cyclic" || frequency === "custom") && (
        <Field label="Frequency detail" value={frequencyDetail} onChangeText={setFrequencyDetail} placeholder="5 days on, 2 off" />
      )}
      <OptionChips label="Route" options={routeOptions} value={route} onChange={setRoute} />
      {isInjection && (
        <OptionChips label="Injection site" options={injectionSiteOptions} value={injectionSite} onChange={setInjectionSite} />
      )}
      <Field label="Taken at" value={takenAt} onChangeText={setTakenAt} placeholder="YYYY-MM-DD HH:mm" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Message message={message} tone={tone} />
      <SubmitButton
        label="Save dose"
        loading={mutation.isPending}
        onPress={() => {
          setMessage(null);
          setTone("success");
          mutation.mutate();
        }}
      />
    </LogScreen>
  );
}

export function WeightLogScreen({ onSaved }: LogScreenProps) {
  const [weightKg, setWeightKg] = useState("");
  const [waistCm, setWaistCm] = useState("");
  const [bodyFatPct, setBodyFatPct] = useState("");
  const [measuredAt, setMeasuredAt] = useState(nowDateTimeInput());
  const { mutation, message, tone } = useLogMutation(async () => {
    const weight = parseRequiredNumber(weightKg);
    const measured = parseDateTimeInput(measuredAt);
    if (!weight || weight <= 0 || !measured) throw new Error("Weight and date are required.");
    await logWeight({
      weightKg: weight,
      waistCm: parseOptionalNumber(waistCm),
      bodyFatPct: parseOptionalNumber(bodyFatPct),
      measuredAt: measured,
    });
  }, onSaved);

  return (
    <LogScreen title="Weight" subtitle="Manual weight entry. HealthKit weight display comes next.">
      <Field label="Weight kg" value={weightKg} onChangeText={setWeightKg} keyboardType="decimal-pad" placeholder="194.7" />
      <Field label="Waist cm" value={waistCm} onChangeText={setWaistCm} keyboardType="decimal-pad" />
      <Field label="Body fat %" value={bodyFatPct} onChangeText={setBodyFatPct} keyboardType="decimal-pad" />
      <Field label="Measured at" value={measuredAt} onChangeText={setMeasuredAt} placeholder="YYYY-MM-DD HH:mm" />
      <Message message={message} tone={tone} />
      <SubmitButton label="Save weight" loading={mutation.isPending} onPress={() => mutation.mutate()} />
    </LogScreen>
  );
}

export function FoodLogScreen({ onSaved }: LogScreenProps) {
  const [description, setDescription] = useState("");
  const [calories, setCalories] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [mealType, setMealType] = useState<MealType>("meal");
  const [eatenAt, setEatenAt] = useState(nowDateTimeInput());
  const { mutation, message, tone } = useLogMutation(async () => {
    const eaten = parseDateTimeInput(eatenAt);
    if (!eaten) throw new Error("Date is required.");
    const hasAnyNutrition =
      description.trim() ||
      calories.trim() ||
      protein.trim() ||
      carbs.trim() ||
      fat.trim();
    if (!hasAnyNutrition) throw new Error("Add food text or nutrition numbers.");
    await logFood({
      eatenAt: eaten,
      mealType,
      description: optionalText(description),
      calories: parseOptionalNumber(calories),
      proteinG: parseOptionalNumber(protein),
      carbsG: parseOptionalNumber(carbs),
      fatG: parseOptionalNumber(fat),
    });
  }, onSaved);

  return (
    <LogScreen title="Food" subtitle="Manual food log only. Scanner is Step 3.">
      <OptionChips label="Meal type" options={mealTypeOptions} value={mealType} onChange={setMealType} />
      <Field label="Description" value={description} onChangeText={setDescription} multiline placeholder="Chicken, rice, avocado..." />
      <Field label="Calories" value={calories} onChangeText={setCalories} keyboardType="numeric" />
      <Field label="Protein g" value={protein} onChangeText={setProtein} keyboardType="decimal-pad" />
      <Field label="Carbs g" value={carbs} onChangeText={setCarbs} keyboardType="decimal-pad" />
      <Field label="Fat g" value={fat} onChangeText={setFat} keyboardType="decimal-pad" />
      <Field label="Eaten at" value={eatenAt} onChangeText={setEatenAt} placeholder="YYYY-MM-DD HH:mm" />
      <Message message={message} tone={tone} />
      <SubmitButton label="Save food" loading={mutation.isPending} onPress={() => mutation.mutate()} />
    </LogScreen>
  );
}

export function WaterLogScreen({ onSaved }: LogScreenProps) {
  const [amountMl, setAmountMl] = useState("");
  const [drankAt, setDrankAt] = useState(nowDateTimeInput());
  const [note, setNote] = useState("");
  const { mutation, message, tone } = useLogMutation(async () => {
    const amount = parseRequiredNumber(amountMl);
    const drank = parseDateTimeInput(drankAt);
    if (!amount || amount <= 0 || !drank) throw new Error("Amount and date are required.");
    await logWater({ amountMl: amount, drankAt: drank, note: optionalText(note) });
  }, onSaved);

  return (
    <LogScreen title="Water" subtitle="Manual water entry in mL.">
      <Field label="Amount mL" value={amountMl} onChangeText={setAmountMl} keyboardType="decimal-pad" placeholder="500" />
      <Field label="Drank at" value={drankAt} onChangeText={setDrankAt} placeholder="YYYY-MM-DD HH:mm" />
      <Field label="Note" value={note} onChangeText={setNote} multiline />
      <Message message={message} tone={tone} />
      <SubmitButton label="Save water" loading={mutation.isPending} onPress={() => mutation.mutate()} />
    </LogScreen>
  );
}

export function SleepLogScreen({ onSaved }: LogScreenProps) {
  const [sleptAt, setSleptAt] = useState(todayDateInput());
  const [hours, setHours] = useState("");
  const [quality, setQuality] = useState("3");
  const [notes, setNotes] = useState("");
  const { mutation, message, tone } = useLogMutation(async () => {
    const slept = parseDateInput(sleptAt);
    const hoursValue = parseRequiredNumber(hours);
    const qualityValue = Number(quality);
    if (!slept || hoursValue === null || hoursValue < 0 || hoursValue > 24) {
      throw new Error("Sleep date and hours are required.");
    }
    await logSleep({
      sleptAt: slept,
      hours: hoursValue,
      quality: qualityValue,
      notes: optionalText(notes),
    });
  }, onSaved);

  return (
    <LogScreen title="Sleep" subtitle="Date-based sleep entry, matching web.">
      <Field label="Sleep date" value={sleptAt} onChangeText={setSleptAt} placeholder="YYYY-MM-DD" />
      <Field label="Hours" value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder="7.5" />
      <OptionChips label="Quality" options={qualityOptions} value={quality} onChange={setQuality} />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Message message={message} tone={tone} />
      <SubmitButton label="Save sleep" loading={mutation.isPending} onPress={() => mutation.mutate()} />
    </LogScreen>
  );
}

export function SymptomLogScreen({ onSaved }: LogScreenProps) {
  const [category, setCategory] = useState<SymptomCategory>("nausea");
  const [severity, setSeverity] = useState("2");
  const [occurredAt, setOccurredAt] = useState(nowDateTimeInput());
  const [notes, setNotes] = useState("");
  const { mutation, message, tone } = useLogMutation(async () => {
    const occurred = parseDateTimeInput(occurredAt);
    const severityValue = Number(severity);
    if (!occurred || severityValue < 1 || severityValue > 5) {
      throw new Error("Symptom time and severity are required.");
    }
    await logSymptom({
      occurredAt: occurred,
      category,
      severity: severityValue,
      notes: optionalText(notes),
    });
  }, onSaved);

  return (
    <LogScreen title="Symptom" subtitle="Writes to side_effects, same as web.">
      <OptionChips label="Category" options={symptomOptions} value={category} onChange={setCategory} />
      <OptionChips label="Severity" options={qualityOptions} value={severity} onChange={setSeverity} />
      <Field label="Occurred at" value={occurredAt} onChangeText={setOccurredAt} placeholder="YYYY-MM-DD HH:mm" />
      <Field label="Notes" value={notes} onChangeText={setNotes} multiline />
      <Message message={message} tone={tone} />
      <SubmitButton label="Save symptom" loading={mutation.isPending} onPress={() => mutation.mutate()} />
    </LogScreen>
  );
}

function LogScreen({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const themeStyles = React.useMemo(() => createLogStyles(theme), [theme]);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={[styles.kicker, themeStyles.kicker]}>LOG</Text>
      <Text style={[styles.title, themeStyles.title]}>{title}</Text>
      <Text style={[styles.subtitle, themeStyles.subtitle]}>{subtitle}</Text>
      <Tile style={[styles.card, themeStyles.card]} theme={theme}>
        {children}
      </Tile>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 120,
  },
  kicker: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 34,
    fontWeight: "800",
    letterSpacing: -1,
  },
  subtitle: {
    fontFamily: "Iowan Old Style",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 8,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    marginTop: 18,
    padding: 16,
  },
});

function createLogStyles(theme: LogTheme) {
  return StyleSheet.create({
    kicker: {
      color: theme.voice,
    },
    title: {
      color: theme.textPrimary,
    },
    subtitle: {
      color: theme.voice,
    },
    card: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
  });
}
