import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { accountDeleteErrorMessage, deletePacoAccount } from "../lib/account-delete";
import { AccountDeleteModal } from "./account-delete-modal";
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
    if (screen === "settings") {
      return (
        <SettingsScreen
          alertsEnabled={fantasmaSettings.alertsEnabled}
          onDeleteAccount={handleOpenDeleteAccount}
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
      <View style={styles.topNav}>
        <Pressable onPress={() => setScreen("today")} style={styles.homeButton}>
          <Text style={styles.homeButtonText}>PACO</Text>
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
      <View style={styles.content}>{content}</View>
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

  return (
    <View style={styles.todayFrame}>
      <ScrollView contentContainerStyle={styles.todayContent}>
        <Text style={styles.kicker}>PACO</Text>
        <Text style={styles.title}>Today</Text>
        <Text style={styles.subtitle}>
          Native Step 2 starts with shared web data: logs written here appear in
          pacopeptide.com too.
        </Text>

        {isLoading && (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={COLORS.brass} />
            <Text style={styles.loadingText}>Loading your signals...</Text>
          </View>
        )}

        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error.message}</Text>
          </View>
        )}

        {data && (
          <>
            {alertsEnabled && (
              <FantasmaObserver
                data={data}
                onPress={(observation) => onOpenFantasma(observation, data)}
              />
            )}
            <View style={styles.grid}>
              <Metric label="Calories in" value={`${Math.round(data.caloriesIn)} kcal`} />
              <Metric label="Protein" value={`${Math.round(data.proteinG)} g`} />
              <Metric label="Water" value={`${Math.round(data.waterMl)} mL`} />
              <Metric
                label="Weight"
                value={data.latestWeightKg === null ? "—" : `${data.latestWeightKg.toFixed(1)} kg`}
              />
              <Metric label="Last dose" value={data.latestDoseName ?? "—"} />
              <Metric
                label="Sleep avg"
                value={data.sleepAvgHours === null ? "—" : `${data.sleepAvgHours.toFixed(1)} h`}
              />
            </View>
            <HealthKitSignals caloriesIn={data.caloriesIn} />
            <MacroTargets data={data} />
          </>
        )}

        <View style={styles.statusCard}>
          <Text style={styles.statusLabel}>Signed in</Text>
          <Text style={styles.statusValue}>{userLabel}</Text>
        </View>

        <Pressable onPress={onSignOut} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Sign out</Text>
        </Pressable>
      </ScrollView>
      <CelebrationMoment
        celebration={celebrationMoment.celebration}
        onDismiss={celebrationMoment.dismiss}
      />
    </View>
  );
}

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
  onToggleAlerts,
}: {
  alertsEnabled: boolean;
  onDeleteAccount: () => void;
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
  todayContent: {
    paddingBottom: 120,
  },
  todayFrame: {
    flex: 1,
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
