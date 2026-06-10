import type { NotificationPayload } from "./notification-provider";

export type FantasmaObserverRule =
  | "dose_hydration_low"
  | "protein_gap_after_food"
  | "food_streak"
  | "weight_missing"
  | "weight_observed"
  | "default";

export type FantasmaNotificationInput = {
  proteinG: number;
  proteinTargetG: number | null;
  waterMl: number;
  doseCountToday: number;
  foodDays7: number;
  latestWeightKg: number | null;
};

export type FantasmaNotificationPayload = NotificationPayload & {
  rule: FantasmaObserverRule;
};

export function fantasmaObserverRuleFor(
  input: FantasmaNotificationInput,
): FantasmaObserverRule {
  const proteinShort =
    input.proteinTargetG === null
      ? 0
      : Math.max(0, Math.round(input.proteinTargetG - input.proteinG));

  if (input.doseCountToday > 0 && input.waterMl < 1500) {
    return "dose_hydration_low";
  }
  if (proteinShort > 0 && input.proteinG > 0) {
    return "protein_gap_after_food";
  }
  if (input.foodDays7 >= 3) {
    return "food_streak";
  }
  if (input.latestWeightKg === null) {
    return "weight_missing";
  }
  if (input.latestWeightKg !== null) {
    return "weight_observed";
  }
  return "default";
}

export function fantasmaNotificationPayloadFor(
  input: FantasmaNotificationInput,
): FantasmaNotificationPayload {
  const rule = fantasmaObserverRuleFor(input);
  const proteinShort =
    input.proteinTargetG === null
      ? 0
      : Math.max(0, Math.round(input.proteinTargetG - input.proteinG));

  if (rule === "dose_hydration_low") {
    return {
      rule,
      title: "El Fantasma observa",
      body: "Hoy hay dosis en el mapa y poca agua registrada. Revísalo con calma.",
      data: { rule },
    };
  }

  if (rule === "protein_gap_after_food") {
    return {
      rule,
      title: "El Fantasma observa",
      body: `La proteína va corta por unos ${proteinShort} g contra tu meta. Mira opciones, verifica cambios con tu médico.`,
      data: { rule, proteinShort },
    };
  }

  if (rule === "food_streak") {
    return {
      rule,
      title: "El Fantasma observa",
      body: `Hay comida registrada en ${input.foodDays7} de los últimos 7 días. Ya hay patrón.`,
      data: { rule, foodDays7: input.foodDays7 },
    };
  }

  if (rule === "weight_missing") {
    return {
      rule,
      title: "El Fantasma observa",
      body: "Aún no hay peso reciente. Cuando lo registres, el mapa mejora.",
      data: { rule },
    };
  }

  if (rule === "weight_observed") {
    return {
      rule,
      title: "El Fantasma observa",
      body: `Último peso registrado: ${input.latestWeightKg?.toFixed(1)} kg. Señal, no diagnóstico.`,
      data: { rule, latestWeightKg: input.latestWeightKg },
    };
  }

  return {
    rule,
    title: "El Fantasma observa",
    body: "Registra una señal y te digo qué cambió.",
    data: { rule },
  };
}
