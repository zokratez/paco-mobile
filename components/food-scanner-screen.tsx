import { CameraView, useCameraPermissions } from "expo-camera";
import React, { useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import {
  assertCanUseFreeFoodScan,
  createConfiguredFoodVisionProvider,
  type FoodScanImage,
  type FoodVisionResult,
  getFoodScanUsage,
  recordFoodScanUsage,
} from "../lib/food-scanner";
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

export function FoodScannerScreen() {
  const cameraRef = useRef<CameraView | null>(null);
  const { user } = useAuth();
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<FoodVisionResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  const accessQuery = useQuery({
    queryKey: ["food-scanner-access", user?.id],
    queryFn: () => loadScannerAccess(user!.id),
    enabled: Boolean(user?.id),
  });

  const provider = useMemo(() => {
    try {
      return createConfiguredFoodVisionProvider();
    } catch (error) {
      return error instanceof Error ? error : new Error("Scanner provider failed to initialize.");
    }
  }, []);

  const canAnalyze = Boolean(user?.id && !(provider instanceof Error));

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

    setMessage(null);
    setResult(null);
    setIsAnalyzing(true);

    try {
      const access = accessQuery.data ?? (await loadScannerAccess(user.id));
      if (!access.isPro) {
        await assertCanUseFreeFoodScan(user.id);
      }

      const photo = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.68,
        skipProcessing: false,
      });

      if (!photo?.uri || !photo.base64) {
        throw new Error("No se pudo capturar la foto.");
      }

      const nextImage: FoodScanImage = {
        uri: photo.uri,
        base64: photo.base64,
        height: photo.height,
        mimeType: "image/jpeg",
        width: photo.width,
      };

      const estimate = await provider.analyzePhoto(nextImage);
      setResult(estimate);
      if (!access.isPro) {
        await recordFoodScanUsage(user.id);
        await accessQuery.refetch();
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo analizar la comida.");
    } finally {
      setIsAnalyzing(false);
    }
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
        Captura una comida, estima macros y revisa antes de guardar. La
        corrección rápida viene en la siguiente pieza.
      </Text>

      <View style={styles.cameraCard}>
        <CameraView ref={cameraRef} facing="back" style={styles.camera} />
      </View>

      <Pressable
        disabled={isAnalyzing || !canAnalyze}
        onPress={captureAndAnalyze}
        style={({ pressed }) => [
          styles.primaryButton,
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

      {result && (
        <View style={styles.resultCard}>
          <Text style={styles.resultLabel}>Estimado</Text>
          <Text style={styles.calories}>{Math.round(result.calories)} kcal</Text>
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
                  <Text style={styles.foodName}>{food.name}</Text>
                  <Text style={styles.foodMeta}>
                    {Math.round(food.calories)} kcal · {Math.round(food.protein)}p /{" "}
                    {Math.round(food.carbs)}c / {Math.round(food.fat)}f
                  </Text>
                </View>
              ))}
            </View>
          )}
          <Text style={styles.reviewNote}>
            Esto es una estimación. En la próxima pieza podrás corregir porción,
            cambiar alimento o editar macros antes de guardar.
          </Text>
        </View>
      )}
    </ScrollView>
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
  cameraCard: {
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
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
  reviewNote: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 16,
  },
});
