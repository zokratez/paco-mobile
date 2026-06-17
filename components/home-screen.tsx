import AsyncStorage from "@react-native-async-storage/async-storage";
import { BlurView } from "expo-blur";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Image,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import type { GlowEvent } from "react-native-animated-glow";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import { useFantasmaSettings } from "../contexts/fantasma-settings";
import { useSharedUserContext, type UserContextData } from "../contexts/user-context";
import { accountDeleteErrorMessage, deletePacoAccount } from "../lib/account-delete";
import { buildGoalStatus, GoalPill, type GoalStatus } from "./goal-pill";
import { GlowFrame } from "./lux-glow";
import { AccountDeleteModal } from "./account-delete-modal";
import { CoachScreen } from "./coach-screen";
import { FantasmaChatScreen } from "./fantasma-chat-screen";
import { FoodScannerScreen } from "./food-scanner-screen";
import { readHealthKitSignals, requestHealthKitSignals } from "../lib/healthkit";
import {
  DoseLogScreen,
  FoodLogScreen,
  SleepLogScreen,
  SymptomLogScreen,
  WaterLogScreen,
  WeightLogScreen,
} from "./logging-screens";
import { PaywallScreen } from "./paywall-screen";

let celebrationShownThisSession = false;

type ScreenKey =
  | "today"
  | "dose"
  | "food"
  | "scanner"
  | "weight"
  | "water"
  | "sleep"
  | "symptom"
  | "coach"
  | "settings"
  | "paywall"
  | "fantasma";

const logTabs: Array<{ key: ScreenKey; label: string }> = [
  { key: "dose", label: "Dose" },
  { key: "food", label: "Food" },
  { key: "scanner", label: "Scanner" },
  { key: "weight", label: "Weight" },
  { key: "water", label: "Water" },
  { key: "sleep", label: "Sleep" },
  { key: "symptom", label: "Symptom" },
  { key: "coach", label: "Coach" },
  { key: "settings", label: "Ajustes" },
];

