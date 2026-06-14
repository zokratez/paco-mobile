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
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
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
import { AlivePressable } from "./alive-pressable";

type ScannerTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type ScannerStyles = ReturnType<typeof createScannerStyles>;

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
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const themeStyles = useMemo(() => createScannerStyles(theme), [theme]);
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
      <View style={[styles.centerCard, themeStyles.centerCard]}>
        <ActivityIndicator color={theme.voice} />
        <Text style={[styles.muted, themeStyles.muted]}>Preparando cámara...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={[styles.centerCard, themeStyles.centerCard]}>
        <Text style={[styles.kicker, themeStyles.kicker]}>SCANNER</Text>
        <Text style={[styles.title, themeStyles.title]}>Activa la cámara</Text>
        <Text style={[styles.muted, themeStyles.muted]}>
          PACO necesita la cámara para estimar macros desde una foto. Todavía
          revisarás el resultado antes de guardar.
        </Text>
        <AlivePressable
          onPress={requestPermission}
          overlayColor={theme.pressOverlay}
          style={[styles.primaryButton, themeStyles.primaryButton]}
        >
          <Text style={[styles.primaryText, themeStyles.primaryText]}>Permitir cámara</Text>
        </AlivePressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={[styles.kicker, themeStyles.kicker]}>CAL AI PASS</Text>
      <Text style={[styles.title, themeStyles.title]}>Escanea comida</Text>
      <Text style={[styles.subtitle, themeStyles.subtitle]}>
        Captura una comida o escanea un código. Barcode usa USDA: dato
        verificado cuando existe etiqueta; foto usa estimación.
      </Text>

      <View style={styles.modeRow}>
        <ModeButton
          active={mode === "photo"}
          label="Foto"
          onPress={() => setMode("photo")}
          overlayColor={theme.pressOverlay}
          themeStyles={themeStyles}
        />
        <ModeButton
          active={mode === "barcode"}
          label="Barcode"
          onPress={() => {
            setMode("barcode");
            setLastBarcode(null);
          }}
          overlayColor={theme.pressOverlay}
          themeStyles={themeStyles}
        />
      </View>

      <View style={[styles.cameraCard, themeStyles.cameraCard]}>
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
          <View style={styles.actionSlot}>
            <AlivePressable
              disabled={isAnalyzing || !canAnalyze}
              onPress={captureAndAnalyze}
              overlayColor={theme.pressOverlay}
              style={[
                styles.primaryButton,
                styles.actionButton,
                themeStyles.primaryButton,
                (isAnalyzing || !canAnalyze) && styles.disabled,
              ]}
            >
              {isAnalyzing ? (
                <ActivityIndicator color={theme.background} />
              ) : (
                <Text
                  numberOfLines={2}
                  style={[styles.primaryText, themeStyles.primaryText]}
                >
                  Tomar foto y analizar
                </Text>
              )}
            </AlivePressable>
          </View>
          <View style={styles.actionSlot}>
            <AlivePressable
              disabled={isAnalyzing || !canAnalyze}
              onPress={chooseFromGalleryAndAnalyze}
              overlayColor={theme.pressOverlay}
              style={[
                styles.galleryButton,
                styles.actionButton,
                themeStyles.galleryButton,
                (isAnalyzing || !canAnalyze) && styles.disabled,
              ]}
            >
              <Text
                numberOfLines={2}
                style={[styles.galleryText, themeStyles.galleryText]}
              >
                Elegir de la galería
              </Text>
            </AlivePressable>
          </View>
        </View>
      ) : (
        <View style={[styles.scanHintCard, themeStyles.scanHintCard]}>
          {isLookingUpBarcode ? (
            <ActivityIndicator color={theme.voice} />
          ) : (
            <Text style={[styles.scanHint, themeStyles.scanHint]}>
              Apunta al barcode. Si USDA lo reconoce, PACO usa macros
              verificados de la etiqueta.
            </Text>
          )}
        </View>
      )}

      {mode === "barcode" && lastBarcode && (
        <AlivePressable
          onPress={() => {
            setLastBarcode(null);
            setMessage(null);
          }}
          overlayColor={theme.pressOverlay}
          style={[styles.secondaryButton, themeStyles.secondaryButton]}
        >
          <Text style={[styles.secondaryText, themeStyles.secondaryText]}>Escanear otro código</Text>
        </AlivePressable>
      )}
      {accessQuery.data && !accessQuery.data.isPro && (
        <Text style={[styles.limitText, themeStyles.limitText]}>
          Gratis: {accessQuery.data.usedToday}/5 escaneos usados hoy.
        </Text>
      )}

      {provider instanceof Error && (
        <View style={[styles.errorCard, themeStyles.errorCard]}>
          <Text style={[styles.errorText, themeStyles.errorText]}>
            Scanner no configurado: {provider.message}
          </Text>
          <Text style={[styles.errorHint, themeStyles.errorHint]}>
            Para pruebas locales agrega EXPO_PUBLIC_OPENAI_API_KEY. Antes de
            producción, moveremos el secreto a un endpoint con límite de gasto.
          </Text>
        </View>
      )}

      {message && (
        <View style={[styles.errorCard, themeStyles.errorCard]}>
          <Text style={[styles.errorText, themeStyles.errorText]}>{message}</Text>
        </View>
      )}

      {!result && recentsQuery.data && recentsQuery.data.length > 0 && (
        <View style={[styles.recentsCard, themeStyles.recentsCard]}>
          <Text style={[styles.correctionTitle, themeStyles.correctionTitle]}>Comidas recientes</Text>
          <Text style={[styles.reviewNote, themeStyles.reviewNote]}>
            Sin modelo, sin costo: repite una comida ya guardada con un toque.
          </Text>
          {recentsQuery.data.map((meal) => (
            <View key={meal.id} style={[styles.recentRow, themeStyles.recentRow]}>
              <View style={styles.recentCopy}>
                <Text style={[styles.foodName, themeStyles.foodName]}>
                  ¿{meal.description?.slice(0, 72) || "Lo de siempre"}?
                </Text>
                <Text style={[styles.foodMeta, themeStyles.foodMeta]}>
                  {Math.round(Number(meal.calories_estimate) || 0)} kcal ·{" "}
                  {Math.round(Number(meal.protein_g) || 0)}p /{" "}
                  {Math.round(Number(meal.carbs_g) || 0)}c /{" "}
                  {Math.round(Number(meal.fat_g) || 0)}f
                </Text>
              </View>
              <AlivePressable
                disabled={relogMutation.isPending}
                onPress={() => relogMutation.mutate(meal)}
                overlayColor={theme.pressOverlay}
                style={[
                  styles.relogButton,
                  themeStyles.relogButton,
                  relogMutation.isPending && styles.disabled,
                ]}
              >
                <Text style={[styles.relogText, themeStyles.relogText]}>Registrar</Text>
              </AlivePressable>
            </View>
          ))}
        </View>
      )}

      {result && (
        <View style={[styles.resultCard, themeStyles.resultCard]}>
          <Text style={[styles.resultLabel, themeStyles.resultLabel]}>
            {result.sourceType === "verified" ? "Verificado" : "Estimado"}
          </Text>
          <Text style={[styles.dishName, themeStyles.dishName]}>{resultDescription(result)}</Text>
          <Text style={[styles.calories, themeStyles.calories]}>{Math.round(result.calories)} kcal</Text>
          {result.sourceType === "verified" && (
            <Text style={[styles.verifiedText, themeStyles.verifiedText]}>
              USDA FoodData Central · macros desde etiqueta, no inventados por AI.
            </Text>
          )}
          <Text style={[styles.correctionTitle, themeStyles.correctionTitle]}>Corrige rápido</Text>
          <Text style={[styles.fieldLabel, themeStyles.fieldLabel]}>Tipo de comida</Text>
          <View style={styles.mealTypeRow}>
            {mealTypeOptions.map((option) => {
              const active = option.value === mealType;
              return (
                <AlivePressable
                  key={option.value}
                  onPress={() => setMealType(option.value)}
                  overlayColor={theme.pressOverlay}
                  style={[styles.mealChip, themeStyles.mealChip, active && themeStyles.mealChipActive]}
                >
                  <Text style={[styles.mealText, themeStyles.mealText, active && themeStyles.mealTextActive]}>
                    {option.label}
                  </Text>
                </AlivePressable>
              );
            })}
          </View>
          <View style={styles.portionRow}>
            {portionOptions.map((option) => {
              const active = option.value === portionMultiplier;
              return (
                <AlivePressable
                  key={option.value}
                  onPress={() => applyPortion(option.value)}
                  overlayColor={theme.pressOverlay}
                  style={[styles.portionChip, themeStyles.portionChip, active && themeStyles.portionChipActive]}
                >
                  <Text style={[styles.portionText, themeStyles.portionText, active && themeStyles.portionTextActive]}>
                    {option.label}
                  </Text>
                </AlivePressable>
              );
            })}
          </View>
          <View style={styles.editGrid}>
            <MacroInput
              label="Kcal"
              value={result.calories}
              onChange={(value) => updateMacro("calories", value)}
              theme={theme}
              themeStyles={themeStyles}
            />
            <MacroInput
              label="Proteína"
              value={result.protein}
              onChange={(value) => updateMacro("protein", value)}
              theme={theme}
              themeStyles={themeStyles}
            />
            <MacroInput
              label="Carbs"
              value={result.carbs}
              onChange={(value) => updateMacro("carbs", value)}
              theme={theme}
              themeStyles={themeStyles}
            />
            <MacroInput
              label="Grasa"
              value={result.fat}
              onChange={(value) => updateMacro("fat", value)}
              theme={theme}
              themeStyles={themeStyles}
            />
          </View>
          <View style={styles.macroGrid}>
            <Macro label="Proteína" value={result.protein} unit="g" themeStyles={themeStyles} />
            <Macro label="Carbs" value={result.carbs} unit="g" themeStyles={themeStyles} />
            <Macro label="Grasa" value={result.fat} unit="g" themeStyles={themeStyles} />
            <Macro label="Confianza" value={confidenceLabel(result.confidence)} themeStyles={themeStyles} />
          </View>
          {result.detectedFoods.length > 0 && (
            <View style={styles.foodList}>
              {result.detectedFoods.map((food, index) => (
                <View key={`${food.name}-${index}`} style={[styles.foodRow, themeStyles.foodRow]}>
                  {swapIndex === index ? (
                    <View style={styles.swapEditor}>
                      <TextInput
                        autoFocus
                        onChangeText={setSwapName}
                        placeholder="Nombre correcto"
                        placeholderTextColor={theme.textQuiet}
                        style={[styles.swapInput, themeStyles.swapInput]}
                        value={swapName}
                      />
                      <AlivePressable
                        onPress={applySwap}
                        overlayColor={theme.pressOverlay}
                        style={[styles.swapApply, themeStyles.swapApply]}
                      >
                        <Text style={[styles.swapApplyText, themeStyles.swapApplyText]}>Aplicar</Text>
                      </AlivePressable>
                    </View>
                  ) : (
                    <>
                      <View style={styles.foodHeader}>
                        <Text style={[styles.foodName, themeStyles.foodName]}>{food.name}</Text>
                        <AlivePressable
                          onPress={() => startSwap(index, food.name)}
                          overlayColor={theme.pressOverlay}
                          style={styles.inlineAction}
                        >
                          <Text style={[styles.swapText, themeStyles.swapText]}>Cambiar</Text>
                        </AlivePressable>
                      </View>
                      <Text style={[styles.foodMeta, themeStyles.foodMeta]}>
                        {Math.round(food.calories)} kcal · {Math.round(food.protein)}p /{" "}
                        {Math.round(food.carbs)}c / {Math.round(food.fat)}f
                      </Text>
                    </>
                  )}
                </View>
              ))}
            </View>
          )}
          <Text style={[styles.reviewNote, themeStyles.reviewNote]}>
            {result.sourceType === "verified"
              ? "Dato verificado por etiqueta. Aún puedes ajustar porción o corregir si el producto no coincide."
              : "Esto es una estimación. Corrige porción, alimento o macros antes de guardar."}
          </Text>
          <AlivePressable
            disabled={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
            overlayColor={theme.pressOverlay}
            style={[
              styles.saveButton,
              themeStyles.saveButton,
              saveMutation.isPending && styles.disabled,
            ]}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator color={theme.background} />
            ) : (
              <Text style={[styles.saveText, themeStyles.saveText]}>Guardar comida corregida</Text>
            )}
          </AlivePressable>
        </View>
      )}
    </ScrollView>
  );
}

