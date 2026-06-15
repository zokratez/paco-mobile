import AsyncStorage from "@react-native-async-storage/async-storage";
import { BlurView } from "expo-blur";
import React, { useEffect, useMemo, useState } from "react";
import {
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
  withTiming,
} from "react-native-reanimated";
import type { GlowEvent } from "react-native-animated-glow";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { UserContextData } from "../contexts/user-context";
import { GlowFrame } from "./lux-glow";

export type GoalStatus = "green" | "amber" | "red";
type GoalPillVariant = "hero" | "slim";

const PILL_STORAGE_KEY = "paco.goal-pill.v3.position";
const BG = "#0D0A09";
const INK = "#E9E1D6";
const MUTED = "#9A8F7E";
const RIM = "rgba(247,235,218,0.18)";
const HERO_GLASS = "rgba(8,6,5,0.50)";
const SLIM_GLASS = "rgba(8,6,5,0.46)";
const STATUS_COLORS = {
  green: "#76A45F",
  amber: "#D49E4C",
  red: "#C25E4C",
} as const;
const STATUS_BG = {
  green: "rgba(118,164,95,0.18)",
  amber: "rgba(212,158,76,0.18)",
  red: "rgba(194,94,76,0.2)",
} as const;
const STATUS_BORDER = {
  green: "rgba(118,164,95,0.55)",
  amber: "rgba(212,158,76,0.55)",
  red: "rgba(194,94,76,0.58)",
} as const;
const STATUS_SHADOW = {
  green: 0.34,
  amber: 0.34,
  red: 0.38,
} as const;
const STATUS_GLYPHS = {
  green: "✓",
  amber: "!",
  red: "↑",
} as const;

export function buildGoalStatus(data?: UserContextData): GoalStatus {
  if (!data) return "amber";

  const calorieTarget = data.targets.calories;
  const proteinTarget = data.targets.proteinG;
  const overCalories = calorieTarget !== null && data.caloriesIn > calorieTarget;
  const nearCalories =
    calorieTarget !== null &&
    data.caloriesIn >= calorieTarget * 0.9 &&
    data.caloriesIn <= calorieTarget;
  const proteinMet = proteinTarget !== null && data.proteinG >= proteinTarget;
  const proteinMissing = proteinTarget !== null && data.proteinG < proteinTarget;
  const doseMissing = data.doseCountToday === 0;

  if (overCalories || doseMissing) return "red";
  if (nearCalories || proteinMissing || calorieTarget === null || proteinTarget === null) {
    return "amber";
  }
  if (!overCalories && proteinMet && data.doseCountToday > 0) return "green";
  return "amber";
}

export function goalProgress(data?: UserContextData) {
  if (!data?.targets.calories || data.targets.calories <= 0) {
    return {
      goal: "Define tu meta",
      percent: 0,
      subline: "Dime el objetivo y leo el mapa.",
      value: "0% · pendiente",
    };
  }

  const remaining = Math.round(data.targets.calories - data.caloriesIn);
  const percent = Math.max(0, Math.min(100, Math.round((data.caloriesIn / data.targets.calories) * 100)));
  const goalType = data.targets.goalType === "gain" ? "Subir masa" : data.targets.goalType === "maintain" ? "Mantener" : "Bajar 8 kg";
  const direction = remaining >= 0 ? "en camino" : "sobre meta";
  return {
    goal: goalType,
    percent,
    subline:
      remaining >= 0
        ? `Quedan ${remaining} kcal · proteína ${Math.round(data.proteinG)} g`
        : `${Math.abs(remaining)} kcal arriba · revisa el cierre`,
    value: `${percent}% · ${direction}`,
  };
}

