import {
  CameraView,
  type BarcodeScanningResult,
  useCameraPermissions,
} from "expo-camera";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import {
  assertCanUseFreeFoodScan,
  createConfiguredNutritionProvider,
  createConfiguredFoodVisionProvider,
  type FoodScanImage,
  type FoodVisionResult,
  type NutritionFood,
  getFoodScanUsage,
  recordFoodScanUsage,
} from "../lib/food-scanner";
import { logFood, type MealType } from "../lib/logging";
import { getSupabase } from "../lib/supabase";

const ACTIVE_TIERS = new Set(["pro", "trialing", "past_due_grace"]);

async function loadScannerAccess(userId: string) {
  const [usage, profileRes] = await Promise.all([
    getFoodScanUsage(userId),
    getSupabase()
      .from("profiles")
      .select("subscription_tier")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (profileRes.error) throw profileRes.error;
  const tier = profileRes.data?.subscription_tier ?? "free";
  return {
    isPro: ACTIVE_TIERS.has(tier),
    tier,
    usedToday: usage,
  };
}

function confidenceLabel(confidence: number) {
  if (confidence >= 0.76) return "alta";
  if (confidence >= 0.46) return "media";
  return "baja";
}

function roundMacro(value: number) {
  return Math.max(0, Math.round(value * 10) / 10);
}

function scaleFood(food: FoodVisionResult["detectedFoods"][number], multiplier: number) {
  return {
    ...food,
    calories: roundMacro(food.calories * multiplier),
    protein: roundMacro(food.protein * multiplier),
    carbs: roundMacro(food.carbs * multiplier),
    fat: roundMacro(food.fat * multiplier),
  };
}

function scaleResult(result: FoodVisionResult, multiplier: number): FoodVisionResult {
  return {
    ...result,
    calories: roundMacro(result.calories * multiplier),
    protein: roundMacro(result.protein * multiplier),
    carbs: roundMacro(result.carbs * multiplier),
    fat: roundMacro(result.fat * multiplier),
    detectedFoods: result.detectedFoods.map((food) => scaleFood(food, multiplier)),
  };
}

const portionOptions = [
  { label: "1/2", value: 0.5 },
  { label: "3/4", value: 0.75 },
  { label: "1x", value: 1 },
  { label: "1.25x", value: 1.25 },
  { label: "1.5x", value: 1.5 },
  { label: "2x", value: 2 },
];

const mealTypeOptions: Array<{ label: string; value: MealType }> = [
  { label: "Desayuno", value: "breakfast" },
  { label: "Comida", value: "lunch" },
  { label: "Cena", value: "dinner" },
  { label: "Snack", value: "snack" },
  { label: "Meal", value: "meal" },
];

type ScanMode = "photo" | "barcode";

const MAX_ANALYSIS_DIMENSION = 1024;

type RecentMeal = {
  id: string;
  meal_type: MealType;
  description: string | null;
  calories_estimate: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
};

async function normalizeImageForAnalysis(image: {
  uri: string;
  width?: number;
  height?: number;
}): Promise<FoodScanImage> {
  const width = image.width ?? 0;
  const height = image.height ?? 0;
  const maxDimension = Math.max(width, height);
  const resize =
    maxDimension > MAX_ANALYSIS_DIMENSION
      ? width >= height
        ? { width: MAX_ANALYSIS_DIMENSION }
        : { height: MAX_ANALYSIS_DIMENSION }
      : undefined;

  const normalized = await ImageManipulator.manipulateAsync(
    image.uri,
    resize ? [{ resize }] : [],
    {
      base64: true,
      compress: 0.72,
      format: ImageManipulator.SaveFormat.JPEG,
    },
  );

  if (!normalized.base64) {
    throw new Error("No se pudo preparar la foto.");
  }

  return {
    uri: normalized.uri,
    base64: normalized.base64,
    height: normalized.height,
    mimeType: "image/jpeg",
    width: normalized.width,
  };
}

function defaultMealType(now = new Date()): MealType {
  const hour = now.getHours();
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 21) return "dinner";
  return "snack";
}

function resultDescription(result: FoodVisionResult) {
  const names = result.detectedFoods
    .map((food) => food.name.trim())
    .filter(Boolean);
  if (names.length > 0) return names.slice(0, 6).join(", ");
  return result.sourceType === "verified"
    ? "Barcode verified food"
    : "Scanned meal";
}

function resultFromNutritionFood(food: NutritionFood): FoodVisionResult {
  const description = food.brandName
    ? `${food.brandName} ${food.description}`
    : food.description;
  return {
    calories: roundMacro(food.calories),
    protein: roundMacro(food.protein),
    carbs: roundMacro(food.carbs),
    fat: roundMacro(food.fat),
    confidence: 1,
    provider: "paco",
    model: "USDA FoodData Central",
    source: food.source ?? "USDA FoodData Central",
    sourceType: "verified",
    detectedFoods: [
      {
        name: description,
        calories: roundMacro(food.calories),
        protein: roundMacro(food.protein),
        carbs: roundMacro(food.carbs),
        fat: roundMacro(food.fat),
        confidence: 1,
        fdcId: food.fdcId,
        servingDescription:
          food.servingSize && food.servingSizeUnit
            ? `${food.servingSize} ${food.servingSizeUnit}`
            : undefined,
      },
    ],
  };
}

export function FoodScannerScreen() {
  const cameraRef = useRef<CameraView | null>(null);
  const { user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [baseResult, setBaseResult] = useState<FoodVisionResult | null>(null);
  const [result, setResult] = useState<FoodVisionResult | null>(null);
  const [scanImage, setScanImage] = useState<FoodScanImage | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [portionMultiplier, setPortionMultiplier] = useState(1);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [swapName, setSwapName] = useState("");
  const [mode, setMode] = useState<ScanMode>("photo");
  const [lastBarcode, setLastBarcode] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(() => defaultMealType());
  const queryClient = useQueryClient();

  const accessQuery = useQuery({
    queryKey: ["food-scanner-access", user?.id],
    queryFn: () => loadScannerAccess(user!.id),
    enabled: Boolean(user?.id),
  });
  const recentsQuery = useQuery({
    queryKey: ["food-scanner-recents", user?.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from("food_photos")
        .select(
          "id,meal_type,description,calories_estimate,protein_g,carbs_g,fat_g",
        )
        .eq("user_id", user!.id)
        .not("description", "is", null)
        .order("eaten_at", { ascending: false })
        .limit(12);
      if (error) throw error;

      const seen = new Set<string>();
      return ((data ?? []) as RecentMeal[])
        .filter((meal) => meal.description?.trim())
        .filter((meal) => {
          const key = [
            meal.description?.trim().toLowerCase(),
            meal.calories_estimate,
            meal.protein_g,
            meal.carbs_g,
            meal.fat_g,
          ].join("|");
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .slice(0, 4);
    },
    enabled: Boolean(user?.id),
  });

  const provider = useMemo(() => {
    try {
      return createConfiguredFoodVisionProvider();
    } catch (error) {
      return error instanceof Error ? error : new Error("Scanner provider failed to initialize.");
    }
  }, []);
  const nutritionProvider = useMemo(() => createConfiguredNutritionProvider(), []);

  const canAnalyze = Boolean(user?.id && !(provider instanceof Error));
  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!result) throw new Error("No hay comida para guardar.");
      await logFood({
        eatenAt: new Date(),
        mealType,
        description: resultDescription(result),
        calories: roundMacro(result.calories),
        proteinG: roundMacro(result.protein),
        carbsG: roundMacro(result.carbs),
        fatG: roundMacro(result.fat),
        image: result.sourceType === "verified" ? null : scanImage,
      });
    },
    onSuccess: async () => {
      setMessage("Comida guardada. Ya cuenta en Today.");
      await queryClient.invalidateQueries({ queryKey: ["native-home"] });
      await queryClient.invalidateQueries({ queryKey: ["food-scanner-recents"] });
    },
    onError: (error) => {
      setMessage(error instanceof Error ? error.message : "No se pudo guardar la comida.");
    },
  });
  const relogMutation = useMutation({
    mutationFn: async (meal: RecentMeal) => {
      await logFood({
        eatenAt: new Date(),
        mealType: meal.meal_type,
        description: meal.description,
        calories:
          meal.calories_estimate === null ? null : roundMacro(Number(meal.calories_estimate)),
        proteinG: meal.protein_g === null ? null : roundMacro(Number(meal.protein_g)),
        carbsG: meal.carbs_g === null ? null : roundMacro(Number(meal.carbs_g)),
        fatG: meal.fat_g === null ? null : roundMacro(Number(meal.fat_g)),
        image: null,
      });
    },
    onSuccess: async () => {
      setMessage("Comida repetida guardada. Ya cuenta en Today.");
      await queryClient.invalidateQueries({ queryKey: ["native-home"] });
      await queryClient.invalidateQueries({ queryKey: ["food-scanner-recents"] });
    },
    onError: (error) => {
      setMessage(error instanceof Error ? error.message : "No se pudo repetir esa comida.");
    },
  });

  function resetResult() {
    setMessage(null);
    setResult(null);
    setBaseResult(null);
    setScanImage(null);
    setPortionMultiplier(1);
    setSwapIndex(null);
  }

  async function captureAndAnalyze() {
    if (!user?.id) {
      setMessage("Inicia sesión para escanear comida.");
      return;
    }
    if (!cameraRef.current) {
      setMessage("La cámara todavía no está lista.");
      return;
    }
    if (provider instanceof Error) {
      setMessage(provider.message);
      return;
    }

    resetResult();
    setIsAnalyzing(true);

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.68,
        skipProcessing: false,
      });

      if (!photo?.uri) {
        throw new Error("No se pudo capturar la foto.");
      }

      const nextImage = await normalizeImageForAnalysis({
        uri: photo.uri,
        height: photo.height,
        width: photo.width,
      });

      setScanImage(nextImage);
      await analyzeImage(nextImage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo analizar la comida.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function chooseFromGalleryAndAnalyze() {
    if (!user?.id) {
      setMessage("Inicia sesión para escanear comida.");
      return;
    }
    if (provider instanceof Error) {
      setMessage(provider.message);
      return;
    }

    resetResult();
    setIsAnalyzing(true);

    try {
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permissionResult.granted) {
        throw new Error("Permite acceso a Fotos para elegir una comida.");
      }

      const picked = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        mediaTypes: ["images"],
        quality: 0.72,
      });

      if (picked.canceled) {
        setMessage(null);
        return;
      }

      const asset = picked.assets[0];
      if (!asset?.uri) {
        throw new Error("No se pudo leer esa foto.");
      }

      const nextImage = await normalizeImageForAnalysis({
        uri: asset.uri,
        height: asset.height,
        width: asset.width,
      });
      setScanImage(nextImage);
      await analyzeImage(nextImage);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo analizar la foto.");
    } finally {
      setIsAnalyzing(false);
    }
  }

  async function analyzeImage(nextImage: FoodScanImage) {
    if (!user?.id || provider instanceof Error) return;

    const access = accessQuery.data ?? (await loadScannerAccess(user.id));
    if (!access.isPro) {
      await assertCanUseFreeFoodScan(user.id);
    }

    const estimate = await provider.analyzePhoto(nextImage);
    setBaseResult(estimate);
    setResult(estimate);
    if (!access.isPro) {
      await recordFoodScanUsage(user.id);
      await accessQuery.refetch();
    }
  }

  async function handleBarcodeScanned(scan: BarcodeScanningResult) {
    const barcode = scan.data.replace(/\D/g, "");
    if (!barcode || barcode === lastBarcode || isLookingUpBarcode) return;
    if (!user?.id) {
      setMessage("Inicia sesión para buscar el código.");
      return;
    }

    setLastBarcode(barcode);
    resetResult();
    setIsLookingUpBarcode(true);

    try {
      const food = await nutritionProvider.barcodeLookup(barcode);
      if (!food) {
        setMessage("No encontré ese código en USDA. Prueba foto o entrada manual.");
        return;
      }

      const grounded = resultFromNutritionFood(food);
      setScanImage(null);
      setBaseResult(grounded);
      setResult(grounded);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo buscar el código.");
    } finally {
      setIsLookingUpBarcode(false);
    }
  }

  function applyPortion(multiplier: number) {
    if (!baseResult) return;
    setPortionMultiplier(multiplier);
    setResult(scaleResult(baseResult, multiplier));
  }

  function updateMacro(key: "calories" | "protein" | "carbs" | "fat", value: string) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric) || numeric < 0) return;
    setResult((current) =>
      current ? { ...current, [key]: roundMacro(numeric) } : current,
    );
  }

  function startSwap(index: number, name: string) {
    setSwapIndex(index);
    setSwapName(name);
  }

  function applySwap() {
    if (swapIndex === null || !swapName.trim()) return;
    const name = swapName.trim();
    setResult((current) => {
      if (!current) return current;
      return {
        ...current,
        detectedFoods: current.detectedFoods.map((food, index) =>
          index === swapIndex ? { ...food, name } : food,
        ),
      };
    });
    setBaseResult((current) => {
      if (!current) return current;
      return {
        ...current,
        detectedFoods: current.detectedFoods.map((food, index) =>
          index === swapIndex ? { ...food, name } : food,
        ),
      };
    });
    setSwapIndex(null);
    setSwapName("");
  }

  if (!permission) {
    return (
      <View style={styles.centerCard}>
        <ActivityIndicator color={COLORS.brass} />
        <Text style={styles.muted}>Preparando cámara...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerCard}>
        <Text style={styles.kicker}>SCANNER</Text>
        <Text style={styles.title}>Activa la cámara</Text>
        <Text style={styles.muted}>
          PACO necesita la cámara para estimar macros desde una foto. Todavía
          revisarás el resultado antes de guardar.
        </Text>
        <Pressable onPress={requestPermission} style={styles.primaryButton}>
          <Text style={styles.primaryText}>Permitir cámara</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.kicker}>CAL AI PASS</Text>
      <Text style={styles.title}>Escanea comida</Text>
      <Text style={styles.subtitle}>
        Captura una comida o escanea un código. Barcode usa USDA: dato
        verificado cuando existe etiqueta; foto usa estimación.
      </Text>

      <View style={styles.modeRow}>
        <ModeButton active={mode === "photo"} label="Foto" onPress={() => setMode("photo")} />
        <ModeButton
          active={mode === "barcode"}
          label="Barcode"
          onPress={() => {
            setMode("barcode");
            setLastBarcode(null);
          }}
        />
      </View>

      <View style={styles.cameraCard}>
        {mode === "photo" && scanImage ? (
          <Image
            resizeMode="cover"
            source={{ uri: scanImage.uri }}
            style={styles.camera}
          />
        ) : (
          <CameraView
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e"],
            }}
            onBarcodeScanned={mode === "barcode" ? handleBarcodeScanned : undefined}
            ref={cameraRef}
            facing="back"
            style={styles.camera}
          />
        )}
      </View>

      {mode === "photo" ? (
        <View style={styles.actionRow}>
          <Pressable
            disabled={isAnalyzing || !canAnalyze}
            onPress={captureAndAnalyze}
            style={({ pressed }) => [
              styles.primaryButton,
              styles.actionButton,
              pressed && styles.pressed,
              (isAnalyzing || !canAnalyze) && styles.disabled,
            ]}
          >
            {isAnalyzing ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <Text style={styles.primaryText}>Tomar foto y analizar</Text>
            )}
          </Pressable>
          <Pressable
            disabled={isAnalyzing || !canAnalyze}
            onPress={chooseFromGalleryAndAnalyze}
            style={({ pressed }) => [
              styles.galleryButton,
              styles.actionButton,
              pressed && styles.pressed,
              (isAnalyzing || !canAnalyze) && styles.disabled,
            ]}
          >
            <Text style={styles.galleryText}>Elegir de la galería</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.scanHintCard}>
          {isLookingUpBarcode ? (
            <ActivityIndicator color={COLORS.brass} />
          ) : (
            <Text style={styles.scanHint}>
              Apunta al barcode. Si USDA lo reconoce, PACO usa macros
              verificados de la etiqueta.
            </Text>
          )}
        </View>
      )}

      {mode === "barcode" && lastBarcode && (
        <Pressable
          onPress={() => {
            setLastBarcode(null);
            setMessage(null);
          }}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>Escanear otro código</Text>
        </Pressable>
      )}
      {accessQuery.data && !accessQuery.data.isPro && (
        <Text style={styles.limitText}>
          Gratis: {accessQuery.data.usedToday}/5 escaneos usados hoy.
        </Text>
      )}

      {provider instanceof Error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>
            Scanner no configurado: {provider.message}
          </Text>
          <Text style={styles.errorHint}>
            Para pruebas locales agrega EXPO_PUBLIC_OPENAI_API_KEY. Antes de
            producción, moveremos el secreto a un endpoint con límite de gasto.
          </Text>
        </View>
      )}

      {message && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{message}</Text>
        </View>
      )}

      {!result && recentsQuery.data && recentsQuery.data.length > 0 && (
        <View style={styles.recentsCard}>
          <Text style={styles.correctionTitle}>Comidas recientes</Text>
          <Text style={styles.reviewNote}>
            Sin modelo, sin costo: repite una comida ya guardada con un toque.
          </Text>
          {recentsQuery.data.map((meal) => (
            <View key={meal.id} style={styles.recentRow}>
              <View style={styles.recentCopy}>
                <Text style={styles.foodName}>
                  ¿{meal.description?.slice(0, 72) || "Lo de siempre"}?
                </Text>
                <Text style={styles.foodMeta}>
                  {Math.round(Number(meal.calories_estimate) || 0)} kcal ·{" "}
                  {Math.round(Number(meal.protein_g) || 0)}p /{" "}
                  {Math.round(Number(meal.carbs_g) || 0)}c /{" "}
                  {Math.round(Number(meal.fat_g) || 0)}f
                </Text>
              </View>
              <Pressable
                disabled={relogMutation.isPending}
                onPress={() => relogMutation.mutate(meal)}
                style={({ pressed }) => [
                  styles.relogButton,
                  pressed && styles.pressed,
                  relogMutation.isPending && styles.disabled,
                ]}
              >
                <Text style={styles.relogText}>Registrar</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      {result && (
        <View style={styles.resultCard}>
          <Text style={styles.resultLabel}>
            {result.sourceType === "verified" ? "Verificado" : "Estimado"}
          </Text>
          <Text style={styles.calories}>{Math.round(result.calories)} kcal</Text>
          {result.sourceType === "verified" && (
            <Text style={styles.verifiedText}>
              USDA FoodData Central · macros desde etiqueta, no inventados por AI.
            </Text>
          )}
          <Text style={styles.correctionTitle}>Corrige rápido</Text>
          <Text style={styles.fieldLabel}>Tipo de comida</Text>
          <View style={styles.mealTypeRow}>
            {mealTypeOptions.map((option) => {
              const active = option.value === mealType;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setMealType(option.value)}
                  style={[styles.mealChip, active && styles.mealChipActive]}
                >
                  <Text style={[styles.mealText, active && styles.mealTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.portionRow}>
            {portionOptions.map((option) => {
              const active = option.value === portionMultiplier;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => applyPortion(option.value)}
                  style={[styles.portionChip, active && styles.portionChipActive]}
                >
                  <Text style={[styles.portionText, active && styles.portionTextActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.editGrid}>
            <MacroInput
              label="Kcal"
              value={result.calories}
              onChange={(value) => updateMacro("calories", value)}
            />
            <MacroInput
              label="Proteína"
              value={result.protein}
              onChange={(value) => updateMacro("protein", value)}
            />
            <MacroInput
              label="Carbs"
              value={result.carbs}
              onChange={(value) => updateMacro("carbs", value)}
            />
            <MacroInput
              label="Grasa"
              value={result.fat}
              onChange={(value) => updateMacro("fat", value)}
            />
          </View>
          <View style={styles.macroGrid}>
            <Macro label="Proteína" value={result.protein} unit="g" />
            <Macro label="Carbs" value={result.carbs} unit="g" />
            <Macro label="Grasa" value={result.fat} unit="g" />
            <Macro label="Confianza" value={confidenceLabel(result.confidence)} />
          </View>
          {result.detectedFoods.length > 0 && (
            <View style={styles.foodList}>
              {result.detectedFoods.map((food, index) => (
                <View key={`${food.name}-${index}`} style={styles.foodRow}>
                  {swapIndex === index ? (
                    <View style={styles.swapEditor}>
                      <TextInput
                        autoFocus
                        onChangeText={setSwapName}
                        placeholder="Nombre correcto"
                        placeholderTextColor="rgba(245,239,231,0.42)"
                        style={styles.swapInput}
                        value={swapName}
                      />
                      <Pressable onPress={applySwap} style={styles.swapApply}>
                        <Text style={styles.swapApplyText}>Aplicar</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <View style={styles.foodHeader}>
                        <Text style={styles.foodName}>{food.name}</Text>
                        <Pressable onPress={() => startSwap(index, food.name)}>
                          <Text style={styles.swapText}>Cambiar</Text>
                        </Pressable>
                      </View>
                      <Text style={styles.foodMeta}>
                        {Math.round(food.calories)} kcal · {Math.round(food.protein)}p /{" "}
                        {Math.round(food.carbs)}c / {Math.round(food.fat)}f
                      </Text>
                    </>
                  )}
                </View>
              ))}
            </View>
          )}
          <Text style={styles.reviewNote}>
            {result.sourceType === "verified"
              ? "Dato verificado por etiqueta. Aún puedes ajustar porción o corregir si el producto no coincide."
              : "Esto es una estimación. Corrige porción, alimento o macros antes de guardar."}
          </Text>
          <Pressable
            disabled={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
            style={({ pressed }) => [
              styles.saveButton,
              pressed && styles.pressed,
              saveMutation.isPending && styles.disabled,
            ]}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color={COLORS.bg} />
            ) : (
              <Text style={styles.saveText}>Guardar comida corregida</Text>
            )}
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

function ModeButton({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.modeButton, active && styles.modeButtonActive]}>
      <Text style={[styles.modeButtonText, active && styles.modeButtonTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function MacroInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: string) => void;
}) {
  return (
    <View style={styles.editField}>
      <Text style={styles.editLabel}>{label}</Text>
      <TextInput
        keyboardType="decimal-pad"
        onChangeText={onChange}
        placeholder="0"
        placeholderTextColor="rgba(245,239,231,0.42)"
        style={styles.editInput}
        value={String(Math.round(value))}
      />
    </View>
  );
}

function Macro({
  label,
  value,
  unit,
}: {
  label: string;
  value: number | string;
  unit?: string;
}) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>
        {typeof value === "number" ? Math.round(value) : value}
        {unit ? ` ${unit}` : ""}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingBottom: 120,
  },
  centerCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 14,
    padding: 20,
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 4,
    marginBottom: 10,
  },
  title: {
    color: COLORS.text,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
    marginTop: 10,
  },
  muted: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
  },
  modeRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  modeButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 11,
  },
  modeButtonActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  modeButtonText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "900",
  },
  modeButtonTextActive: {
    color: COLORS.bg,
  },
  cameraCard: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    height: 260,
    marginBottom: 16,
    overflow: "hidden",
  },
  camera: {
    flex: 1,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  primaryText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionButton: {
    flex: 1,
    minHeight: 54,
  },
  galleryButton: {
    alignItems: "center",
    borderColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  galleryText: {
    color: COLORS.brass,
    fontSize: 14,
    fontWeight: "900",
    textAlign: "center",
  },
  scanHintCard: {
    alignItems: "center",
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 16,
  },
  scanHint: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    textAlign: "center",
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 10,
    paddingVertical: 13,
  },
  secondaryText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "900",
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.48,
  },
  limitText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 10,
  },
  errorCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.danger,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: 16,
    padding: 16,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: "800",
  },
  errorHint: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  resultCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: 18,
    padding: 18,
  },
  recentsCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 12,
    marginTop: 18,
    padding: 18,
  },
  recentRow: {
    alignItems: "center",
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingTop: 12,
  },
  recentCopy: {
    flex: 1,
    gap: 4,
  },
  relogButton: {
    alignItems: "center",
    borderColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 38,
    paddingHorizontal: 12,
  },
  relogText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
  },
  resultLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  calories: {
    color: COLORS.text,
    fontSize: 42,
    fontWeight: "900",
    letterSpacing: -1.6,
    marginTop: 8,
  },
  verifiedText: {
    color: COLORS.success,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    marginTop: 8,
  },
  correctionTitle: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.8,
    marginTop: 18,
    textTransform: "uppercase",
  },
  fieldLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginTop: 14,
    textTransform: "uppercase",
  },
  mealTypeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  mealChip: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  mealChipActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  mealText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "900",
  },
  mealTextActive: {
    color: COLORS.bg,
  },
  portionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  portionChip: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  portionChipActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  portionText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: "900",
  },
  portionTextActive: {
    color: COLORS.bg,
  },
  editGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 12,
  },
  editField: {
    gap: 6,
    width: "48%",
  },
  editLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  editInput: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: 14,
    borderWidth: 1,
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "800",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  macroGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 16,
  },
  macro: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    width: "48%",
  },
  macroLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  macroValue: {
    color: COLORS.text,
    fontSize: 20,
    fontWeight: "900",
    marginTop: 8,
  },
  foodList: {
    gap: 10,
    marginTop: 16,
  },
  foodRow: {
    borderTopColor: COLORS.border,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  foodHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  foodName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
  },
  foodMeta: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 4,
  },
  swapText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
  },
  swapEditor: {
    flexDirection: "row",
    gap: 8,
  },
  swapInput: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: 14,
    borderWidth: 1,
    color: COLORS.text,
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  swapApply: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: 14,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  swapApplyText: {
    color: COLORS.bg,
    fontSize: 12,
    fontWeight: "900",
  },
  reviewNote: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 16,
  },
  saveButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 52,
  },
  saveText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "900",
  },
});
