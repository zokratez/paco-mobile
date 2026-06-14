import AsyncStorage from "@react-native-async-storage/async-storage";

export type PacoLocale = "es" | "en";

export const PACO_AI_CONSENT_KEY = "paco.ai_consent.accepted.v1";

export const PACO_LEGAL_URLS = {
  privacy: "https://pacohealth.co/privacy",
  terms: "https://pacohealth.co/terms",
} as const;

export function currentPacoLocale(): PacoLocale {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

export async function hasAcceptedPacoAiConsent() {
  return (await AsyncStorage.getItem(PACO_AI_CONSENT_KEY)) === "true";
}

export async function acceptPacoAiConsent() {
  await AsyncStorage.setItem(PACO_AI_CONSENT_KEY, "true");
}

export function pacoAiConsentCopy(locale: PacoLocale) {
  if (locale === "en") {
    return {
      accept: "I understand and agree",
      body: [
        "PACO is an AI companion that reads your log and walks with you on your journey. He speaks with honesty and warmth.",
        "PACO is not a doctor. He does not diagnose, prescribe, or replace professional medical care. For any decisions about your GLP-1 medication, dosing, or your health, always consult your doctor.",
        "In an emergency, call your local emergency services.",
      ],
      close: "Close",
      legalJoin: " and ",
      legalPrefix: "By continuing, you agree to our ",
      privacy: "Privacy Policy",
      terms: "Terms",
      title: "Meet PACO",
    };
  }

  return {
    accept: "Entiendo y acepto",
    body: [
      "PACO es un compañero con IA que lee tu registro y te acompaña en tu camino. Te habla con honestidad y cercanía.",
      "PACO no es un médico. No diagnostica, no receta, y no reemplaza la atención médica profesional. Para decisiones sobre tu medicación GLP-1, dosis o tu salud, consulta siempre con tu médico.",
      "En caso de emergencia, llama a los servicios de emergencia de tu país.",
    ],
    close: "Cerrar",
    legalJoin: " y ",
    legalPrefix: "Al continuar, aceptas nuestra ",
    privacy: "Política de Privacidad",
    terms: "Términos",
    title: "Conoce a PACO",
  };
}

export function pacoAiDisclaimerLine(locale: PacoLocale) {
  if (locale === "en") {
    return "PACO is AI, not a doctor. Consult your healthcare provider.";
  }

  return "PACO es IA, no un médico. Consulta a tu profesional de salud.";
}