export function GoalPill({
  data,
  onPress,
  status: forcedStatus,
  variant,
}: {
  data?: UserContextData;
  onPress?: () => void;
  status?: GoalStatus;
  variant: GoalPillVariant;
}) {
  const status = forcedStatus ?? buildGoalStatus(data);
  const progress = goalProgress(data);
  const statusColor = STATUS_COLORS[status];
  const [glowState, setGlowState] = useState<GlowEvent>("default");
  const statusLabel = progress.value.split("·")[1]?.trim() ?? "en camino";
  const isHero = variant === "hero";

  const content = (
    <GlowFrame
      activeState={glowState}
      gleamDurationMs={13000}
      gleamPhase={isHero ? 0 : 3400 / 13000}
      material={isHero ? "hero" : "slim"}
      radius={isHero ? 20 : 16}
      style={isHero ? styles.heroGlow : styles.slimGlow}
    >
      <View
        accessibilityLabel={`Mi meta, ${progress.goal}, ${progress.value}`}
        accessibilityRole="button"
        accessible
        style={[
          styles.shell,
          isHero ? styles.hero : styles.slim,
          {
            borderColor: isHero ? RIM : "rgba(247,235,218,0.2)",
            shadowOffset: { width: 0, height: isHero ? 14 : 12 },
            shadowRadius: isHero ? 34 : 30,
          },
        ]}
      >
        <BlurView intensity={isHero ? 38 : 32} tint="dark" style={StyleSheet.absoluteFill} />
        <View
          pointerEvents="none"
          style={[
            styles.tint,
            { backgroundColor: isHero ? HERO_GLASS : SLIM_GLASS },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.rim,
            {
              borderColor: isHero ? RIM : "rgba(247,235,218,0.2)",
              borderRadius: isHero ? 20 : 16,
            },
          ]}
        />
        <View
          style={[
            styles.statusGlyph,
            {
              backgroundColor: STATUS_BG[status],
              borderColor: STATUS_BORDER[status],
              shadowColor: statusColor,
              shadowOpacity: STATUS_SHADOW[status],
            },
            isHero && styles.statusGlyphHero,
          ]}
        >
          <Text style={[styles.statusGlyphText, { color: statusColor }]}>
            {STATUS_GLYPHS[status]}
          </Text>
        </View>
        <View style={isHero ? styles.copy : styles.slimCopy}>
          <Text style={isHero ? styles.label : styles.slimLabel}>Mi meta</Text>
          <Text numberOfLines={isHero ? 1 : 1} style={isHero ? styles.heroGoal : styles.slimGoal}>
            {progress.goal}
          </Text>
          {isHero && (
            <Text numberOfLines={1} style={styles.subline}>
              {progress.subline}
            </Text>
          )}
        </View>
        {isHero && (
          <View style={styles.heroPct}>
            <Text style={styles.heroPctNumber}>{progress.percent}%</Text>
            <Text numberOfLines={1} style={styles.heroPctCaption}>
              {statusLabel}
            </Text>
          </View>
        )}
      </View>
    </GlowFrame>
  );

  return (
    <DraggableShell
      onInteractionState={setGlowState}
      onTap={onPress}
      variant={variant}
    >
      {content}
    </DraggableShell>
  );
}

