import type { UserContextData } from "../contexts/user-context";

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
