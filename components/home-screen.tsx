import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import {
  ActivityIndicator,
  Animated,
  Linking,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { COLORS, PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import { useAuth } from "../contexts/auth-context";
import { useFantasmaSettings } from "../contexts/fantasma-settings";
import { useSharedUserContext, type UserContextData } from "../contexts/user-context";
import {
  acceptPacoAiConsent,
  currentPacoLocale,
  hasAcceptedPacoAiConsent,
  pacoAiConsentCopy,
  PACO_LEGAL_URLS,
} from "../lib/paco-compliance";
import { accountDeleteErrorMessage, deletePacoAccount } from "../lib/account-delete";
import { AccountDeleteModal } from "./account-delete-modal";
import { BlurredScrollHeader, GlassButton, Tile } from "./glass-primitives";
import { CoachScreen } from "./coach-screen";
import { FantasmaChatScreen } from "./fantasma-chat-screen";
import { FoodScannerScreen } from "./food-scanner-screen";
import { FloatingGoalPill } from "./goal-pill";
import { HealthKitSignals } from "./healthkit-signals";
import {
  DoseLogScreen,
  FoodLogScreen,
  SleepLogScreen,
  SymptomLogScreen,
  WaterLogScreen,
  WeightLogScreen,
} from "./logging-screens";
import { PacoConsentModal } from "./paco-consent-modal";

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

type TodayTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type TodayStyles = ReturnType<typeof createTodayStyles>;

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const colorScheme = useColorScheme();
  const { signOut, signOutLocal, user } = useAuth();
  const [screen, setScreen] = useState<ScreenKey>("today");
  const todayTheme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const todayStyles = useMemo(() => createTodayStyles(todayTheme), [todayTheme]);
  const [fontsLoaded] = useFonts({
    Pacifico: require("../assets/fonts/Pacifico-Regular.ttf"),
  });
  const [fantasmaSession, setFantasmaSession] = useState<{
    observation: string;
    context: UserContextData;
  } | null>(null);
  const [hasAcceptedConsent, setHasAcceptedConsent] = useState(false);
  const [isConsentLoaded, setIsConsentLoaded] = useState(false);
  const [isNoticeOpen, setIsNoticeOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState<string | null>(null);
  const userContext = useSharedUserContext();
  const fantasmaSettings = useFantasmaSettings();

  const onSaved = () => setScreen("today");
  const consentGateVisible = isConsentLoaded && !hasAcceptedConsent;
  const pacoNoticeVisible = hasAcceptedConsent && isNoticeOpen;
  const shouldShowFloatingGoalPill =
    screen !== "scanner" &&
    !consentGateVisible &&
    !pacoNoticeVisible &&
    !isDeleteAccountOpen;

  useEffect(() => {
    let isMounted = true;

    void hasAcceptedPacoAiConsent()
      .then((accepted) => {
        if (isMounted) setHasAcceptedConsent(accepted);
      })
      .catch(() => {
        if (isMounted) setHasAcceptedConsent(false);
      })
      .finally(() => {
        if (isMounted) setIsConsentLoaded(true);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const handleAcceptConsent = useCallback(async () => {
    await acceptPacoAiConsent();
    setHasAcceptedConsent(true);
    setIsNoticeOpen(false);
  }, []);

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
          data={userContext.data}
          onDeleteAccount={handleOpenDeleteAccount}
          onOpenPacoNotice={() => setIsNoticeOpen(true)}
          onToggleAlerts={fantasmaSettings.setAlertsEnabled}
          onSignOut={signOut}
          theme={todayTheme}
          themeStyles={todayStyles}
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
          if (!hasAcceptedConsent) {
            setIsNoticeOpen(true);
            return;
          }
          setFantasmaSession({ observation, context });
          setScreen("fantasma");
        }}
        onOpenScanner={() => setScreen("scanner")}
        theme={todayTheme}
        themeStyles={todayStyles}
        userId={user?.id ?? null}
      />
    );
  }, [
    todayTheme,
    todayStyles,
    fantasmaSession,
    fantasmaSettings.alertsEnabled,
    fantasmaSettings.setAlertsEnabled,
    handleOpenDeleteAccount,
    hasAcceptedConsent,
    screen,
    signOut,
    user?.email,
    user?.id,
    userContext.data,
    userContext.error,
    userContext.isLoading,
  ]);
  const isTodayShell =
    screen === "today" ||
    screen === "fantasma" ||
    screen === "scanner" ||
    screen === "dose" ||
    screen === "food" ||
    screen === "weight" ||
    screen === "water" ||
    screen === "sleep" ||
    screen === "symptom" ||
    screen === "coach" ||
    screen === "settings";

  return (
    <View
      style={[
        styles.wrap,
        isTodayShell && todayStyles.wrapToday,
        { paddingTop: insets.top + (isTodayShell ? 14 : 18) },
      ]}
    >
      <StatusBar style={isTodayShell && colorScheme === "light" ? "dark" : "light"} />
      <BlurredScrollHeader
        style={[styles.topNav, isTodayShell && styles.topNavToday]}
        theme={todayTheme}
      >
        <View style={styles.brandGoalRow}>
          <Pressable onPress={() => setScreen("today")} style={styles.homeButton}>
            <Text
              style={[
                styles.homeButtonText,
                isTodayShell && styles.homeButtonTextToday,
                isTodayShell && todayStyles.homeButtonTextToday,
                isTodayShell && fontsLoaded && styles.homeButtonPacifico,
              ]}
            >
              {isTodayShell ? "paco" : "PACO"}
            </Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {logTabs.map((tab) => {
            const active = screen === tab.key;
            return (
              <GlassButton
                key={tab.key}
                onPress={() => setScreen(tab.key)}
                style={[
                  styles.tab,
                  isTodayShell && todayStyles.tabToday,
                  active && styles.tabActive,
                  isTodayShell && active && todayStyles.tabActiveToday,
                ]}
                theme={todayTheme}
              >
                <Text
                  style={[
                    styles.tabText,
                    isTodayShell && todayStyles.tabTextToday,
                    active && styles.tabTextActive,
                    isTodayShell && active && todayStyles.tabTextActiveToday,
                  ]}
                >
                  {tab.label}
                </Text>
              </GlassButton>
            );
          })}
        </ScrollView>
      </BlurredScrollHeader>
      <View style={[styles.content, isTodayShell && styles.contentToday]}>
        {content}
      </View>
      {shouldShowFloatingGoalPill && (
        <FloatingGoalPill
          data={userContext.data}
          isLoading={userContext.isLoading}
          onPressSettings={() => setScreen("settings")}
          theme={todayTheme}
        />
      )}
      <PacoConsentModal
        onAccept={handleAcceptConsent}
        visible={isConsentLoaded && !hasAcceptedConsent}
      />
      <PacoConsentModal
        onClose={() => setIsNoticeOpen(false)}
        readOnly
        visible={hasAcceptedConsent && isNoticeOpen}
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
  onOpenScanner,
  theme,
  themeStyles,
  userId,
}: {
  alertsEnabled: boolean;
  data?: UserContextData;
  error: Error | null;
  isLoading: boolean;
  onOpenFantasma: (observation: string, context: UserContextData) => void;
  onOpenScanner: () => void;
  theme: TodayTheme;
  themeStyles: TodayStyles;
  userId: string | null;
}) {
  const celebrationMoment = useCelebrationMoment(data, userId);
  const observation = data ? fantasmaObservationFor(data) : null;

  return (
    <View style={styles.todayFrame}>
      <ScrollView contentContainerStyle={styles.todayContent}>
        <Text style={[styles.todayTitle, themeStyles.todayTitle]}>Today</Text>

        {isLoading && (
          <Tile style={[styles.loadingCard, themeStyles.loadingCard]} theme={theme}>
            <ActivityIndicator color={theme.textPrimary} />
            <Text style={[styles.loadingText, themeStyles.loadingText]}>
              Cargando tus señales...
            </Text>
          </Tile>
        )}

        {error && (
          <View style={[styles.errorCard, themeStyles.errorCard]}>
            <Text style={styles.errorText}>{error.message}</Text>
          </View>
        )}

        {data && (
          <>
            <Tile style={[styles.observationCard, themeStyles.observationCard]} theme={theme}>
              <Text style={[styles.todayLine, themeStyles.todayLine]}>
                {observation}
              </Text>
            </Tile>
            <TodaySummaryStrip data={data} themeStyles={themeStyles} />
          </>
        )}
      </ScrollView>
      <CelebrationMoment
        celebration={celebrationMoment.celebration}
        onDismiss={celebrationMoment.dismiss}
        themeStyles={themeStyles}
      />
      <View style={styles.bottomActionDock}>
        {alertsEnabled && data && observation && (
          <GlassButton
            onPress={() => onOpenFantasma(observation, data)}
            style={[
              styles.floatingPill,
              themeStyles.floatingPill,
            ]}
            theme={theme}
          >
            <Text style={[styles.floatingPillLabel, themeStyles.floatingPillLabel]}>
              paco
            </Text>
            <Text style={[styles.floatingPillText, themeStyles.floatingPillText]} numberOfLines={1}>
              {observation}
            </Text>
          </GlassButton>
        )}
        <GlassButton
          onPress={onOpenScanner}
          style={[
            styles.scannerHero,
            themeStyles.scannerHero,
          ]}
          theme={theme}
        >
          <Text style={[styles.scannerHeroText, themeStyles.scannerHeroText]}>
            Escanear comida
          </Text>
        </GlassButton>
      </View>
    </View>
  );
}

function TodaySummaryStrip({
  data,
  themeStyles,
}: {
  data: UserContextData;
  themeStyles: TodayStyles;
}) {
  return (
    <Text style={[styles.summaryLine, themeStyles.summaryLine]}>
      Calorías {Math.round(data.caloriesIn)} · Proteína {Math.round(data.proteinG)} · Agua{" "}
      {Math.round(data.waterMl)}
    </Text>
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
  themeStyles,
}: {
  celebration: Celebration | null;
  onDismiss: () => void;
  themeStyles: TodayStyles;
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
        style={[styles.celebrationToast, themeStyles.celebrationToast]}
      >
        <Text style={[styles.celebrationLabel, themeStyles.celebrationLabel]}>
          CONQUISTA
        </Text>
        <Text style={[styles.celebrationLine, themeStyles.celebrationLine]} numberOfLines={2}>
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
  onDeleteAccount,
  onOpenPacoNotice,
  onToggleAlerts,
  onSignOut,
  theme,
  themeStyles,
  userLabel,
}: {
  alertsEnabled: boolean;
  data?: UserContextData;
  onDeleteAccount: () => void;
  onOpenPacoNotice: () => void;
  onToggleAlerts: (enabled: boolean) => Promise<void>;
  onSignOut: () => void;
  theme: TodayTheme;
  themeStyles: TodayStyles;
  userLabel: string;
}) {
  const locale = currentPacoLocale();
  const legalCopy = pacoAiConsentCopy(locale);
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
  const openPrivacy = () => void Linking.openURL(PACO_LEGAL_URLS.privacy);
  const openTerms = () => void Linking.openURL(PACO_LEGAL_URLS.terms);

  return (
    <ScrollView contentContainerStyle={styles.settingsContent}>
      <Text style={styles.kicker}>PACO</Text>
      <Text style={styles.title}>Ajustes</Text>
      <Text style={styles.subtitle}>
        Controles locales para esta primera versión nativa.
      </Text>

      <Tile style={[styles.statusCard, themeStyles.statusCard]} theme={theme}>
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={[styles.statusLabel, themeStyles.statusLabel]}>
              Alertas de El Fantasma
            </Text>
            <Text style={[styles.settingBody, themeStyles.settingBody]}>
              Muestra u oculta la tarjeta observadora en Today. Guardado solo en
              este dispositivo.
            </Text>
          </View>
          <Switch
            ios_backgroundColor={theme.surfaceStrong}
            onValueChange={(next) => void onToggleAlerts(next)}
            thumbColor={alertsEnabled ? theme.textPrimary : theme.textQuiet}
            trackColor={{ false: theme.surfaceStrong, true: theme.borderStrong }}
            value={alertsEnabled}
          />
        </View>
      </Tile>

      {data && (
        <>
          <HealthKitSignals caloriesIn={data.caloriesIn} />
          <MacroTargets data={data} theme={theme} themeStyles={themeStyles} />
        </>
      )}

      <Tile style={[styles.statusCard, themeStyles.statusCard]} theme={theme}>
        <Text style={[styles.statusLabel, themeStyles.statusLabel]}>Sesión</Text>
        <Text style={[styles.statusValue, themeStyles.statusValue]}>{userLabel}</Text>
      </Tile>

      <Tile style={[styles.statusCard, themeStyles.statusCard]} theme={theme}>
        <Text style={[styles.statusLabel, themeStyles.statusLabel]}>
          {locale === "en" ? "Account" : "Cuenta"}
        </Text>
        <GlassButton
          onPress={onDeleteAccount}
          style={[styles.destructiveLink, themeStyles.destructiveLink]}
          theme={theme}
        >
          <Text style={[styles.destructiveLinkText, themeStyles.destructiveLinkText]}>
            {deleteCopy.title}
          </Text>
          <Text style={[styles.destructiveLinkBody, themeStyles.destructiveLinkBody]}>
            {deleteCopy.body}
          </Text>
        </GlassButton>
      </Tile>

      <Tile style={[styles.statusCard, themeStyles.statusCard]} theme={theme}>
        <Text style={[styles.statusLabel, themeStyles.statusLabel]}>Legal</Text>
        <GlassButton
          onPress={openPrivacy}
          style={[styles.settingsLink, themeStyles.settingsLink]}
          theme={theme}
        >
          <Text style={[styles.settingsLinkText, themeStyles.settingsLinkText]}>
            {legalCopy.privacy}
          </Text>
        </GlassButton>
        <GlassButton
          onPress={openTerms}
          style={[styles.settingsLink, themeStyles.settingsLink]}
          theme={theme}
        >
          <Text style={[styles.settingsLinkText, themeStyles.settingsLinkText]}>
            {legalCopy.terms}
          </Text>
        </GlassButton>
        <GlassButton
          onPress={onOpenPacoNotice}
          style={[styles.settingsLink, themeStyles.settingsLink]}
          theme={theme}
        >
          <Text style={[styles.settingsLinkText, themeStyles.settingsLinkText]}>
            {locale === "en" ? "View PACO notice" : "Ver aviso de PACO"}
          </Text>
        </GlassButton>
      </Tile>

      <GlassButton
        onPress={onSignOut}
        style={[styles.secondaryButton, themeStyles.secondaryButton]}
        theme={theme}
      >
        <Text style={[styles.secondaryText, themeStyles.secondaryText]}>
          Cerrar sesión
        </Text>
      </GlassButton>
    </ScrollView>
  );
}

function MacroTargets({
  data,
  theme,
  themeStyles,
}: {
  data: UserContextData;
  theme: TodayTheme;
  themeStyles: TodayStyles;
}) {
  const hasAnyTarget =
    data.targets.calories !== null ||
    data.targets.proteinG !== null ||
    data.targets.carbsG !== null ||
    data.targets.fatG !== null;

  return (
    <Tile style={[styles.targetsCard, themeStyles.targetsCard]} theme={theme}>
      <Text style={[styles.statusLabel, themeStyles.statusLabel]}>Goal-aware macros</Text>
      <Text style={[styles.targetsNote, themeStyles.targetsNote]}>
        Native reads the same profile targets web derives from TDEE. It does not
        duplicate the calculator.
      </Text>
      {!hasAnyTarget ? (
        <Text style={[styles.emptyTarget, themeStyles.emptyTarget]}>
          No profile targets yet. Set them in PACO web/onboarding, then native
          will read the same columns.
        </Text>
      ) : (
        <View style={styles.targetRows}>
          <TargetRow
            current={data.caloriesIn}
            label="Calories"
            target={data.targets.calories}
            themeStyles={themeStyles}
            unit="kcal"
          />
          <TargetRow
            current={data.proteinG}
            label="Protein"
            target={data.targets.proteinG}
            themeStyles={themeStyles}
            unit="g"
          />
          <TargetRow
            current={data.carbsG}
            label="Carbs"
            target={data.targets.carbsG}
            themeStyles={themeStyles}
            unit="g"
          />
          <TargetRow
            current={data.fatG}
            label="Fat"
            target={data.targets.fatG}
            themeStyles={themeStyles}
            unit="g"
          />
        </View>
      )}
      {(data.targets.goalType || data.targets.source) && (
        <Text style={[styles.targetMeta, themeStyles.targetMeta]}>
          {data.targets.goalType ?? "goal"} · {data.targets.source ?? "profile"}
        </Text>
      )}
    </Tile>
  );
}

function TargetRow({
  label,
  current,
  target,
  themeStyles,
  unit,
}: {
  label: string;
  current: number;
  target: number | null;
  themeStyles: TodayStyles;
  unit: string;
}) {
  const pct = target && target > 0 ? Math.min(100, (current / target) * 100) : 0;
  return (
    <View style={styles.targetRow}>
      <View style={styles.targetHeader}>
        <Text style={[styles.targetLabel, themeStyles.targetLabel]}>{label}</Text>
        <Text style={[styles.targetValue, themeStyles.targetValue]}>
          {Math.round(current)} {unit}
          {target === null ? "" : ` / ${Math.round(target)} ${unit}`}
        </Text>
      </View>
      {target !== null && (
        <View style={[styles.progressTrack, themeStyles.progressTrack]}>
          <View style={[styles.progressFill, themeStyles.progressFill, { width: `${pct}%` }]} />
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
  brandGoalRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    minHeight: 58,
  },
  homeButton: {
    alignSelf: "flex-start",
    flexShrink: 0,
    paddingTop: 8,
  },
  homeButtonText: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 5,
  },
  homeButtonTextToday: {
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
    paddingHorizontal: 15,
  },
  tabActive: {
    backgroundColor: COLORS.brass,
    borderColor: COLORS.brass,
  },
  tabActiveToday: {
  },
  tabText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: "800",
  },
  tabTextToday: {
  },
  tabTextActive: {
    color: COLORS.bg,
  },
  tabTextActiveToday: {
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
    fontSize: 17,
    fontWeight: "900",
    letterSpacing: 0.2,
    marginBottom: 20,
  },
  observationCard: {
    alignSelf: "stretch",
    borderRadius: 34,
    borderWidth: 1,
    marginBottom: 34,
    paddingHorizontal: 24,
    paddingVertical: 26,
  },
  todayLine: {
    alignSelf: "center",
    textAlign: "center",
    fontFamily: "Iowan Old Style",
    fontSize: 25,
    lineHeight: 34,
    maxWidth: 360,
  },
  summaryLine: {
    alignSelf: "center",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.1,
    lineHeight: 18,
    textAlign: "center",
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
    borderRadius: 22,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
    padding: 16,
  },
  loadingText: {
    fontSize: 15,
  },
  errorCard: {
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
    borderRadius: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  celebrationLabel: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  celebrationLine: {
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
    borderWidth: 1,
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
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  scannerHeroText: {
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  statusCard: {
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsCard: {
    borderRadius: 22,
    borderWidth: 1,
    marginBottom: 14,
    padding: 18,
  },
  targetsNote: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  emptyTarget: {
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
    fontSize: 14,
    fontWeight: "800",
  },
  targetValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  progressTrack: {
    borderRadius: RADIUS.pill,
    height: 7,
    overflow: "hidden",
  },
  progressFill: {
    borderRadius: RADIUS.pill,
    height: 7,
  },
  targetMeta: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: 14,
    textTransform: "uppercase",
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  statusValue: {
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
  settingsLink: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 10,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  settingsLinkText: {
    fontSize: 14,
    fontWeight: "900",
  },
  destructiveLink: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    marginTop: 12,
    padding: 14,
  },
  destructiveLinkText: {
    fontSize: 15,
    fontWeight: "900",
  },
  destructiveLinkBody: {
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 19,
    marginTop: 6,
  },
  secondaryButton: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    marginTop: 8,
    paddingVertical: 16,
  },
  secondaryText: {
    fontSize: 15,
    fontWeight: "800",
  },
  floatingPill: {
    alignSelf: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 50,
    paddingHorizontal: 16,
    paddingVertical: 9,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
  },
  floatingPillPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  floatingPillLabel: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  floatingPillText: {
    fontSize: 13,
    fontWeight: "700",
    marginTop: 3,
  },
});

function createTodayStyles(theme: TodayTheme) {
  return StyleSheet.create({
    wrapToday: {
      backgroundColor: theme.background,
    },
    homeButtonTextToday: {
      color: theme.textPrimary,
    },
    tabToday: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    tabActiveToday: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    tabTextToday: {
      color: theme.textSecondary,
    },
    tabTextActiveToday: {
      color: theme.textPrimary,
    },
    todayTitle: {
      color: theme.textQuiet,
    },
    observationCard: {
      backgroundColor: theme.observationFill,
      borderColor: theme.border,
    },
    todayLine: {
      color: theme.voice,
    },
    summaryLine: {
      color: theme.quietLine,
    },
    loadingCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    loadingText: {
      color: theme.textQuiet,
    },
    errorCard: {
      backgroundColor: theme.surface,
    },
    celebrationToast: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
      shadowColor: theme.textPrimary,
    },
    celebrationLabel: {
      color: theme.textSecondary,
    },
    celebrationLine: {
      color: theme.textPrimary,
    },
    scannerHero: {
      backgroundColor: theme.pill,
      borderColor: theme.borderStrong,
    },
    scannerHeroText: {
      color: theme.textPrimary,
    },
    statusCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    targetsCard: {
      backgroundColor: theme.surface,
      borderColor: theme.border,
    },
    targetsNote: {
      color: theme.textQuiet,
    },
    emptyTarget: {
      color: theme.textPrimary,
    },
    targetLabel: {
      color: theme.textPrimary,
    },
    targetValue: {
      color: theme.textQuiet,
    },
    progressTrack: {
      backgroundColor: theme.surfaceStrong,
    },
    progressFill: {
      backgroundColor: theme.textPrimary,
    },
    targetMeta: {
      color: theme.textQuiet,
    },
    statusLabel: {
      color: theme.textQuiet,
    },
    statusValue: {
      color: theme.textPrimary,
    },
    settingBody: {
      color: theme.textQuiet,
    },
    settingsLink: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    settingsLinkText: {
      color: theme.textPrimary,
    },
    destructiveLink: {
      backgroundColor: theme.pill,
      borderColor: theme.danger,
    },
    destructiveLinkText: {
      color: theme.danger,
    },
    destructiveLinkBody: {
      color: theme.textQuiet,
    },
    secondaryButton: {
      borderColor: theme.border,
    },
    secondaryText: {
      color: theme.textPrimary,
    },
    floatingPill: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
      shadowColor: theme.textPrimary,
    },
    floatingPillLabel: {
      color: theme.textPrimary,
    },
    floatingPillText: {
      color: theme.textSecondary,
    },
  });
}