function DraggableShell({
  children,
  onInteractionState,
  onTap,
  variant,
}: {
  children: React.ReactNode;
  onInteractionState: (state: GlowEvent) => void;
  onTap?: () => void;
  variant: GoalPillVariant;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isHero = variant === "hero";
  const defaultX = isHero ? 0 : width - 194;
  const defaultY = isHero ? 0 : height * 0.58;
  const translateX = useSharedValue(defaultX);
  const translateY = useSharedValue(defaultY);
  const startX = useSharedValue(defaultX);
  const startY = useSharedValue(defaultY);
  const gestureScale = useSharedValue(1);
  const storageKey = `${PILL_STORAGE_KEY}.${variant}`;

  const bounds = useMemo(() => {
    const pillWidth = isHero ? width - 44 : 188;
    const pillHeight = isHero ? 92 : 48;
    const edge = 10;
    const minX = isHero ? -(width - pillWidth - edge) : edge;
    const maxX = isHero ? width - pillWidth - edge : Math.max(edge, width - pillWidth - edge);
    const minY = isHero ? -(height * 0.26) : insets.top + 12;
    const maxY = isHero
      ? height - insets.bottom - pillHeight - height * 0.32
      : Math.max(insets.top + 12, height - insets.bottom - pillHeight - 18);
    return { maxX, maxY, minX, minY };
  }, [height, insets.bottom, insets.top, isHero, width]);

  const clamp = (x: number, y: number) => {
    return {
      x: Math.min(bounds.maxX, Math.max(bounds.minX, x)),
      y: Math.min(bounds.maxY, Math.max(bounds.minY, y)),
    };
  };

  const persistPosition = (x: number, y: number) => {
    void AsyncStorage.setItem(storageKey, JSON.stringify({ x, y }));
  };

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(storageKey).then((raw) => {
      if (!alive || !raw) return;
      try {
        const parsed = JSON.parse(raw) as { x: number; y: number };
        const next = clamp(parsed.x, parsed.y);
        translateX.value = next.x;
        translateY.value = next.y;
      } catch {
        // Ignore corrupt local position.
      }
    });
    return () => {
      alive = false;
    };
  }, [height, insets.bottom, insets.top, storageKey, translateX, translateY, width]);

  const gesture = useMemo(() => {
    const activate = () => {
      onInteractionState("press");
    };
    const deactivate = () => {
      onInteractionState("default");
    };
    const triggerTap = () => {
      onTap?.();
    };

    const pan = Gesture.Pan()
        .hitSlop(8)
        .minDistance(4)
        .shouldCancelWhenOutside(false)
        .onBegin(() => {
          startX.value = translateX.value;
          startY.value = translateY.value;
          gestureScale.value = withTiming(isHero ? 0.995 : 1.03, { duration: 120 });
          runOnJS(activate)();
        })
        .onUpdate((event) => {
          translateX.value = Math.min(
            bounds.maxX,
            Math.max(bounds.minX, startX.value + event.translationX),
          );
          translateY.value = Math.min(
            bounds.maxY,
            Math.max(bounds.minY, startY.value + event.translationY),
          );
        })
        .onEnd(() => {
          translateX.value = Math.min(bounds.maxX, Math.max(bounds.minX, translateX.value));
          translateY.value = Math.min(bounds.maxY, Math.max(bounds.minY, translateY.value));
          runOnJS(persistPosition)(translateX.value, translateY.value);
        })
        .onFinalize(() => {
          gestureScale.value = withTiming(1, { duration: 160 });
          runOnJS(deactivate)();
        });

    const tap = Gesture.Tap()
      .hitSlop(8)
      .maxDistance(5)
      .onBegin(() => {
        gestureScale.value = withTiming(isHero ? 0.995 : 1.03, { duration: 120 });
        runOnJS(activate)();
      })
      .onEnd((_event, success) => {
        if (success) runOnJS(triggerTap)();
      })
      .onFinalize(() => {
        gestureScale.value = withTiming(1, { duration: 160 });
        runOnJS(deactivate)();
      });

    return Gesture.Exclusive(pan, tap);
  }, [
    bounds.maxX,
    bounds.maxY,
    bounds.minX,
    bounds.minY,
    gestureScale,
    isHero,
    onInteractionState,
    onTap,
    startX,
    startY,
    translateX,
    translateY,
  ]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: gestureScale.value },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View collapsable={false} style={[isHero ? styles.heroDrag : styles.float, animatedStyle]}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  float: {
    left: 0,
    position: "absolute",
    top: 0,
    zIndex: 40,
  },
  heroDrag: {
    zIndex: 10,
  },
  shell: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderColor: RIM,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.5,
  },
  heroGlow: {
    width: "100%",
  },
  slimGlow: {
    width: 188,
  },
  hero: {
    alignSelf: "center",
    borderRadius: 20,
    gap: 15,
    minHeight: 74,
    paddingHorizontal: 22,
    paddingVertical: 14,
    width: "100%",
  },
  slim: {
    borderRadius: 16,
    minHeight: 40,
    paddingLeft: 9,
    paddingRight: 15,
    paddingVertical: 7,
    width: 188,
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
  },
  rim: {
    ...StyleSheet.absoluteFillObject,
    borderColor: RIM,
    borderRadius: 20,
    borderTopColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
  },
  statusGlyph: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    height: 26,
    justifyContent: "center",
    marginRight: 12,
    shadowRadius: 12,
    width: 26,
  },
  statusGlyphHero: {
    height: 44,
    width: 44,
  },
  statusGlyphText: {
    fontSize: 20,
    fontWeight: "900",
  },
  copy: {
    flex: 1,
    minWidth: 0,
  },
  slimCopy: {
    alignItems: "baseline",
    flex: 1,
    flexDirection: "row",
    gap: 8,
    minWidth: 0,
  },
  label: {
    color: MUTED,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2.4,
    textTransform: "uppercase",
  },
  slimLabel: {
    color: MUTED,
    fontSize: 8.5,
    fontWeight: "700",
    letterSpacing: 2,
    textTransform: "uppercase",
  },
  heroGoal: {
    color: INK,
    fontSize: 21,
    fontWeight: "600",
    letterSpacing: -0.4,
    marginTop: 2,
  },
  slimGoal: {
    color: INK,
    fontSize: 13.5,
    fontWeight: "600",
    letterSpacing: -0.2,
    marginTop: 2,
  },
  subline: {
    color: INK,
    fontSize: 12,
    fontWeight: "500",
    marginTop: 3,
  },
  heroPct: {
    alignItems: "flex-end",
    flexShrink: 0,
  },
  heroPctNumber: {
    color: INK,
    fontSize: 26,
    fontWeight: "600",
    letterSpacing: -1,
    lineHeight: 28,
  },
  heroPctCaption: {
    color: MUTED,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 1.5,
    marginTop: 3,
    maxWidth: 74,
    textTransform: "uppercase",
  },
});
