export type FoodScannerProviderName = "openai" | "anthropic" | "logmeal" | "paco";

export type FoodScanImage = {
  uri: string;
  mimeType?: string;
  base64?: string;
  width?: number;
  height?: number;
};

export type MacroEstimate = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type DetectedFood = MacroEstimate & {
  name: string;
  confidence: number;
  quantity?: number;
  unit?: string;
  servingDescription?: string;
  fdcId?: number;
};

export type FoodVisionResult = MacroEstimate & {
  confidence: number;
  detectedFoods: DetectedFood[];
  provider: FoodScannerProviderName;
  model: string;
};

export type FoodVisionProvider = {
  readonly name: FoodScannerProviderName;
  analyzePhoto(image: FoodScanImage): Promise<FoodVisionResult>;
};

export type NutritionSearchResult = {
  fdcId: number;
  description: string;
  brandName?: string;
  gtinUpc?: string;
  dataType?: string;
};

export type ServingBasis = {
  grams?: number;
  multiplier?: number;
};

export type NutritionFood = NutritionSearchResult & {
  servingSize?: number;
  servingSizeUnit?: string;
  macrosPer100g: MacroEstimate;
};

export type NutritionProvider = {
  search(query: string, options?: { limit?: number }): Promise<NutritionSearchResult[]>;
  barcodeLookup(barcode: string): Promise<NutritionSearchResult | null>;
  macrosByServing(foodId: number, serving?: ServingBasis): Promise<NutritionFood>;
};