function ModeButton({
  active,
  label,
  onPress,
  overlayColor,
  themeStyles,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  overlayColor: string;
  themeStyles: ScannerStyles;
}) {
  return (
    <View style={styles.modeButtonSlot}>
      <AlivePressable
        onPress={onPress}
        overlayColor={overlayColor}
        style={[styles.modeButton, themeStyles.modeButton, active && themeStyles.modeButtonActive]}
      >
        <Text style={[styles.modeButtonText, themeStyles.modeButtonText, active && themeStyles.modeButtonTextActive]}>
          {label}
        </Text>
      </AlivePressable>
    </View>
  );
}

function MacroInput({
  label,
  value,
  onChange,
  theme,
  themeStyles,
}: {
  label: string;
  value: number;
  onChange: (value: string) => void;
  theme: ScannerTheme;
  themeStyles: ScannerStyles;
}) {
  return (
    <View style={styles.editField}>
      <Text style={[styles.editLabel, themeStyles.editLabel]}>{label}</Text>
      <TextInput
        keyboardType="decimal-pad"
        onChangeText={onChange}
        placeholder="0"
        placeholderTextColor={theme.textQuiet}
        style={[styles.editInput, themeStyles.editInput]}
        value={String(Math.round(value))}
      />
    </View>
  );
}

