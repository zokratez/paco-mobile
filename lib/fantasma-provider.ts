import type { UserContextData } from "../contexts/user-context";
import { getSupabase } from "./supabase";

export type FantasmaMessage = {
  role: "user" | "assistant";
  content: string;
};

export type FantasmaProviderInput = {
  messages: FantasmaMessage[];
  observation: string;
  context: UserContextData;
};

export type FantasmaProvider = {
  send: (input: FantasmaProviderInput) => Promise<FantasmaMessage>;
};

const DEFAULT_WEB_BASE_URL = "https://www.pacopeptide.com";

export const stubFantasmaProvider: FantasmaProvider = {
  async send({ observation, context }) {
    const proteinTarget = context.targets.proteinG;
    const proteinLine =
      proteinTarget && context.proteinG > 0
        ? `Hoy llevas ${Math.round(context.proteinG)} g de proteína contra una meta de ${Math.round(proteinTarget)} g.`
        : "Todavía no veo suficiente comida registrada hoy para hablar de proteína con confianza.";

    return {
      role: "assistant",
      content: `${observation}\n\n${proteinLine} Esta es una respuesta stub: en v1.2 aquí entrará el proveedor real. Mantengo el registro de bibliotecario: la literatura orienta, tú verificas cambios con tu médico.`,
    };
  },
};

function fantasmaErrorMessage(code: unknown) {
  if (code === "quota_exhausted") {
    return "El Fantasma llegó al límite por hoy.";
  }
  if (code === "unauthorized") {
    return "Inicia sesión para hablar con El Fantasma.";
  }
  return "El Fantasma no respondió. Inténtalo de nuevo.";
}

export const viaFantasmaProvider: FantasmaProvider = {
  async send({ messages, context }) {
    const {
      data: { session },
    } = await getSupabase().auth.getSession();
    if (!session?.access_token) {
      throw new Error("Inicia sesión para hablar con El Fantasma.");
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
        locale: "es",
      }),
    });
    console.log("[fantasma] status", response.status);

    const payload = (await response.json().catch(() => ({}))) as {
      message?: FantasmaMessage;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(fantasmaErrorMessage(payload.error));
    }
    if (!payload.message?.content) {
      throw new Error("El Fantasma no respondió. Inténtalo de nuevo.");
    }

    return payload.message;
  },
};

// Spend gate test: Sam approved exactly one real reply against the via
// backend; the Anthropic key remains server-side.
export const activeFantasmaProvider = viaFantasmaProvider;
