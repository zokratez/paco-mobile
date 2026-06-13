import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import {
  ActivityIndicator,
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import { useFantasmaSettings } from "../contexts/fantasma-settings";
import { useSharedUserContext, type UserContextData } from "../contexts/user-context";
import { CoachScreen } from "./coach-screen";
import { FantasmaChatScreen } from "./fantasma-chat-screen";
import { FoodScannerScreen } from "./food-scanner-screen";
import { HealthKitSignals } from "./healthkit-signals";
import {
  DoseLogScreen,
  FoodLogScreen,
  SleepLogScreen,
  SymptomLogScreen,
  WaterLogScreen,
  WeightLogScreen,
} from "./logging-screens";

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

const TODAY = {
  accent: "#d2622e",
  bg: "#fbf3e7",
  border: "#e8cdb8",
  card: "#fff8ef",
  cardStrong: "#f4dfcc",
  muted: "#7a6253",
  text: "#3a2418",
  textSoft: "#5b4131",
} as const;

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { signOut, user } = useAuth();
  const [screen, setScreen] = useState<ScreenKey>("today");
  const [fontsLoaded] = useFonts({
    Pacifico: require("../assets/fonts/Pacifico-Regular.ttf"),
  });
  const [fantasmaSession, setFantasmaSession] = useState<{
    observation: string;
    context: UserContextData;
  } | null>(null);
  const userContext = useSharedUserContext();
  const fantasmaSettings = useFantasmaSettings();

  const onSaved = () => setScreen("today");

  const content = useMemo(() => {
    if (screen === "dose") return <DoseLogScreen onSaved={onSaved} />;
    if (screen === "food") return <FoodLogScreen onSaved={onSaved} />;
    if (screen === "scanner") return <FoodScannerScreen />;
    if (screen === "weight") return <WeightLogScreen onSaved={onSaved} />;
    if (screen === "water") return <WaterLogScreen onSaved={onSaved} />;
    if (screen === "sleep") return <SleepLogScreen onSaved={onSaved} />;
    if (screen === "symptom") return <SymptomLogScreen onSaved={onSaved} />;
    if (screen === "coach") return <CoachScreen />;
    if (screen === "settings") {
      return (
        <SettingsScreen
          alertsEnabled={fantasmaSettings.alertsEnabled}
          data={userContext.data}
          onToggleAlerts={fantasmaSettings.setAlertsEnabled}
          onSignOut={signOut}
          userLabel={user?.email ?? user?.id ?? "Signed in"}
        />
      );
    }
    if (screen === "fantasma" && fantasmaSession) {
      return (
        <FantasmaChatScreen
          context={fantasmaSession.context}
          observation={fantasmaSession.observation}
          onBack={() => setScreen("today")}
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
        onOpenScanner={() => setScreen("scanner")}
        userId={user?.id ?? null}
      />
    );
  }, [
    fantasmaSession,
    fantasmaSettings.alertsEnabled,
    fantasmaSettings.setAlertsEnabled,
    screen,
    signOut,
    user?.email,
    user?.id,
    userContext.data,
    userContext.error,
    userContext.isLoading,
  ]);
  const isTodayShell = screen === "today";

  return (
    <View
      style={[
        styles.wrap,
        isTodayShell && styles.wrapToday,
        { paddingTop: insets.top + (isTodayShell ? 14 : 18) },
      ]}
    >
      <StatusBar style={isTodayShell ? "dark" : "light"} />
      <View style={[styles.topNav, isTodayShell && styles.topNavToday]}>
        <Pressable onPress={() => setScreen("today")} style={styles.homeButton}>
          <Text
            style={[
              styles.homeButtonText,
              isTodayShell && styles.homeButtonTextToday,
              isTodayShell && fontsLoaded && styles.homeButtonPacifico,
            ]}
          >
            {isTodayShell ? "paco" : "PACO"}
          </Text>
        </Pressable>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {logTabs.map((tab) => {
            const active = screen === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setScreen(tab.key)}
                style={[
                  styles.tab,
                  isTodayShell && styles.tabToday,
                  active && styles.tabActive,
                  isTodayShell && active && styles.tabActiveToday,
                ]}
              >
                <Text
                  style={[
                    styles.tabText,
                    isTodayShell && styles.tabTextToday,
                    active && styles.tabTextActive,
                    isTodayShell && active && styles.tabTextActiveToday,
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      <View style={[styles.content, isTodayShell && styles.contentToday]}>
        {content}
      </View>
    </View>
  );
}

function TodayContent({
  alertsEnabled,
  data,
  error,
  isLoading,
  onOpenFantasma,
  onOpenScanner,
  userId,
}: {
  alertsEnabled: boolean;
  data?: UserContextData;
  error: Error | null;
  isLoading: boolean;
  onOpenFantasma: (observation: string, context: UserContextData) => void;
  onOpenScanner: () => void;
  userId: string | null;
}) {
  const celebrationMoment = useCelebrationMoment(data, userId);
  const observation = data ? fantasmaObservationFor(data) : null;

  return (
    <View style={styles.todayFrame}>
      <ScrollView contentContainerStyle={styles.todayContent}>
        <Text style={styles.todayTitle}>Today</Text>

        {isLoading && (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={TODAY.accent} />
            <Text style={styles.loadingText}>Cargando tus señales...</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error.message}</Text>
          </View>
        )}

        {data && (
          <>
            <View style={styles.observationCard}>
              <Text style={styles.todayLine}>
                {observation}
              </Text>
            </View>
            <TodaySummaryStrip data={data} />
          </>
        )}
      </ScrollView>
      <CelebrationMoment
        celebration={celebrationMoment.celebration}
        onDismiss={celebrationMoment.dismiss}
      />
      <View style={styles.bottomActionDock}>
        {alertsEnabled && data && observation && (
          <Pressable
            onPress={() => onOpenFantasma(observation, data)}
            style={({ pressed }) => [styles.floatingPill, pressed && styles.floatingPillPressed]}
          >
            <Text style={styles.floatingPillLabel}>paco</Text>
            <Text style={styles.floatingPillText} numberOfLines={1}>
              {observation}
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={onOpenScanner}
          style={({ pressed }) => [styles.scannerHero, pressed && styles.scannerHeroPressed]}
        >
          <Text style={styles.scannerHeroText}>Escanear comida</Text>
        </Pressable>
      </View>
    </View>
  );
}

function TodaySummaryStrip({ data }: { data: UserContextData }) {
  return (
    <View style={styles.summaryStrip}>
      <SummaryItem label="Calorías" value={`${Math.round(data.caloriesIn)} kcal`} />
      <Text style={styles.summaryDot}>·</Text>
      <SummaryItem label="Proteína" value={`${Math.round(data.proteinG)} g`} />
      <Text style={styles.summaryDot}>·</Text>
      <SummaryItem label="Agua" value={`${Math.round(data.waterMl)} ml`} />
    </View>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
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
  data,
  onToggleAlerts,
  onSignOut,
  userLabel,
}: {
  alertsEnabled: boolean;
  data?: UserContextData;
  onToggleAlerts: (enabled: boolean) => Promise<void>;
  onSignOut: () => void;
  userLabel: string;
}) {
  return (
    <ScrollView contentContainerStyle={styles.settingsContent}>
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

      {data && (
        <>
          <HealthKitSignals caloriesIn={data.caloriesIn} />
          <MacroTargets data={data} />
        </>
      )}

      <View style={styles.statusCard}>
        <Text style={styles.statusLabel}>Sesión</Text>
        <Text style={styles.statusValue}>{userLabel}</Text>
      </View>

      <Pressable onPress={onSignOut} style={styles.secondaryButton}>
        <Text style={styles.secondaryText}>Cerrar sesión</Text>
      </Pressable>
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
    backgroundColor: COLORS.bg,
  },
  wrapToday: {
    backgroundColor: TODAY.bg,
  },
  topNav: {
    borderBottomColor: COLORS.border,
    borderBottomWidth: 1,
    gap: 12,
    paddingBottom: 14,
    paddingHorizontal: 18,
  },
  topNavToday: {
    borderBottomWidth: 0,
    gap: 14,
    paddingBottom: 10,
    paddingHorizontal: 22,
  },
  homeButton: {
    alignSelf: "flex-start",
  },
  homeButtonText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 5,
  },
  homeButtonTextToday: {
    color: TODAY.accent,
    fontSize: 26,
    letterSpacing: 0,
    lineHeight: 34,
    textTransform: "lowercase",
  },
  homeButtonPacifico: {
    fontFamily: "Pacifico",
    fontWeight: "400",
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
  tabToday: {
    borderColor: TODAY.border,
    paddingHorizontal: 15,
  },
  tabActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  tabActiveToday: {
    backgroundColor: TODAY.text,
    borderColor: TODAY.text,
  },
  tabText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  tabTextToday: {
    color: TODAY.textSoft,
  },
  tabTextActive: {
    color: COLORS.bg,
  },
  tabTextActiveToday: {
    color: TODAY.bg,
  },
  content: {
    flex: 1,
    padding: 18,
  },
  contentToday: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 0,
  },
  todayContent: {
    flexGrow: 1,
    justifyContent: "center",
    minHeight: "100%",
    paddingBottom: 190,
    paddingTop: 22,
  },
  todayFrame: {
    flex: 1,
  },
  todayTitle: {
    alignSelf: "center",
    color: TODAY.muted,
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 0.2,
    marginBottom: 20,
  },
  observationCard: {
    alignSelf: "stretch",
    backgroundColor: "rgba(255, 248, 239, 0.5)",
    borderColor: TODAY.border,
    borderRadius: 34,
    borderWidth: 1,
    marginBottom: 34,
    paddingHorizontal: 24,
    paddingVertical: 26,
  },
  todayLine: {
    alignSelf: "center",
    textAlign: "center",
    color: TODAY.text,
    fontFamily: "Iowan Old Style",
    fontSize: 25,
    lineHeight: 34,
    maxWidth: 360,
  },
  summaryStrip: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    justifyContent: "center",
    maxWidth: "100%",
  },
  summaryDot: {
    color: TODAY.border,
    fontSize: 20,
    fontWeight: "900",
    paddingHorizontal: 9,
  },
  summaryItem: {
    alignItems: "center",
    minWidth: 78,
  },
  summaryValue: {
    color: TODAY.text,
    fontSize: 16,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  summaryLabel: {
    color: TODAY.muted,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 4,
    textTransform: "uppercase",
  },
  settingsContent: {
    paddingBottom: 120,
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
    backgroundColor: TODAY.card,
    borderColor: TODAY.border,
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 16,
  },
  loadingText: {
    color: TODAY.muted,
    fontSize: 15,
  },
  errorCard: {
    backgroundColor: TODAY.card,
    borderColor: COLORS.danger,
    borderRadius: 22,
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
    top: 4,
    zIndex: 10,
  },
  celebrationToast: {
    backgroundColor: TODAY.card,
    borderColor: TODAY.accent,
    borderRadius: 20,
    borderWidth: 1,
    shadowColor: TODAY.text,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  celebrationLabel: {
    color: TODAY.accent,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  celebrationLine: {
    color: TODAY.text,
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 19,
    marginTop: 4,
  },
  bottomActionDock: {
    bottom: 22,
    gap: 10,
    left: 22,
    position: "absolute",
    right: 22,
  },
  scannerHero: {
    alignItems: "center",
    backgroundColor: TODAY.accent,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    minHeight: 64,
    paddingHorizontal: 18,
  },
  scannerHeroPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.992 }],
  },
  scannerHeroLabel: {
    color: "rgba(255, 250, 245, 0.78)",
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  scannerHeroText: {
    color: "#fff8ef",
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  statusCard: {
    backgroundColor: TODAY.card,
    borderColor: TODAY.border,
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsCard: {
    backgroundColor: TODAY.card,
    borderColor: TODAY.border,
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsNote: {
    color: TODAY.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  emptyTarget: {
    color: TODAY.text,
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
    color: TODAY.text,
    fontSize: 14,
    fontWeight: "800",
  },
  targetValue: {
    color: TODAY.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  progressTrack: {
    backgroundColor: TODAY.cardStrong,
    borderRadius: RADIUS.pill,
    height: 7,
    overflow: "hidden",
  },
  progressFill: {
    backgroundColor: TODAY.accent,
    borderRadius: RADIUS.pill,
    height: 7,
  },
  targetMeta: {
    color: TODAY.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 14,
    textTransform: "uppercase",
  },
  statusLabel: {
    color: TODAY.muted,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  statusValue: {
    color: TODAY.text,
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
  secondaryButton: {
    alignItems: "center",
    borderColor: TODAY.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 16,
  },
  secondaryText: {
    color: TODAY.text,
    fontSize: 15,
    fontWeight: "800",
  },
  floatingPill: {
    alignSelf: "center",
    backgroundColor: TODAY.card,
    borderColor: TODAY.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowColor: TODAY.text,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
  },
  floatingPillPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  floatingPillLabel: {
    color: TODAY.accent,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  floatingPillText: {
    color: TODAY.textSoft,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 3,
  },
});