function Macro({
  label,
  themeStyles,
  value,
  unit,
}: {
  label: string;
  themeStyles: ScannerStyles;
  value: number | string;
  unit?: string;
}) {
  return (
    <View style={[styles.macro, themeStyles.macro]}>
      <Text style={[styles.macroLabel, themeStyles.macroLabel]}>{label}</Text>
      <Text style={[styles.macroValue, themeStyles.macroValue]}>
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
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 14,
    padding: 20,
  },
  kicker: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 4,
    marginBottom: 10,
  },
  title: {
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 18,
    marginTop: 10,
  },
  muted: {
    fontSize: 15,
    lineHeight: 22,
  },
  modeRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14,
  },
  modeButtonSlot: {
    flex: 1,
    minWidth: 0,
  },
  modeButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 48,
    justifyContent: "center",
    paddingVertical: 11,
    width: "100%",
  },
  modeButtonText: {
    fontSize: 13,
    fontWeight: "900",
    textAlign: "center",
  },
  cameraCard: {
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  primaryText: {
    fontSize: 15,
    fontWeight: "900",
    lineHeight: 19,
    textAlign: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    width: "100%",
  },
  actionSlot: {
    flex: 1,
    minWidth: 0,
  },
  actionButton: {
    minHeight: 58,
    paddingHorizontal: 10,
    width: "100%",
  },
  galleryButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
  },
  galleryText: {
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 18,
    textAlign: "center",
  },
  scanHintCard: {
    alignItems: "center",
    borderRadius: RADIUS.card,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 58,
    paddingHorizontal: 16,
  },
  scanHint: {
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    textAlign: "center",
  },
  secondaryButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 10,
    minHeight: 52,
    justifyContent: "center",
    paddingVertical: 13,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: "900",
  },
  disabled: {
    opacity: 0.48,
  },
  limitText: {
    fontSize: 12,
    fontWeight: "800",
    marginTop: 10,
  },
  errorCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: 16,
    padding: 16,
  },
  errorText: {
    fontSize: 14,
    fontWeight: "800",
  },
  errorHint: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  resultCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: 18,
    padding: 18,
  },
  recentsCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 12,
    marginTop: 18,
    padding: 18,
  },
  recentRow: {
    alignItems: "center",
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingTop: 12,
  },
  recentCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0,
  },
  relogButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    minWidth: 96,
    paddingHorizontal: 12,
  },
  relogText: {
    fontSize: 12,
    fontWeight: "900",
  },
  resultLabel: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  dishName: {
    fontFamily: "Iowan Old Style",
    fontSize: 24,
    lineHeight: 30,
    marginTop: 10,
  },
  calories: {
    fontFamily: "Courier",
    fontSize: 42,
    fontWeight: "900",
    letterSpacing: -1.6,
    marginTop: 8,
  },
  verifiedText: {
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    marginTop: 8,
  },
  correctionTitle: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.8,
    marginTop: 18,
    textTransform: "uppercase",
  },
  fieldLabel: {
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
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
  mealText: {
    fontSize: 12,
    fontWeight: "900",
  },
  portionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 10,
  },
  portionChip: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  portionText: {
    fontSize: 12,
    fontWeight: "900",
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
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  editInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontFamily: "Courier",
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
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    width: "48%",
  },
  macroLabel: {
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  macroValue: {
    fontFamily: "Courier",
    fontSize: 20,
    fontWeight: "900",
    marginTop: 8,
  },
  foodList: {
    gap: 10,
    marginTop: 16,
  },
  foodRow: {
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
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "800",
    minWidth: 0,
  },
  foodMeta: {
    fontFamily: "Courier",
    fontSize: 13,
    marginTop: 4,
  },
  swapText: {
    fontSize: 12,
    fontWeight: "900",
  },
  inlineAction: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexShrink: 0,
    minHeight: 36,
    justifyContent: "center",
  },
  swapEditor: {
    flexDirection: "row",
    gap: 8,
  },
  swapInput: {
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  swapApply: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  swapApplyText: {
    fontSize: 12,
    fontWeight: "900",
  },
  reviewNote: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 16,
  },
  saveButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 52,
  },
  saveText: {
    fontSize: 15,
    fontWeight: "900",
  },
});

