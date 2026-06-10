import type {
  MacroEstimate,
  NutritionFood,
  NutritionProvider,
  NutritionSearchResult,
  ServingBasis,
} from "./types";
import { getSupabase } from "../supabase";

const USDA_BASE_URL = "https://api.nal.usda.gov/fdc/v1";
const ENERGY_NUTRIENT_ID = 1008;
const PROTEIN_NUTRIENT_ID = 1003;
const FAT_NUTRIENT_ID = 1004;
const CARB_NUTRIENT_ID = 1005;

type UsdaSearchFood = {
  fdcId: number;
  description: string;
  brandName?: string;
  gtinUpc?: string;
  dataType?: string;
};

type UsdaFoodDetail = UsdaSearchFood & {
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients?: Array<{
    amount?: number;
    nutrient?: {
      id?: number;
      number?: string;
      name?: string;
      unitName?: string;
    };
  }>;
};

function toSearchResult(food: UsdaSearchFood): NutritionSearchResult {
  return {
    fdcId: food.fdcId,
    description: food.description,
    brandName: food.brandName,
    gtinUpc: food.gtinUpc,
    dataType: food.dataType,
  };
}

function nutrientAmount(food: UsdaFoodDetail, nutrientId: number) {
  const nutrient = food.foodNutrients?.find(
    (entry) => entry.nutrient?.id === nutrientId || entry.nutrient?.number === String(nutrientId),
  );
  return Number(nutrient?.amount ?? 0);
}

function roundMacro(value: number) {
  return Math.max(0, Math.round(value * 10) / 10);
}

function scaleMacros(macrosPer100g: MacroEstimate, serving?: ServingBasis): MacroEstimate {
  const grams = serving?.grams;
  const multiplier = serving?.multiplier ?? 1;
  const scale = grams ? (grams / 100) * multiplier : multiplier;

  return {
    calories: roundMacro(macrosPer100g.calories * scale),
    protein: roundMacro(macrosPer100g.protein * scale),
    carbs: roundMacro(macrosPer100g.carbs * scale),
    fat: roundMacro(macrosPer100g.fat * scale),
  };
}

export class UsdaNutritionProvider implements NutritionProvider {
  constructor(
    private readonly apiKey: string,
    private readonly baseUrl = USDA_BASE_URL,
  ) {
    if (!apiKey) {
      throw new Error("USDA FoodData Central API key is required.");
    }
  }

  async search(query: string, options: { limit?: number } = {}) {
    const trimmed = query.trim();
    if (!trimmed) return [];

    const response = await fetch(`${this.baseUrl}/foods/search?api_key=${this.apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: trimmed,
        pageSize: options.limit ?? 10,
        dataType: ["Foundation", "SR Legacy", "Survey (FNDDS)", "Branded"],
      }),
    });

    if (!response.ok) {
      throw new Error(`USDA search failed (${response.status}).`);
    }

    const payload = (await response.json()) as { foods?: UsdaSearchFood[] };
    return (payload.foods ?? []).map(toSearchResult);
  }

  async barcodeLookup(barcode: string) {
    const normalized = barcode.replace(/\D/g, "");
    if (!normalized) return null;

    const results = await this.search(normalized, { limit: 20 });
    const result =
      results.find((food) => food.gtinUpc?.replace(/\D/g, "") === normalized) ??
      results.find((food) => food.dataType === "Branded") ??
      null;
    return result ? this.macrosByServing(result.fdcId) : null;
  }

  async macrosByServing(foodId: number, serving?: ServingBasis): Promise<NutritionFood> {
    const response = await fetch(`${this.baseUrl}/food/${foodId}?api_key=${this.apiKey}`);
    if (!response.ok) {
      throw new Error(`USDA food lookup failed (${response.status}).`);
    }

    const food = (await response.json()) as UsdaFoodDetail;
    const macrosPer100g = {
      calories: roundMacro(nutrientAmount(food, ENERGY_NUTRIENT_ID)),
      protein: roundMacro(nutrientAmount(food, PROTEIN_NUTRIENT_ID)),
      carbs: roundMacro(nutrientAmount(food, CARB_NUTRIENT_ID)),
      fat: roundMacro(nutrientAmount(food, FAT_NUTRIENT_ID)),
    };

    return {
      ...toSearchResult(food),
      servingSize: food.servingSize,
      servingSizeUnit: food.servingSizeUnit,
      macrosPer100g,
      source: "USDA FoodData Central",
      sourceType: "verified",
      ...scaleMacros(macrosPer100g, serving),
    };
  }
}

export function createUsdaNutritionProvider() {
  return new UsdaNutritionProvider(process.env.EXPO_PUBLIC_USDA_FDC_API_KEY ?? "");
}

export class PacoNutritionProvider implements NutritionProvider {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl = baseUrl ?? "https://www.pacopeptide.com";
  }

  async search(): Promise<NutritionSearchResult[]> {
    throw new Error("Food search is not wired to the PACO nutrition proxy yet.");
  }

  async barcodeLookup(barcode: string) {
    const normalized = barcode.replace(/\D/g, "");
    if (!normalized) return null;

    const {
      data: { session },
    } = await getSupabase().auth.getSession();
    if (!session?.access_token) throw new Error("Not signed in");

    const response = await fetch(`${this.baseUrl}/api/food/nutrition/barcode`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ barcode: normalized, locale: "es" }),
    });

    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`Barcode lookup unavailable (${response.status}).`);
    }

    const payload = (await response.json()) as { food?: NutritionFood };
    return payload.food ?? null;
  }

  async macrosByServing(): Promise<NutritionFood> {
    throw new Error("Serving lookup is not wired to the PACO nutrition proxy yet.");
  }
}

export function createConfiguredNutritionProvider() {
  if (process.env.EXPO_PUBLIC_NUTRITION_TRANSPORT === "local-usda") {
    return createUsdaNutritionProvider();
  }
  return new PacoNutritionProvider(
    process.env.EXPO_PUBLIC_PACO_WEB_URL?.replace(/\/$/, ""),
  );
}
