import type { UserContextData } from "../contexts/user-context";
import type { MealType } from "./logging";
import { getSupabase } from "./supabase";

export type FantasmaProposedAction =
  | { type: "water"; amountMl: number; note: string | null }
  | {
      type: "food";
      description: string;
      mealType: MealType;
      calories: number | null;
      proteinG: number | null;
      carbsG: number | null;
      fatG: number | null;
    }
  | { type: "weight"; weightKg: number };

export type FantasmaMessage = {
  role: "user" | "assistant";
  content: string;
  proposedAction?: FantasmaProposedAction | null;
  actionState?: "pending" | "logging" | "logged" | "dismissed" | "error";
  actionError?: string | null;
};

export type FantasmaProviderInput = {
  messages: FantasmaMessage[];
  observation: string;
  context: UserContextData;
};

export type FantasmaProviderReply = {
  message: FantasmaMessage;
  trialMessagesRemaining: number | null;
};

export type FantasmaProvider = {
  send: (input: FantasmaProviderInput) => Promise<FantasmaProviderReply>;
};

const DEFAULT_WEB_BASE_URL = "https://www.pacopeptide.com";

export type FantasmaErrorCode =
  | "quota_exhausted"
  | "trial_expired"
  | "unauthorized"
  | "generic";

export class FantasmaProviderError extends Error {
  code: FantasmaErrorCode;
  status?: number;

  constructor(code: FantasmaErrorCode, message: string, status?: number) {
    super(message);
    this.name = "FantasmaProviderError";
    this.code = code;
    this.status = status;
  }
}

function parseTrialRemaining(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return Math.max(0, Math.floor(number));
}

function parseNumber(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function parseMealType(value: unknown): MealType {
  if (
    value === "breakfast" ||
    value === "lunch" ||
    value === "dinner" ||
    value === "snack" ||
    value === "meal"
  ) {
    return value;
  }
  return "meal";
}

function parseOptionalMacro(value: unknown) {
  const number = parseNumber(value);
  return number === null || number < 0 ? null : number;
}

function parseProposedAction(value: unknown): FantasmaProposedAction | null {
  if (!value || typeof value !== "object") return null;
  const action = value as Record<string, unknown>;

  if (action.type === "water") {
    const amountMl = parseNumber(action.amount_ml);
    if (amountMl === null || amountMl <= 0) return null;
    return {
      type: "water",
      amountMl,
      note: typeof action.note === "string" && action.note.trim() ? action.note : null,
    };
  }

  if (action.type === "food") {
    const description = typeof action.description === "string" ? action.description.trim() : "";
    if (!description) return null;
    return {
      type: "food",
      description,
      mealType: parseMealType(action.meal_type),
      calories: parseOptionalMacro(action.calories),
      proteinG: parseOptionalMacro(action.protein_g),
      carbsG: parseOptionalMacro(action.carbs_g),
      fatG: parseOptionalMacro(action.fat_g),
    };
  }

  if (action.type === "weight") {
    const weightKg = parseNumber(action.weight_kg);
    if (weightKg === null || weightKg <= 0) return null;
    return {
      type: "weight",
      weightKg,
    };
  }

  return null;
}

function currentLocale(): "es" | "en" {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

export const stubFantasmaProvider: FantasmaProvider = {
  async send({ observation, context }) {
    const proteinTarget = context.targets.proteinG;
    const proteinLine =
      proteinTarget && context.proteinG > 0
        ? `Hoy llevas ${Math.round(context.proteinG)} g de proteína contra una meta de ${Math.round(proteinTarget)} g.`
        : "Todavía no veo suficiente comida registrada hoy para hablar de proteína con confianza.";

    return {
      message: {
        role: "assistant",
        content: `${observation}\n\n${proteinLine} Esta es una respuesta stub: en v1.2 aquí entrará el proveedor real. Mantengo el registro de bibliotecario: la literatura orienta, tú verificas cambios con tu médico.`,
      },
      trialMessagesRemaining: null,
    };
  },
};

function fantasmaErrorMessage(code: unknown, locale: "es" | "en") {
  if (code === "trial_expired") {
    return locale === "en"
      ? "Your El Fantasma trial messages ended. Go Pro to keep the conversation open."
      : "Tus mensajes de prueba de El Fantasma terminaron. Hazte Pro para seguir conversando.";
  }
  if (code === "quota_exhausted") {
    return locale === "en"
      ? "El Fantasma reached today's limit."
      : "El Fantasma llegó al límite por hoy.";
  }
  if (code === "unauthorized") {
    return locale === "en"
      ? "Sign in to talk with El Fantasma."
      : "Inicia sesión para hablar con El Fantasma.";
  }
  return locale === "en"
    ? "El Fantasma did not answer. Try again."
    : "El Fantasma no respondió. Inténtalo de nuevo.";
}

function fantasmaErrorCode(code: unknown): FantasmaErrorCode {
  if (code === "quota_exhausted") return "quota_exhausted";
  if (code === "trial_expired") return "trial_expired";
  if (code === "unauthorized") return "unauthorized";
  return "generic";
}

export const viaFantasmaProvider: FantasmaProvider = {
  async send({ messages, context }) {
    const locale = currentLocale();
    const {
      data: { session },
    } = await getSupabase().auth.getSession();
    if (!session?.access_token) {
      throw new FantasmaProviderError(
        "unauthorized",
        fantasmaErrorMessage("unauthorized", locale),
      );
    }

    const baseUrl =
      process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, "") ??
      DEFAULT_WEB_BASE_URL;
    const fantasmaUrl = `${baseUrl}/api/fantasma`;

    console.log("[fantasma] POST", fantasmaUrl, "session", Boolean(session.access_token));
    const response = await fetch(fantasmaUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages,
        context,
        locale,
      }),
    });
    console.log("[fantasma] status", response.status);

    const payload = (await response.json().catch(() => ({}))) as {
      message?: FantasmaMessage;
      error?: string;
      trial_messages_remaining?: number | null;
      proposed_action?: unknown;
    };
    const trialMessagesRemaining =
      parseTrialRemaining(payload.trial_messages_remaining) ??
      parseTrialRemaining(response.headers.get("X-Fantasma-Trial-Remaining"));

    if (!response.ok) {
      const code = fantasmaErrorCode(payload.error);
      throw new FantasmaProviderError(
        code,
        fantasmaErrorMessage(code, locale),
        response.status,
      );
    }
    if (!payload.message?.content) {
      throw new FantasmaProviderError("generic", fantasmaErrorMessage("generic", locale));
    }

    return {
      message: {
        ...payload.message,
        proposedAction: parseProposedAction(payload.proposed_action),
      },
      trialMessagesRemaining,
    };
  },
};

// Spend gate test: Sam approved exactly one real reply against the via
// backend; the Anthropic key remains server-side.
export const activeFantasmaProvider = viaFantasmaProvider;
