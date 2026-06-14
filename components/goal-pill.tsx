import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import type { UserContextData } from "../contexts/user-context";
import { GlassSurface } from "./glass-primitives";

type GoalPillTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type GoalPillLocale = "es" | "en";
type GoalStatus = "green" | "yellow" | "red";

const STORAGE_KEY = "paco.goal-pill.v2.y";
const PILL_WIDTH = 142;
const PILL_HEIGHT = 52;
const PANEL_WIDTH = 286;
const DRAG_THRESHOLD = 8;
const DEFAULT_Y_RATIO = 0.72;

type GoalPillState = {
  alerts: string[];
  detail: string;
  goalLine: string;
  progressPct: number | null;
  status: GoalStatus;
  title: string;
  value: string;
};

function currentLocale(): GoalPillLocale {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

function copy(locale: GoalPillLocale) {
  if (locale === "en") {
    return {
      alerts: "Alerts",
      caloriesLeft: (remaining: number) => `${remaining} kcal left`,
      caloriesOver: (over: number) => `${over} kcal over`,
      covered: "Goal covered",
      dailyGoal: "daily goal",
      goalTypes: {
        gain: "gain",
        lose: "lose",
        maintain: "maintain",
      },
      loading: "Loading",
      loadingDetail: "reading your map",
      noAlerts: "No active alerts.",
      noMap: "No map",
      progress: "Progress",
      proteinShort: (short: number) => `${short} g protein short today`,
      reviewDetail: "tap to review",
      setGoal: "Set your goal",
      setupAlert: "Set a calorie goal so PACO can track the day.",
      setupDetail: "tap to set",
      title: "My goal",
      waterLow: "Dose day with less than 1500 ml water logged.",
      withinLimit: "On track",
      yellowLimit: "Approaching calorie limit.",
    };
  }

  return {
    alerts: "Alertas",
    caloriesLeft: (remaining: number) => `${remaining} kcal quedan`,
    caloriesOver: (over: number) => `${over} kcal arriba`,
    covered: "Meta cubierta",
    dailyGoal: "meta diaria",
    goalTypes: {
      gain: "subir",
      lose: "bajar",
      maintain: "mantener",
    },
    loading: "Cargando",
    loadingDetail: "leyendo tu mapa",
    noAlerts: "Sin alertas activas.",
    noMap: "Sin mapa",
    progress: "Progreso",
    proteinShort: (short: number) => `Faltan ${short} g de proteína hoy`,
    reviewDetail: "toca para revisar",
    setGoal: "Configura tu meta",
    setupAlert: "Configura una meta calórica para que PACO lea el día.",
    setupDetail: "toca para configurar",
    title: "Mi meta",
    waterLow: "Día con dosis y menos de 1500 ml de agua registrada.",
    withinLimit: "En camino",
    yellowLimit: "Te acercas al límite calórico.",
  };
}

function goalTypeLabel(goalType: string | null, strings: ReturnType<typeof copy>) {
  if (goalType === "lose") return strings.goalTypes.lose;
  if (goalType === "maintain") return strings.goalTypes.maintain;
  if (goalType === "gain") return strings.goalTypes.gain;
  return strings.dailyGoal;
}

export function buildGoalPillState(
  data?: UserContextData,
  isLoading = false,
  locale: GoalPillLocale = currentLocale(),
): GoalPillState {
  const strings = copy(locale);

  if (isLoading && !data) {
    return {
      alerts: [],
      detail: strings.loadingDetail,
      goalLine: strings.loadingDetail,
      progressPct: null,
      status: "yellow",
      title: strings.title,
      value: strings.loading,
    };
  }

  if (!data) {
    return {
      alerts: [strings.setupAlert],
      detail: strings.reviewDetail,
      goalLine: strings.reviewDetail,
      progressPct: null,
      status: "yellow",
      title: strings.title,
      value: strings.noMap,
    };
  }

  const target = data.targets.calories;
  const alerts: string[] = [];

  if (target === null || target <= 0) {
    alerts.push(strings.setupAlert);
    return {
      alerts,
      detail: strings.setupDetail,
      goalLine: strings.setGoal,
      progressPct: null,
      status: "yellow",
      title: strings.title,
      value: strings.setGoal,
    };
  }

  const consumed = Math.max(0, Math.round(data.caloriesIn));
  const roundedTarget = Math.round(target);
  const remaining = Math.round(target - consumed);
  const progressPct = Math.min(100, Math.max(0, (consumed / target) * 100));
  const proteinTarget = data.targets.proteinG;
  const proteinShort =
    proteinTarget !== null ? Math.max(0, Math.round(proteinTarget - data.proteinG)) : 0;
  const hydrationLow = data.doseCountToday > 0 && data.waterMl < 1500;
  const closeToLimit = remaining > 0 && remaining <= Math.max(150, target * 0.1);
  let status: GoalStatus = "green";
  let value = strings.caloriesLeft(remaining);
  let detail = `${consumed}/${roundedTarget} kcal · ${goalTypeLabel(data.targets.goalType, strings)}`;

  if (remaining < 0) {
    status = "red";
    value = strings.caloriesOver(Math.abs(remaining));
    detail = `${consumed}/${roundedTarget} kcal`;
    alerts.push(strings.caloriesOver(Math.abs(remaining)));
  } else if (remaining === 0) {
    status = "yellow";
    value = strings.covered;
    alerts.push(strings.yellowLimit);
  } else if (closeToLimit) {
    status = "yellow";
    alerts.push(strings.yellowLimit);
  }

  if (hydrationLow) {
    alerts.push(strings.waterLow);
    if (status === "green") status = "yellow";
  }

  if (proteinShort > 0 && data.proteinG > 0) {
    alerts.push(strings.proteinShort(proteinShort));
    if (status === "green") status = "yellow";
  }

  return {
    alerts,
    detail,
    goalLine: `${strings.progress}: ${consumed}/${roundedTarget} kcal`,
    progressPct,
    status,
    title: strings.title,
    value,
  };
}

function dotColor(status: GoalStatus, theme: GoalPillTheme) {
  if (status === "green") return theme.statusGreen;
  if (status === "yellow") return theme.statusYellow;
  return theme.statusRed;
}

function clamp(value: number, min: number, max: number) {
  "worklet";
  return Math.min(Math.max(value, min), max);
}

export function FloatingGoalPill({
  data,
  isLoading,
  onPressSettings,
  theme,
}: {
  data?: UserContextData;
  isLoading?: boolean;
  onPressSettings: () => void;
  theme: GoalPillTheme;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const [lastY, setLastY] = useState(height * DEFAULT_Y_RATIO);
  const [reduceMotion, setReduceMotion] = useState(false);
  const y = useSharedValue(height * DEFAULT_Y_RATIO);
  const startY = useSharedValue(height * DEFAULT_Y_RATIO);
  const locale = currentLocale();
  const state = buildGoalPillState(data, isLoading, locale);
  const statusColor = dotColor(state.status, theme);
  const maxY = Math.max(insets.top + 20, height - insets.bottom - PILL_HEIGHT - 96);
  const minY = insets.top + 18;
  const stylesForTheme = useMemo(() => createGoalPillStyles(theme), [theme]);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (alive) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => {
      alive = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!alive) return;
        const parsed = stored === null ? Number.NaN : Number(stored);
        const nextY = Number.isFinite(parsed)
          ? clamp(parsed, minY, maxY)
          : clamp(height * DEFAULT_Y_RATIO, minY, maxY);
        y.value = nextY;
        startY.value = nextY;
        setLastY(nextY);
      })
      .catch(() => undefined);

    return () => {
      alive = false;
    };
  }, [height, maxY, minY, startY, y]);

  function persistY(nextY: number) {
    setLastY(nextY);
    void AsyncStorage.setItem(STORAGE_KEY, String(Math.round(nextY))).catch(() => undefined);
  }

  const pan = Gesture.Pan()
    .minDistance(DRAG_THRESHOLD)
    .onBegin(() => {
      startY.value = y.value;
    })
    .onUpdate((event) => {
      y.value = clamp(startY.value + event.translationY, minY, maxY);
    })
    .onEnd(() => {
      const nextY = clamp(y.value, minY, maxY);
      y.value = reduceMotion
        ? nextY
        : withSpring(nextY, { damping: 18, stiffness: 220, mass: 0.72 });
      runOnJS(persistY)(nextY);
    });

  const tap = Gesture.Tap()
    .maxDistance(DRAG_THRESHOLD)
    .onEnd(() => {
      runOnJS(setExpanded)(true);
    });

  const gesture = Gesture.Exclusive(tap, pan);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));
  const opensAbove = lastY > height * 0.5;

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {expanded && (
        <Pressable
          accessibilityLabel={locale === "en" ? "Close goal panel" : "Cerrar panel de meta"}
          onPress={() => setExpanded(false)}
          style={styles.scrim}
        />
      )}
      <GestureDetector gesture={gesture}>
        <Animated.View
          pointerEvents="auto"
          style={[styles.anchor, animatedStyle]}
        >
          <View style={styles.pillRightEdge}>
            <Pressable
              accessibilityHint={
                locale === "en"
                  ? "Double tap to open. Drag vertically to move."
                  : "Toca dos veces para abrir. Arrastra verticalmente para mover."
              }
              accessibilityLabel={`${state.title}: ${state.value}`}
              accessibilityRole="button"
              onAccessibilityTap={() => setExpanded(true)}
              onPress={() => setExpanded(true)}
              style={styles.pillPressable}
            >
              <GlassSurface
                contentStyle={styles.pillContent}
                intensity={54}
                radius={RADIUS.pill}
                style={styles.pill}
                theme={theme}
              >
                <View style={[styles.dot, { backgroundColor: statusColor }]} />
                <View style={styles.copy}>
                  <Text style={[styles.title, stylesForTheme.title]}>{state.title}</Text>
                  <Text numberOfLines={1} style={[styles.value, stylesForTheme.value]}>
                    {state.value}
                  </Text>
                </View>
              </GlassSurface>
            </Pressable>
          </View>
          {expanded && (
            <GlassSurface
              contentStyle={styles.panelContent}
              intensity={62}
              radius={28}
              style={[styles.panel, opensAbove ? styles.panelAbove : styles.panelBelow]}
              theme={theme}
            >
              <Pressable onPress={() => setExpanded(false)} style={styles.handleHitArea}>
                <View style={[styles.handle, stylesForTheme.handle]} />
              </Pressable>
              <View style={styles.panelHeader}>
                <View style={[styles.dotLarge, { backgroundColor: statusColor }]} />
                <View style={styles.panelTitleCopy}>
                  <Text style={[styles.panelTitle, stylesForTheme.panelTitle]}>
                    {state.title}
                  </Text>
                  <Text style={[styles.panelValue, stylesForTheme.panelValue]}>
                    {state.value}
                  </Text>
                </View>
              </View>
              <Text style={[styles.panelDetail, stylesForTheme.panelDetail]}>
                {state.detail}
              </Text>
              {state.progressPct !== null && (
                <View style={[styles.track, stylesForTheme.track]}>
                  <View
                    style={[
                      styles.fill,
                      stylesForTheme.fill,
                      { width: `${state.progressPct}%` },
                    ]}
                  />
                </View>
              )}
              <Text style={[styles.goalLine, stylesForTheme.goalLine]}>
                {state.goalLine}
              </Text>
              <Text style={[styles.alertTitle, stylesForTheme.alertTitle]}>
                {locale === "en" ? "Alerts" : "Alertas"}
              </Text>
              {(state.alerts.length > 0 ? state.alerts : [copy(locale).noAlerts]).map((alert) => (
                <Text key={alert} style={[styles.alert, stylesForTheme.alert]}>
                  {alert}
                </Text>
              ))}
              <Pressable onPress={onPressSettings} style={styles.settingsHitArea}>
                <Text style={[styles.settingsText, stylesForTheme.settingsText]}>
                  {locale === "en" ? "Open goals" : "Abrir metas"}
                </Text>
              </Pressable>
            </GlassSurface>
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    ...StyleSheet.absoluteFillObject,
  },
  anchor: {
    position: "absolute",
    right: 14,
    top: 0,
    width: PANEL_WIDTH,
    zIndex: 30,
  },
  pillRightEdge: {
    alignItems: "flex-end",
  },
  pillPressable: {
    borderRadius: RADIUS.pill,
  },
  pill: {
    minHeight: PILL_HEIGHT,
    width: PILL_WIDTH,
  },
  pillContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minHeight: PILL_HEIGHT,
    paddingHorizontal: 13,
  },
  dot: {
    borderRadius: 999,
    height: 11,
    width: 11,
  },
  copy: {
    flex: 1,
  },
  title: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  value: {
    fontFamily: "Iowan Old Style",
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 19,
  },
  panel: {
    right: 0,
    width: PANEL_WIDTH,
  },
  panelAbove: {
    bottom: PILL_HEIGHT + 10,
    position: "absolute",
  },
  panelBelow: {
    marginTop: 10,
  },
  panelContent: {
    padding: 16,
  },
  handleHitArea: {
    alignItems: "center",
    paddingBottom: 10,
  },
  handle: {
    borderRadius: 999,
    height: 4,
    width: 42,
  },
  panelHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
  },
  dotLarge: {
    borderRadius: 999,
    height: 16,
    width: 16,
  },
  panelTitleCopy: {
    flex: 1,
  },
  panelTitle: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  panelValue: {
    fontFamily: "Iowan Old Style",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 28,
    marginTop: 2,
  },
  panelDetail: {
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    marginTop: 10,
  },
  track: {
    borderRadius: RADIUS.pill,
    height: 6,
    marginTop: 12,
    overflow: "hidden",
  },
  fill: {
    borderRadius: RADIUS.pill,
    height: 6,
  },
  goalLine: {
    fontSize: 12,
    fontWeight: "800",
    marginTop: 10,
  },
  alertTitle: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginTop: 14,
    textTransform: "uppercase",
  },
  alert: {
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    marginTop: 6,
  },
  settingsHitArea: {
    marginTop: 14,
  },
  settingsText: {
    fontSize: 13,
    fontWeight: "900",
    textDecorationLine: "underline",
  },
});

function createGoalPillStyles(theme: GoalPillTheme) {
  return StyleSheet.create({
    title: {
      color: theme.textQuiet,
    },
    value: {
      color: theme.voice,
    },
    handle: {
      backgroundColor: theme.borderStrong,
    },
    panelTitle: {
      color: theme.textQuiet,
    },
    panelValue: {
      color: theme.voice,
    },
    panelDetail: {
      color: theme.textSecondary,
    },
    track: {
      backgroundColor: theme.surfaceStrong,
    },
    fill: {
      backgroundColor: theme.textSecondary,
    },
    goalLine: {
      color: theme.textSecondary,
    },
    alertTitle: {
      color: theme.textQuiet,
    },
    alert: {
      color: theme.textSecondary,
    },
    settingsText: {
      color: theme.textPrimary,
    },
  });
}