function currentPacoLocale(): "es" | "en" {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { signOut, signOutLocal, user } = useAuth();
  const [screen, setScreen] = useState<ScreenKey>("today");
  const [fantasmaSession, setFantasmaSession] = useState<{
    observation: string;
    context: UserContextData;
  } | null>(null);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const userContext = useSharedUserContext();
  const fantasmaSettings = useFantasmaSettings();

  const onSaved = () => setScreen("today");

  const handleOpenDeleteAccount = useCallback(() => {
    setDeleteAccountError(null);
    setIsDeleteAccountOpen(true);
  }, []);

  const handleCancelDeleteAccount = useCallback(() => {
    if (isDeletingAccount) return;
    setDeleteAccountError(null);
    setIsDeleteAccountOpen(false);
  }, [isDeletingAccount]);

  const handleConfirmDeleteAccount = useCallback(async () => {
    setIsDeletingAccount(true);
    setDeleteAccountError(null);
    try {
      await deletePacoAccount();
      setIsDeleteAccountOpen(false);
      setIsDeletingAccount(false);
      await signOutLocal();
      return;
    } catch (error) {
      console.error("[account-delete]", error);
      setDeleteAccountError(accountDeleteErrorMessage(error, currentPacoLocale()));
      setIsDeletingAccount(false);
    }
  }, [signOutLocal]);

  const content = useMemo(() => {
    if (screen === "dose") return <DoseLogScreen onSaved={onSaved} />;
    if (screen === "food") return <FoodLogScreen onSaved={onSaved} />;
    if (screen === "scanner") return <FoodScannerScreen />;
    if (screen === "weight") return <WeightLogScreen onSaved={onSaved} />;
    if (screen === "water") return <WaterLogScreen onSaved={onSaved} />;
    if (screen === "sleep") return <SleepLogScreen onSaved={onSaved} />;
    if (screen === "symptom") return <SymptomLogScreen onSaved={onSaved} />;
    if (screen === "coach") return <CoachScreen />;
    if (screen === "paywall") {
      return <PaywallScreen onBack={() => setScreen("settings")} surface="settings" />;
    }
    if (screen === "settings") {
      return (
        <SettingsScreen
          alertsEnabled={fantasmaSettings.alertsEnabled}
          onDeleteAccount={handleOpenDeleteAccount}
          onOpenPaywall={() => setScreen("paywall")}
          onToggleAlerts={fantasmaSettings.setAlertsEnabled}
        />
      );
    }
    if (screen === "fantasma" && fantasmaSession) {
      return (
        <FantasmaChatScreen
          context={fantasmaSession.context}
          observation={fantasmaSession.observation}
          onBack={() => setScreen("today")}
          onOpenPaywall={() => setScreen("paywall")}
        />
      );
    }
    return (
      <TodayContent
        alertsEnabled={fantasmaSettings.alertsEnabled}
        data={userContext.data}
        error={userContext.error}
        isLoading={userContext.isLoading}
        onOpenFantasma={(observation, context) => {
          setFantasmaSession({ observation, context });
          setScreen("fantasma");
        }}
        onSignOut={signOut}
        userId={user?.id ?? null}
        userLabel={user?.email ?? user?.id ?? "Signed in"}
      />
    );
  }, [
    fantasmaSession,
    fantasmaSettings.alertsEnabled,
    fantasmaSettings.setAlertsEnabled,
    handleOpenDeleteAccount,
    screen,
    signOut,
    user?.email,
    user?.id,
    userContext.data,
    userContext.error,
    userContext.isLoading,
  ]);

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 18 }]}>
      {screen !== "today" && (
        <View style={styles.topNav}>
          <Pressable onPress={() => setScreen("today")} style={styles.homeButton}>
            <Image
              accessibilityLabel="PACO"
              resizeMode="contain"
              source={require("../assets/paco-logo.png")}
              style={styles.logoMark}
            />
          </Pressable>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
            {logTabs.map((tab) => {
              const active = screen === tab.key;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setScreen(tab.key)}
                  style={[styles.tab, active && styles.tabActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
      <View style={styles.content}>{content}</View>
      <GoalPill
        data={userContext.data}
        onPress={() => setScreen("today")}
        variant="slim"
      />
      <AccountDeleteModal
        error={deleteAccountError}
        isDeleting={isDeletingAccount}
        onCancel={handleCancelDeleteAccount}
        onConfirm={handleConfirmDeleteAccount}
        visible={isDeleteAccountOpen}
      />
    </View>
  );
}

function TodayContent({
  alertsEnabled,
  data,
  error,
  isLoading,
  onOpenFantasma,
  onSignOut,
  userId,
  userLabel,
}: {
  alertsEnabled: boolean;
  data?: UserContextData;
  error: Error | null;
  isLoading: boolean;
  onOpenFantasma: (observation: string, context: UserContextData) => void;
  onSignOut: () => void;
  userId: string | null;
  userLabel: string;
}) {
  const celebrationMoment = useCelebrationMoment(data, userId);
  const [healthIntentLine, setHealthIntentLine] = useState<string | null>(null);
  const [healthAccessState, setHealthAccessState] = useState<"idle" | "requested" | "denied">("idle");
  const { data: healthSignals, refetch: refetchHealthSignals } = useQuery({
    queryKey: ["healthkit-signals", "goal-home"],
    queryFn: readHealthKitSignals,
    retry: false,
  });

  const goalStatus = buildGoalStatus(data);
  const dimensions = useMemo(
    () => buildGoalDimensions(data, healthSignals, healthAccessState),
    [data, healthAccessState, healthSignals],
  );

  return (
    <View style={styles.todayFrame}>
      <ScrollView contentContainerStyle={styles.goalHomeContent}>
        <View accessibilityLabel="PACO" accessible style={styles.wordmarkWrap}>
          <View pointerEvents="none" style={styles.wordmarkMask}>
            <Image
              resizeMode="contain"
              source={require("../assets/paco-logo.png")}
              style={styles.wordmarkSlot}
            />
          </View>
          <View pointerEvents="none" style={styles.wordmarkDot} />
        </View>

        {isLoading && (
          <View style={styles.goalLoadingCard}>
            <ActivityIndicator color={COLORS.brass} />
            <Text style={styles.goalLoadingText}>Leyendo tu mapa...</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error.message}</Text>
          </View>
        )}

        {data && (
          <>
            <View style={styles.heroWrap}>
              <GoalPill
                data={data}
                onPress={() => {
                  if (alertsEnabled) onOpenFantasma(fantasmaObservationFor(data), data);
                }}
                status={goalStatus}
                variant="hero"
              />
            </View>
            <DraggableDimensionGrid
              data={data}
              dimensions={dimensions}
              healthIntentLine={healthIntentLine}
              onOpenFantasma={onOpenFantasma}
              onRequestHealthKit={async () => {
                setHealthIntentLine("PACO pide HealthKit para leer pasos y pulso en este mapa.");
                try {
                  const didRequest = await requestHealthKitSignals();
                  if (!didRequest) {
                    setHealthAccessState("denied");
                    setHealthIntentLine("HealthKit no quedó activo. Revisa Salud > PACO y vuelve a tocar Pasos.");
                    return;
                  }
                  setHealthAccessState("requested");
                  setHealthIntentLine("Permiso listo. Releyendo pasos y pulso.");
                  await refetchHealthSignals();
                } catch (requestError) {
                  setHealthAccessState("denied");
                  setHealthIntentLine(
                    requestError instanceof Error
                      ? requestError.message
                      : "No pude abrir HealthKit en este dispositivo.",
                  );
                }
              }}
            />
            <PeriodicosRow />
          </>
        )}
      </ScrollView>
      <CelebrationMoment
        celebration={celebrationMoment.celebration}
        onDismiss={celebrationMoment.dismiss}
      />
    </View>
  );
}

type HealthSignalsLike = Awaited<ReturnType<typeof readHealthKitSignals>>;
type Dimension = {
  accent: string;
  key: string;
  metric: string;
  name: string;
  status: GoalStatus;
  subline: string;
  wide?: boolean;
};

function formatNumber(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("es-MX").format(Math.round(value));
}

function buildGoalDimensions(
  data: UserContextData | undefined,
  health: HealthSignalsLike | undefined,
  healthAccessState: "idle" | "requested" | "denied",
): Dimension[] {
  const proteinTarget = data?.targets.proteinG ?? null;
  const proteinGap =
    data && proteinTarget !== null ? Math.max(0, Math.round(proteinTarget - data.proteinG)) : null;
  const dosePending = Boolean(data && data.doseCountToday === 0);
  const weightDelta = data?.windows.sevenDay.weightDeltaKg ?? null;
  const heart = health?.heartRateBpm ?? null;
  const steps = health?.steps ?? null;
  const hasSteps = steps !== null && steps !== undefined;
  const healthSubline =
    healthAccessState === "denied"
      ? "Activa permiso en Salud > PACO"
      : heart === null
        ? healthAccessState === "requested"
          ? "Sin pulso aún; toca para actualizar"
          : "Toca para activar HealthKit"
        : `Pulso ${Math.round(heart)} lpm`;
  const observation = data ? fantasmaObservationFor(data) : "PACO espera una señal para leer el mapa.";

  return [
    {
      accent: "#C99B6A",
      key: "diet",
      metric:
        proteinGap === null
          ? "Sin meta"
          : proteinGap > 0
            ? `${proteinGap} g`
            : `${Math.round(data?.proteinG ?? 0)} g`,
      name: "Dieta",
      status: proteinGap === null ? "amber" : proteinGap > 0 ? "amber" : "green",
      subline:
        proteinGap === null
          ? "Toca para registrar"
          : proteinGap > 0
            ? `Te faltan ${proteinGap} g de proteína`
            : "Proteína cubierta hoy",
    },
    {
      accent: "#76A45F",
      key: "steps",
      metric: hasSteps ? formatNumber(steps) : "Activa",
      name: "Pasos",
      status: !hasSteps ? "amber" : steps >= 7000 ? "green" : "amber",
      subline: healthSubline,
    },
    {
      accent: "#D49E4C",
      key: "peptides",
      metric: data?.doseTodayName ?? data?.latestDoseName ?? "Pendiente",
      name: "Péptidos",
      status: dosePending ? "red" : "green",
      subline: dosePending ? "Dosis pendiente — verifica tu plan" : `${data?.doseCountToday ?? 0} dosis registrada`,
    },
    {
      accent: "#C25E4C",
      key: "weight",
      metric: data?.latestWeightKg === null || data?.latestWeightKg === undefined ? "Sin dato" : `${data.latestWeightKg.toFixed(1)} kg`,
      name: "Peso",
      status: data?.latestWeightKg === null || data?.latestWeightKg === undefined ? "amber" : "green",
      subline:
        weightDelta === null
          ? "Toca para registrar"
          : `${weightDelta >= 0 ? "+" : "−"}${Math.abs(weightDelta).toFixed(1)} kg vs hace 7 días`,
    },
    {
      accent: "#C99B6A",
      key: "bukowski",
      metric: `${data?.streaks.doseDays7 ?? 0}/${data?.streaks.foodDays7 ?? 0}/${data?.sleepAvgHours === null || data?.sleepAvgHours === undefined ? 0 : Math.round(data.sleepAvgHours)}`,
      name: "Bukowski",
      status: "amber",
      subline: observation,
      wide: true,
    },
  ];
}

const TILE_ORDER_KEY = "paco.goal-home.tile-order";

function DraggableDimensionGrid({
  data,
  dimensions,
  healthIntentLine,
  onOpenFantasma,
  onRequestHealthKit,
}: {
  data: UserContextData;
  dimensions: Dimension[];
  healthIntentLine: string | null;
  onOpenFantasma: (observation: string, context: UserContextData) => void;
  onRequestHealthKit: () => Promise<void>;
}) {
  const [order, setOrder] = useState<string[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(TILE_ORDER_KEY).then((raw) => {
      if (!alive || !raw) return;
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setOrder(parsed.filter((item): item is string => typeof item === "string"));
      } catch {
        // Ignore corrupt local order.
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  const ordered = useMemo(() => {
    const byKey = new Map(dimensions.map((item) => [item.key, item]));
    return [
      ...order.map((key) => byKey.get(key)).filter((item): item is Dimension => Boolean(item)),
      ...dimensions.filter((item) => !order.includes(item.key)),
    ];
  }, [dimensions, order]);

  const persistOrder = (next: string[]) => {
    setOrder(next);
    void AsyncStorage.setItem(TILE_ORDER_KEY, JSON.stringify(next));
  };

  function moveByDelta(key: string, dx: number, dy: number) {
    const keys = ordered.map((item) => item.key);
    const currentIndex = keys.indexOf(key);
    if (currentIndex < 0) return;
    const columnShift = Math.abs(dx) > 74 ? (dx > 0 ? 1 : -1) : 0;
    const rowShift = Math.abs(dy) > 74 ? (dy > 0 ? 2 : -2) : 0;
    const nextIndex = Math.max(0, Math.min(keys.length - 1, currentIndex + columnShift + rowShift));
    if (nextIndex === currentIndex) return;
    const next = [...keys];
    const [removed] = next.splice(currentIndex, 1);
    next.splice(nextIndex, 0, removed);
    persistOrder(next);
  }

  return (
    <>
      {healthIntentLine && (
        <Text accessibilityLiveRegion="polite" style={styles.healthIntentLine}>
          {healthIntentLine}
        </Text>
      )}
      <View style={styles.dimensionGrid}>
        {ordered.map((dimension, index) => (
          <DimensionTile
            data={data}
            dimension={dimension}
            index={index}
            isDragging={dragging === dimension.key}
            key={dimension.key}
            onDragEnd={moveByDelta}
            onOpenFantasma={onOpenFantasma}
            onRequestHealthKit={onRequestHealthKit}
            onStartDrag={setDragging}
          />
        ))}
      </View>
    </>
  );
}

function DimensionTile({
  data,
  dimension,
  index,
  isDragging,
  onDragEnd,
  onOpenFantasma,
  onRequestHealthKit,
  onStartDrag,
}: {
  data: UserContextData;
  dimension: Dimension;
  index: number;
  isDragging: boolean;
  onDragEnd: (key: string, dx: number, dy: number) => void;
  onOpenFantasma: (observation: string, context: UserContextData) => void;
  onRequestHealthKit: () => Promise<void>;
  onStartDrag: (key: string | null) => void;
}) {
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const [glowState, setGlowState] = useState<GlowEvent>("default");
  const gleamSchedule = TILE_GLEAM_SCHEDULE[dimension.key] ?? TILE_GLEAM_SCHEDULE.bukowski;
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: () => isDragging,
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, gesture) => {
          onDragEnd(dimension.key, gesture.dx, gesture.dy);
          onStartDrag(null);
          Animated.spring(pan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
        },
      }),
    [dimension.key, isDragging, onDragEnd, onStartDrag, pan],
  );

  return (
    <Animated.View
      style={[
        styles.dimensionTileWrap,
        dimension.wide && styles.dimensionTileWide,
        { transform: pan.getTranslateTransform() },
        isDragging && styles.dimensionDragging,
      ]}
      {...responder.panHandlers}
    >
      <GlowFrame
        activeState={glowState}
        gleamDurationMs={gleamSchedule.durationMs}
        gleamPhase={gleamSchedule.phase}
        material="tile"
        radius={15}
        style={styles.dimensionGlowFrame}
      >
        <Pressable
          accessibilityLabel={`${dimension.name}, ${dimension.metric}. ${dimension.subline}`}
          accessibilityRole="button"
          delayLongPress={220}
          onHoverIn={() => setGlowState("hover")}
          onHoverOut={() => setGlowState("default")}
          onLongPress={() => onStartDrag(dimension.key)}
          onPress={() => {
            if (dimension.key === "steps") {
              void onRequestHealthKit();
              return;
            }
            if (dimension.key === "bukowski") onOpenFantasma(dimension.subline, data);
          }}
          onPressIn={() => setGlowState("press")}
          onPressOut={() => setGlowState("default")}
          style={({ pressed }) => [styles.dimensionTile, pressed && styles.dimensionTilePressed]}
        >
          <BlurView intensity={30} tint="dark" style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" style={styles.dimensionTileFill} />
          <View pointerEvents="none" style={styles.dimensionTileRim} />
          <View style={styles.dimensionTop}>
            <Text style={styles.dimensionName}>{dimension.name}</Text>
            <View
              style={[
                styles.dimensionDot,
                {
                  backgroundColor: STATUS_COLORS_FOR_TILE[dimension.status],
                  shadowColor: STATUS_COLORS_FOR_TILE[dimension.status],
                },
              ]}
            />
          </View>
          <Text numberOfLines={1} style={styles.dimensionMetric}>
            {dimension.metric}
          </Text>
          <Text numberOfLines={dimension.wide ? 2 : 2} style={styles.dimensionSubline}>
            {dimension.subline}
          </Text>
        </Pressable>
      </GlowFrame>
    </Animated.View>
  );
}

function PeriodicosRow() {
  const items = [
    { date: "hoy", title: "Retatrutida: titulación lenta, por qué importa" },
    { date: "ayer", title: "Proteína y GLP-1: cuánto es suficiente" },
    { date: "2 d", title: "Sueño y pérdida de grasa: la conexión" },
    { date: "3 d", title: "Cagrilintida explicada en 3 minutos" },
    { date: "4 d", title: "El mito de los 10 000 pasos" },
  ];

  return (
    <View style={styles.periodicosWrap}>
      <Text style={styles.periodicosLabel}>PERIÓDICOS</Text>
      <View>
        {items.map((item) => (
          <View key={item.title} style={styles.periodicoRow}>
            <Text numberOfLines={2} style={styles.periodicoTitle}>
              {item.title}
            </Text>
            <Text style={styles.periodicoDate}>{item.date}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const STATUS_COLORS_FOR_TILE = {
  green: "#76A45F",
  amber: "#D49E4C",
  red: "#C25E4C",
} as const;

const TILE_GLEAM_SCHEDULE: Record<string, { durationMs: number; phase: number }> = {
  bukowski: { durationMs: 14000, phase: 0.07 },
  diet: { durationMs: 9000, phase: 0.62 },
  peptides: { durationMs: 12000, phase: 0.85 },
  steps: { durationMs: 11000, phase: 0.18 },
  weight: { durationMs: 10000, phase: 0.4 },
};

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function fantasmaObservationFor(data: UserContextData) {
  const proteinTarget = data.targets.proteinG;
  const proteinShort =
    proteinTarget !== null ? Math.max(0, Math.round(proteinTarget - data.proteinG)) : 0;
  const hydrationLow = data.doseCountToday > 0 && data.waterMl < 1500;
  const foodStreak = data.streaks.foodDays7 >= 3;
  const weightLine =
    data.latestWeightKg === null
      ? "Aún no hay peso reciente; cuando lo registres, podré comparar tu mapa."
      : `Tu último peso registrado es ${data.latestWeightKg.toFixed(1)} kg. Lo observo como señal, no diagnóstico.`;

  let body = "Estoy leyendo el mapa de hoy. Registra una señal y te digo qué cambió.";
  if (hydrationLow) {
    body = `Hoy aparece dosis en el mapa. También veo poca agua registrada; la literatura suele cuidar hidratación en estos días. Verifícalo con tu médico.`;
  } else if (proteinShort > 0 && data.proteinG > 0) {
    body = `La literatura suele priorizar proteína en trayectos GLP-1. Te faltan cerca de ${proteinShort} g contra tu meta; verifica tu plan con tu médico.`;
  } else if (foodStreak) {
    body = `Hay comida registrada en ${data.streaks.foodDays7} de los últimos 7 días. Eso ya es una línea, no un punto suelto.`;
  } else {
    body = weightLine;
  }

  return body;
}

type Celebration = {
  body: string;
  key: string;
  title: string;
};

const CELEBRATION_SEEN_PREFIX = "paco.celebrations.seen";

function localDayKey() {
  return new Date().toISOString().slice(0, 10);
}

function celebrationStorageKey(userId: string) {
  return `${CELEBRATION_SEEN_PREFIX}.${userId}`;
}

function parseSeenCelebrations(value: string | null) {
  if (!value) return new Set<string>();
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(parsed.filter((item): item is string => typeof item === "string"));
  } catch {
    return new Set<string>();
  }
}

function buildCelebrations(data: UserContextData): Celebration[] {
  const today = localDayKey();
  const celebrations: Celebration[] = [];

  if (data.streaks.loggingDays7 >= 7) {
    celebrations.push({
      key: "logging-streak-7",
      title: "Semana completa.",
      body: "Siete días con registros. El mapa ya tiene pulso.",
    });
  }

  if (
    data.targets.proteinG !== null &&
    data.targets.proteinG > 0 &&
    data.proteinG >= data.targets.proteinG
  ) {
    celebrations.push({
      key: `protein-target-${today}`,
      title: "Proteína cubierta.",
      body: "Meta de proteína alcanzada hoy. Eso sí cambia el mapa.",
    });
  }

  if (data.waterMl >= 2000) {
    celebrations.push({
      key: `hydration-${today}`,
      title: "Agua cumplida.",
      body: `${Math.round(data.waterMl)} ml registrados. Pequeño rito, buen dato.`,
    });
  }

  if (data.streaks.loggingDays7 >= 3) {
    celebrations.push({
      key: "logging-streak-3",
      title: "Tres días con señales.",
      body: "Ya no es intención suelta; empieza a ser rastro.",
    });
  }

  if (data.latestWeightKg !== null) {
    celebrations.push({
      key: "weight-baseline",
      title: "Peso en el mapa.",
      body: `Línea de base: ${data.latestWeightKg.toFixed(1)} kg. Sin drama, con dato.`,
    });
  }

  if (data.streaks.foodDays7 > 0 || data.caloriesIn > 0) {
    celebrations.push({
      key: "first-food-log",
      title: "Primer plato en el mapa.",
      body: "Ya hay una comida que PACO puede comparar.",
    });
  }

  return celebrations;
}

function useCelebrationMoment(data: UserContextData | undefined, userId: string | null) {
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const dismiss = useCallback(() => setCelebration(null), []);

  useEffect(() => {
    let alive = true;

    async function chooseCelebration() {
      if (!data || !userId || celebrationShownThisSession) {
        setCelebration(null);
        return;
      }

      const candidates = buildCelebrations(data);
      if (candidates.length === 0) {
        setCelebration(null);
        return;
      }

      const storageKey = celebrationStorageKey(userId);
      const seen = parseSeenCelebrations(await AsyncStorage.getItem(storageKey));
      const next = candidates.find((item) => !seen.has(item.key)) ?? null;

      if (!alive) return;
      setCelebration(next);

      if (next) {
        celebrationShownThisSession = true;
        seen.add(next.key);
        await AsyncStorage.setItem(storageKey, JSON.stringify(Array.from(seen).slice(-80)));
      }
    }

    void chooseCelebration().catch(() => {
      if (alive) setCelebration(null);
    });

    return () => {
      alive = false;
    };
  }, [data, userId]);

  return {
    celebration,
    dismiss,
  };
}

function CelebrationMoment({
  celebration,
  onDismiss,
}: {
  celebration: Celebration | null;
  onDismiss: () => void;
}) {
  const opacity = useMemo(() => new Animated.Value(0), []);
  const translateY = useMemo(() => new Animated.Value(-10), []);
  const pan = useMemo(() => new Animated.ValueXY({ x: 0, y: 0 }), []);
  const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearDismissTimer = useCallback(() => {
    if (dismissTimer.current) {
      clearTimeout(dismissTimer.current);
      dismissTimer.current = null;
    }
  }, []);

  const fadeOut = useCallback(() => {
    clearDismissTimer();
    Animated.parallel([
      Animated.timing(opacity, {
        duration: 260,
        toValue: 0,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        duration: 260,
        toValue: -8,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) onDismiss();
    });
  }, [clearDismissTimer, onDismiss, opacity, translateY]);

  const scheduleDismiss = useCallback(
    (delayMs: number) => {
      clearDismissTimer();
      dismissTimer.current = setTimeout(fadeOut, delayMs);
    },
    [clearDismissTimer, fadeOut],
  );
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 14 || Math.abs(gesture.dy) > 14,
        onPanResponderGrant: clearDismissTimer,
        onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, gesture) => {
          const shouldDismiss =
            Math.abs(gesture.dx) > 60 || Math.abs(gesture.dy) > 44;
          if (shouldDismiss) {
            fadeOut();
            return;
          }
          Animated.spring(pan, {
            speed: 18,
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start(() => scheduleDismiss(2500));
        },
        onPanResponderTerminate: () => {
          Animated.spring(pan, {
            speed: 18,
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start(() => scheduleDismiss(2500));
        },
      }),
    [clearDismissTimer, fadeOut, pan, scheduleDismiss],
  );

  useEffect(() => {
    if (!celebration) return;
    opacity.setValue(0);
    translateY.setValue(-10);
    pan.setValue({ x: 0, y: 0 });

    Animated.parallel([
      Animated.timing(opacity, {
        duration: 220,
        toValue: 1,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        duration: 220,
        toValue: 0,
        useNativeDriver: true,
      }),
    ]).start();

    scheduleDismiss(7500);

    return clearDismissTimer;
  }, [celebration, clearDismissTimer, opacity, pan, scheduleDismiss, translateY]);

  if (!celebration) return null;

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.celebrationMoment,
        {
          opacity,
          transform: [{ translateX: pan.x }, { translateY: Animated.add(translateY, pan.y) }],
        },
      ]}
      {...panResponder.panHandlers}
    >
      <Pressable
        onPress={fadeOut}
        onPressIn={clearDismissTimer}
        onPressOut={() => scheduleDismiss(2500)}
        style={styles.celebrationToast}
      >
        <Text style={styles.celebrationLabel}>CONQUISTA</Text>
        <Text style={styles.celebrationLine} numberOfLines={2}>
          {celebration.title} {celebration.body}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function FantasmaObserver({
  data,
  onPress,
}: {
  data: UserContextData;
  onPress: (observation: string) => void;
}) {
  const body = fantasmaObservationFor(data);

  return (
    <Pressable
      onPress={() => onPress(body)}
      style={({ pressed }) => [styles.fantasmaCard, pressed && styles.pressedCard]}
    >
      <Text style={styles.fantasmaLabel}>EL FANTASMA OBSERVA</Text>
      <Text style={styles.fantasmaText}>{body}</Text>
      <Text style={styles.fantasmaHint}>Toca para conversar</Text>
    </Pressable>
  );
}

function SettingsScreen({
  alertsEnabled,
  onDeleteAccount,
  onOpenPaywall,
  onToggleAlerts,
}: {
  alertsEnabled: boolean;
  onDeleteAccount: () => void;
  onOpenPaywall: () => void;
  onToggleAlerts: (enabled: boolean) => Promise<void>;
}) {
  const locale = currentPacoLocale();
  const deleteCopy =
    locale === "en"
      ? {
          body: "Permanently delete your account and account data.",
          title: "Delete account",
        }
      : {
          body: "Elimina permanentemente tu cuenta y los datos de tu cuenta.",
          title: "Eliminar cuenta",
        };

  return (
    <ScrollView contentContainerStyle={styles.todayContent}>
      <Text style={styles.kicker}>PACO</Text>
      <Text style={styles.title}>Ajustes</Text>
      <Text style={styles.subtitle}>
        Controles locales para esta primera versión nativa.
      </Text>

      <View style={styles.statusCard}>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.statusLabel}>Alertas de El Fantasma</Text>
            <Text style={styles.settingBody}>
              Muestra u oculta la tarjeta observadora en Today. Guardado solo en
              este dispositivo.
            </Text>
          </View>
          <Switch
            ios_backgroundColor={COLORS.panelStrong}
            onValueChange={(next) => void onToggleAlerts(next)}
            thumbColor={alertsEnabled ? COLORS.brass : COLORS.textMuted}
            trackColor={{ false: COLORS.panelStrong, true: COLORS.border }}
            value={alertsEnabled}
          />
        </View>
      </View>

      <Pressable
        onPress={onOpenPaywall}
        style={({ pressed }) => [styles.statusCard, styles.proCard, pressed && styles.pressedCard]}
      >
        <Text style={styles.statusLabel}>PACO Pro</Text>
        <Text style={styles.settingBody}>
          Activa Pro para conversaciones completas con El Fantasma y el mapa sin
          límite de prueba.
        </Text>
        <Text style={styles.proAction}>Ver Pro</Text>
      </Pressable>

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>{locale === "en" ? "Account" : "Cuenta"}</Text>
        <Pressable
          onPress={onDeleteAccount}
          style={({ pressed }) => [styles.deleteAccountButton, pressed && styles.pressedCard]}
        >
          <Text style={styles.deleteAccountTitle}>{deleteCopy.title}</Text>
          <Text style={styles.deleteAccountBody}>{deleteCopy.body}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function MacroTargets({ data }: { data: UserContextData }) {
  const hasAnyTarget =
    data.targets.calories !== null ||
    data.targets.proteinG !== null ||
    data.targets.carbsG !== null ||
    data.targets.fatG !== null;

  return (
    <View style={styles.targetsCard}>
      <Text style={styles.statusLabel}>Goal-aware macros</Text>
      <Text style={styles.targetsNote}>
        Native reads the same profile targets web derives from TDEE. It does not
        duplicate the calculator.
      </Text>
      {!hasAnyTarget ? (
        <Text style={styles.emptyTarget}>
          No profile targets yet. Set them in PACO web/onboarding, then native
          will read the same columns.
        </Text>
      ) : (
        <View style={styles.targetRows}>
          <TargetRow label="Calories" current={data.caloriesIn} target={data.targets.calories} unit="kcal" />
          <TargetRow label="Protein" current={data.proteinG} target={data.targets.proteinG} unit="g" />
          <TargetRow label="Carbs" current={data.carbsG} target={data.targets.carbsG} unit="g" />
          <TargetRow label="Fat" current={data.fatG} target={data.targets.fatG} unit="g" />
        </View>
      )}
      {(data.targets.goalType || data.targets.source) && (
        <Text style={styles.targetMeta}>
          {data.targets.goalType ?? "goal"} · {data.targets.source ?? "profile"}
        </Text>
      )}
    </View>
  );
}

function TargetRow({
  label,
  current,
  target,
  unit,
}: {
  label: string;
  current: number;
  target: number | null;
  unit: string;
}) {
  const pct = target && target > 0 ? Math.min(100, (current / target) * 100) : 0;
  return (
    <View style={styles.targetRow}>
      <View style={styles.targetHeader}>
        <Text style={styles.targetLabel}>{label}</Text>
        <Text style={styles.targetValue}>
          {Math.round(current)} {unit}
          {target === null ? "" : ` / ${Math.round(target)} ${unit}`}
        </Text>
      </View>
      {target !== null && (
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${pct}%` }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: "#0D0A09",
  },
  topNav: {
    borderBottomColor: COLORS.border,
    borderBottomWidth: 1,
    gap: 12,
    paddingBottom: 14,
    paddingHorizontal: 18,
  },
  homeButton: {
    alignSelf: "flex-start",
  },
  logoMark: {
    height: 24,
    opacity: 0.92,
    width: 78,
  },
  homeButtonText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 5,
  },
  tabRow: {
    gap: 8,
    paddingRight: 18,
  },
  tab: {
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  tabActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  tabText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  tabTextActive: {
    color: COLORS.bg,
  },
  content: {
    flex: 1,
    padding: 18,
  },
  goalHomeContent: {
    paddingBottom: 90,
    paddingHorizontal: 4,
    paddingTop: 12,
  },
  todayContent: {
    paddingBottom: 120,
  },
  todayFrame: {
    flex: 1,
  },
  heroWrap: {
    marginBottom: 24,
  },
  wordmarkWrap: {
    height: 30,
    marginBottom: 14,
    marginHorizontal: 2,
    position: "relative",
    width: 82,
  },
  wordmarkMask: {
    height: 30,
    overflow: "hidden",
    width: 58,
  },
  wordmarkSlot: {
    height: 30,
    tintColor: "#FFFFFF",
    width: 69,
  },
  wordmarkDot: {
    backgroundColor: "#C99B6A",
    borderRadius: 999,
    height: 7,
    left: 58,
    position: "absolute",
    shadowColor: "#C99B6A",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.45,
    shadowRadius: 5,
    top: 14,
    width: 7,
  },
  goalLoadingCard: {
    alignItems: "center",
    borderColor: "rgba(246, 239, 231, 0.18)",
    borderRadius: 28,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 18,
    padding: 16,
  },
  goalLoadingText: {
    color: "#E9E1D6",
    fontSize: 14,
    fontWeight: "800",
  },
  dimensionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  dimensionTileWrap: {
    width: "48%",
  },
  dimensionGlowFrame: {
    width: "100%",
  },
  dimensionTileWide: {
    width: "100%",
  },
  dimensionDragging: {
    opacity: 0.92,
    zIndex: 20,
  },
  dimensionTile: {
    backgroundColor: "transparent",
    borderRadius: 15,
    borderColor: "rgba(247,235,218,0.13)",
    borderWidth: 1,
    minHeight: 108,
    overflow: "hidden",
    paddingHorizontal: 13,
    paddingVertical: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.5,
    shadowRadius: 34,
  },
  dimensionTileFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000",
  },
  dimensionTileRim: {
    ...StyleSheet.absoluteFillObject,
    borderColor: "rgba(247,235,218,0.13)",
    borderRadius: 15,
    borderTopColor: "rgba(255,255,255,0.05)",
    borderWidth: 1,
  },
  dimensionTilePressed: {
    transform: [{ scale: 0.985 }],
  },
  dimensionTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dimensionName: {
    color: "#9A8F7E",
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  dimensionDot: {
    borderRadius: 999,
    height: 7,
    shadowOpacity: 0.5,
    shadowRadius: 7,
    width: 7,
  },
  dimensionMetric: {
    color: "#E9E1D6",
    fontSize: 13.5,
    fontWeight: "600",
    letterSpacing: -0.2,
    marginTop: 9,
  },
  dimensionSubline: {
    color: "#E9E1D6",
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 14,
    marginTop: 7,
  },
  healthIntentLine: {
    color: "#E9E1D6",
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 17,
    marginBottom: 10,
    marginHorizontal: 3,
  },
  periodicosWrap: {
    marginTop: 24,
  },
  periodicosLabel: {
    color: "#9A8F7E",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 2,
    marginBottom: 11,
    marginLeft: 2,
    textTransform: "uppercase",
  },
  periodicoRow: {
    alignItems: "center",
    borderBottomColor: "rgba(247, 235, 218, 0.07)",
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingHorizontal: 2,
    paddingVertical: 13,
  },
  periodicoTitle: {
    color: "#E9E1D6",
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 17,
  },
  periodicoDate: {
    color: "#9A8F7E",
    fontSize: 10,
    fontWeight: "500",
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 5,
    marginBottom: 12,
  },
  title: {
    color: COLORS.text,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -1.4,
    lineHeight: 44,
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 24,
    marginTop: 12,
  },
  loadingCard: {
    alignItems: "center",
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 16,
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 14,
  },
  errorCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.danger,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 16,
  },
  errorText: {
    color: COLORS.danger,
  },
  fantasmaCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.brass,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  fantasmaLabel: {
    color: COLORS.brass,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2.4,
    textTransform: "uppercase",
  },
  fantasmaText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
    marginTop: 10,
  },
  fantasmaHint: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 12,
    textTransform: "uppercase",
  },
  pressedCard: {
    opacity: 0.9,
    transform: [{ scale: 0.995 }],
  },
  celebrationMoment: {
    left: 0,
    position: "absolute",
    right: 0,
    top: 8,
    zIndex: 10,
  },
  celebrationToast: {
    backgroundColor: COLORS.panelStrong,
    borderColor: COLORS.brass,
    borderRadius: 18,
    borderWidth: 1,
    shadowColor: COLORS.bg,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  celebrationLabel: {
    color: COLORS.brass,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  celebrationLine: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 19,
    marginTop: 4,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginBottom: 18,
  },
  metric: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 22,
    borderWidth: 1,
    minHeight: 104,
    padding: 15,
    width: "48%",
  },
  metricLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  metricValue: {
    color: COLORS.text,
    fontSize: 22,
    fontWeight: "800",
    marginTop: 14,
  },
  statusCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: 24,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsNote: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  emptyTarget: {
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 21,
    marginTop: 14,
  },
  targetRows: {
    gap: 14,
    marginTop: 16,
  },
  targetRow: {
    gap: 8,
  },
  targetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  targetLabel: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: "800",
  },
  targetValue: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: "700",
  },
  progressTrack: {
    backgroundColor: COLORS.panelStrong,
    borderRadius: RADIUS.pill,
    height: 7,
    overflow: "hidden",
  },
  progressFill: {
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    height: 7,
  },
  targetMeta: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 14,
    textTransform: "uppercase",
  },
  statusLabel: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  statusValue: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "700",
    marginTop: 8,
  },
  settingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 16,
    justifyContent: "space-between",
  },
  settingCopy: {
    flex: 1,
  },
  settingBody: {
    color: COLORS.textMuted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  deleteAccountButton: {
    borderColor: COLORS.danger,
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 14,
    padding: 14,
  },
  deleteAccountTitle: {
    color: COLORS.danger,
    fontSize: 15,
    fontWeight: "900",
  },
  deleteAccountBody: {
    color: COLORS.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  proCard: {
    gap: 8,
  },
  proAction: {
    color: COLORS.brass,
    fontSize: 13,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginTop: 8,
    textTransform: "uppercase",
  },
  secondaryButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 16,
  },
  secondaryText: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: "800",
  },
});