function createScannerStyles(theme: ScannerTheme) {
  return StyleSheet.create({
    centerCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    kicker: {
      color: theme.voice,
    },
    title: {
      color: theme.textPrimary,
    },
    subtitle: {
      color: theme.textQuiet,
    },
    muted: {
      color: theme.textQuiet,
    },
    modeButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    modeButtonActive: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    modeButtonText: {
      color: theme.textSecondary,
    },
    modeButtonTextActive: {
      color: theme.textPrimary,
    },
    cameraCard: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.border,
    },
    primaryButton: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    primaryText: {
      color: theme.textPrimary,
    },
    galleryButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    galleryText: {
      color: theme.textPrimary,
    },
    scanHintCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    scanHint: {
      color: theme.textQuiet,
    },
    secondaryButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    secondaryText: {
      color: theme.textPrimary,
    },
    limitText: {
      color: theme.textQuiet,
    },
    errorCard: {
      backgroundColor: theme.surface,
      borderColor: theme.danger,
    },
    errorText: {
      color: theme.danger,
    },
    errorHint: {
      color: theme.textQuiet,
    },
    resultCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    recentsCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    recentRow: {
      borderTopColor: theme.border,
    },
    relogButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    relogText: {
      color: theme.textPrimary,
    },
    resultLabel: {
      color: theme.textQuiet,
    },
    dishName: {
      color: theme.voice,
    },
    calories: {
      color: theme.textPrimary,
    },
    verifiedText: {
      color: theme.voice,
    },
    correctionTitle: {
      color: theme.voice,
    },
    fieldLabel: {
      color: theme.textQuiet,
    },
    mealChip: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    mealChipActive: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    mealText: {
      color: theme.textSecondary,
    },
    mealTextActive: {
      color: theme.textPrimary,
    },
    portionChip: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    portionChipActive: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    portionText: {
      color: theme.textSecondary,
    },
    portionTextActive: {
      color: theme.textPrimary,
    },
    editLabel: {
      color: theme.textQuiet,
    },
    editInput: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.border,
      color: theme.textPrimary,
    },
    macro: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.border,
    },
    macroLabel: {
      color: theme.textQuiet,
    },
    macroValue: {
      color: theme.textPrimary,
    },
    foodRow: {
      borderTopColor: theme.border,
    },
    foodName: {
      color: theme.textPrimary,
    },
    foodMeta: {
      color: theme.textQuiet,
    },
    swapText: {
      color: theme.voice,
    },
    swapInput: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.border,
      color: theme.textPrimary,
    },
    swapApply: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    swapApplyText: {
      color: theme.textPrimary,
    },
    reviewNote: {
      color: theme.textQuiet,
    },
    saveButton: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    saveText: {
      color: theme.textPrimary,
    },
  });
}
