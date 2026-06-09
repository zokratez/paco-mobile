# SAM-66 Food Scanner Provider Plan

## Interfaces

`FoodVisionProvider.analyzePhoto(image)` returns normalized macro estimates:

- `calories`
- `protein`
- `carbs`
- `fat`
- `confidence`
- `detectedFoods[]`

`NutritionProvider` grounds detected foods against nutrition data:

- `search(query)`
- `barcodeLookup(barcode)`
- `macrosByServing(foodId, serving)`

## Starting Providers

Vision starts with `OpenAiFoodVisionProvider` using `gpt-4.1-mini`, behind an injectable provider class. Do not store paid API secrets in the native app binary. Production scanner calls should go through a server endpoint with user auth, rate limits, and SAM-32 spend caps before broad release.

Nutrition starts with USDA FoodData Central via `UsdaNutritionProvider`. USDA is free and covers generic foods plus many branded foods; Nutritionix/LogMeal can be added later behind the same interface if branded lookup quality is not good enough.

## Cost Guardrail

Estimated OpenAI `gpt-4.1-mini` food scan cost is roughly `$0.0013-$0.0025` per one-photo scan, depending on image tokens and structured-output size. Use `$0.003/scan` as the planning ceiling until the 50-photo bake-off confirms real usage.

Recommended first cap: `5 free scans/day` for free users, unlimited for Pro subject to SAM-32 account-level spend caps.

## Pauses

No camera UI, barcode UI, or production paid calls should be wired until Sam approves the provider and cost estimate.
