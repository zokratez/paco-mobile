import type {
  DetectedFood,
  FoodScanImage,
  FoodScannerProviderName,
  FoodVisionProvider,
  FoodVisionResult,
} from "./types";
import { getSupabase } from "../supabase";

const FOOD_SCAN_JSON_SCHEMA = {
  name: "food_scan",
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["calories", "protein", "carbs", "fat", "confidence", "detectedFoods"],
    properties: {
      calories: { type: "number" },
      protein: { type: "number" },
      carbs: { type: "number" },
      fat: { type: "number" },
      confidence: { type: "number", minimum: 0, maximum: 1 },
      detectedFoods: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: [
            "name",
            "calories",
            "protein",
            "carbs",
            "fat",
            "confidence",
            "quantity",
            "unit",
            "servingDescription",
            "fdcId",
          ],
          properties: {
            name: { type: "string" },
            calories: { type: "number" },
            protein: { type: "number" },
            carbs: { type: "number" },
            fat: { type: "number" },
            confidence: { type: "number", minimum: 0, maximum: 1 },
            quantity: { type: ["number", "null"] },
            unit: { type: ["string", "null"] },
            servingDescription: { type: ["string", "null"] },
            fdcId: { type: ["number", "null"] },
          },
        },
      },
    },
  },
  strict: true,
} as const;

type OpenAiFoodVisionOptions = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
};

type PacoFoodVisionOptions = {
  baseUrl?: string;
  locale?: "es" | "en";
};

type FoodScanErrorBody = {
  error?: string;
  upstream?: {
    code?: string;
    message?: string;
  };
};

function roundMacro(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.round(number * 10) / 10) : 0;
}

function normalizeDetectedFood(food: Partial<DetectedFood>): DetectedFood {
  return {
    name: String(food.name ?? "food"),
    calories: roundMacro(food.calories),
    protein: roundMacro(food.protein),
    carbs: roundMacro(food.carbs),
    fat: roundMacro(food.fat),
    confidence: Math.min(1, Math.max(0, Number(food.confidence ?? 0))),
    quantity: food.quantity,
    unit: food.unit,
    servingDescription: food.servingDescription,
    fdcId: food.fdcId,
  };
}

function imageContent(image: FoodScanImage) {
  const imageUrl = image.base64
    ? `data:${image.mimeType ?? "image/jpeg"};base64,${image.base64}`
    : image.uri;

  return {
    type: "input_image",
    image_url: imageUrl,
  };
}

export class OpenAiFoodVisionProvider implements FoodVisionProvider {
  readonly name: FoodScannerProviderName = "openai";
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(private readonly options: OpenAiFoodVisionOptions) {
    if (!options.apiKey) {
      throw new Error("OpenAI API key is required for food vision.");
    }
    this.model = options.model ?? "gpt-4.1-mini";
    this.baseUrl = options.baseUrl ?? "https://api.openai.com/v1/responses";
  }

  async analyzePhoto(image: FoodScanImage): Promise<FoodVisionResult> {
    const response = await fetch(this.baseUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.options.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: this.model,
        input: [
          {
            role: "system",
            content:
              "You estimate food macros from images for a nutrition journal. Return careful estimates, not medical advice.",
          },
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text:
                  "Identify visible foods and estimate calories, protein, carbs, and fat. Use Spanish-friendly food names when obvious. If uncertain, lower confidence instead of inventing precision.",
              },
              imageContent(image),
            ],
          },
        ],
        text: {
          format: {
            type: "json_schema",
            ...FOOD_SCAN_JSON_SCHEMA,
          },
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Food vision failed (${response.status}).`);
    }

    const payload = (await response.json()) as {
      output_text?: string;
      output?: Array<{ content?: Array<{ text?: string }> }>;
    };
    const text =
      payload.output_text ??
      payload.output?.flatMap((item) => item.content ?? []).find((content) => content.text)?.text;

    if (!text) {
      throw new Error("Food vision returned no structured estimate.");
    }

    const parsed = JSON.parse(text) as Partial<FoodVisionResult>;
    const detectedFoods = Array.isArray(parsed.detectedFoods)
      ? parsed.detectedFoods.map(normalizeDetectedFood)
      : [];

    return {
      calories: roundMacro(parsed.calories),
      protein: roundMacro(parsed.protein),
      carbs: roundMacro(parsed.carbs),
      fat: roundMacro(parsed.fat),
      confidence: Math.min(1, Math.max(0, Number(parsed.confidence ?? 0))),
      detectedFoods,
      provider: this.name,
      model: this.model,
      sourceType: "estimated",
    };
  }
}

export function createConfiguredFoodVisionProvider() {
  if (process.env.EXPO_PUBLIC_FOOD_VISION_TRANSPORT === "local-openai") {
    return new OpenAiFoodVisionProvider({
      apiKey: process.env.EXPO_PUBLIC_OPENAI_API_KEY ?? "",
      model: process.env.EXPO_PUBLIC_FOOD_VISION_MODEL || "gpt-4.1-mini",
    });
  }

  return new PacoFoodVisionProvider({
    baseUrl: process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, ""),
    locale: "es",
  });
}

export class PacoFoodVisionProvider implements FoodVisionProvider {
  readonly name: FoodScannerProviderName = "paco";
  private readonly baseUrl: string;
  private readonly locale: "es" | "en";

  constructor(options: PacoFoodVisionOptions = {}) {
    this.baseUrl = options.baseUrl ?? "https://www.pacopeptide.com";
    this.locale = options.locale ?? "es";
  }

  async analyzePhoto(image: FoodScanImage): Promise<FoodVisionResult> {
    const {
      data: { session },
    } = await getSupabase().auth.getSession();
    if (!session?.access_token) throw new Error("Not signed in");

    const formData = new FormData();
    formData.append("locale", this.locale);
    formData.append("file", {
      uri: image.uri,
      name: "meal.jpg",
      type: image.mimeType ?? "image/jpeg",
    } as unknown as Blob);

    const response = await fetch(`${this.baseUrl}/api/food/scan`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      body: formData,
    });

    if (response.status === 429) {
      throw new Error("Free scan limit reached for today.");
    }
    if (!response.ok) {
      let body: FoodScanErrorBody | null = null;
      try {
        body = (await response.json()) as FoodScanErrorBody;
      } catch {
        body = null;
      }
      const code = body?.upstream?.code ?? body?.error;
      const detail = code ? `: ${code}` : "";
      throw new Error(`Food scanner unavailable (${response.status}${detail}).`);
    }

    const payload = (await response.json()) as { result?: Partial<FoodVisionResult> };
    if (!payload.result) throw new Error("Food scanner returned no estimate.");
    const detectedFoods = Array.isArray(payload.result.detectedFoods)
      ? payload.result.detectedFoods.map(normalizeDetectedFood)
      : [];

    return {
      calories: roundMacro(payload.result.calories),
      protein: roundMacro(payload.result.protein),
      carbs: roundMacro(payload.result.carbs),
      fat: roundMacro(payload.result.fat),
      confidence: Math.min(1, Math.max(0, Number(payload.result.confidence ?? 0))),
      detectedFoods,
      provider: "openai",
      model: payload.result.model ?? "gpt-4.1-mini",
      sourceType: payload.result.sourceType ?? "estimated",
      source: payload.result.source,
    };
  }
}

export function createLocalOpenAiFoodVisionProvider() {
  return new OpenAiFoodVisionProvider({
    apiKey: process.env.EXPO_PUBLIC_OPENAI_API_KEY ?? "",
    model: process.env.EXPO_PUBLIC_FOOD_VISION_MODEL || "gpt-4.1-mini",
  });
}
