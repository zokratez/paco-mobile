import AsyncStorage from "@react-native-async-storage/async-storage";
import { BlurView } from "expo-blur";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import type { GlowEvent } from "react-native-animated-glow";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { UserContextData } from "../contexts/user-context";
import { GlowFrame } from "./lux-glow";

export type GoalStatus = "green" | "amber" | "red";
type GoalPillVariant = "hero" | "slim";

const PILL_STORAGE_KEY = "paco.goal-pill.v3.position";
const BG = "#0D0A09";
const INK = "#F6EFE7";
const MUTED = "#A99685";
const RIM = "rgba(255, 244, 230, 0.34)";
const GLASS = "rgba(8, 6, 5, 0.46)";
const STATUS_COLORS = {
  green: "#70D982",
  amber: "#E3A74E",
  red: "#FF6F6F",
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
      delayIndex={isHero ? 0 : 3}
      radius={isHero ? 20 : 16}
      style={isHero ? styles.heroGlow : styles.slimGlow}
    >
      <Pressable
        onHoverIn={() => setGlowState("hover")}
        onHoverOut={() => setGlowState("default")}
        onPress={onPress}
        onPressIn={() => setGlowState("press")}
        onPressOut={() => setGlowState("default")}
        style={({ pressed }) => [
          styles.shell,
          isHero ? styles.hero : styles.slim,
          pressed && styles.pressed,
        ]}
      >
        <BlurView intensity={isHero ? 38 : 34} tint="dark" style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={styles.tint} />
        <View pointerEvents="none" style={styles.rim} />
        <View
          style={[
            styles.statusGlyph,
            {
              borderColor: status === "green" ? "rgba(255, 244, 230, 0.28)" : statusColor,
              shadowColor: statusColor,
              shadowOpacity: status === "green" ? 0.12 : 0.68,
            },
            isHero && styles.statusGlyphHero,
          ]}
        >
          <Text style={[styles.statusGlyphText, { color: status === "green" ? MUTED : statusColor }]}>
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
      </Pressable>
    </GlowFrame>
  );

  if (isHero) return content;

  return <DraggableShell>{content}</DraggableShell>;
}

function DraggableShell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const pan = useRef(new Animated.ValueXY({ x: width - 194, y: height * 0.58 })).current;
  const last = useRef({ x: width - 194, y: height * 0.58 });

  const clamp = (x: number, y: number) => {
    const pillWidth = 178;
    const pillHeight = 66;
    const minX = 10;
    const maxX = Math.max(minX, width - pillWidth - 10);
    const minY = insets.top + 12;
    const maxY = Math.max(minY, height - insets.bottom - pillHeight - 18);
    return {
      x: Math.min(maxX, Math.max(minX, x)),
      y: Math.min(maxY, Math.max(minY, y)),
    };
  };

  useEffect(() => {
    let alive = true;
    void AsyncStorage.getItem(PILL_STORAGE_KEY).then((raw) => {
      if (!alive || !raw) return;
      try {
        const parsed = JSON.parse(raw) as { x: number; y: number };
        const next = clamp(parsed.x, parsed.y);
        last.current = next;
        pan.setValue(next);
      } catch {
        // Ignore corrupt local position.
      }
    });
    return () => {
      alive = false;
    };
  }, [height, insets.bottom, insets.top, pan, width]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
        onPanResponderMove: (_, gesture) => {
          const next = clamp(last.current.x + gesture.dx, last.current.y + gesture.dy);
          pan.setValue(next);
        },
        onPanResponderRelease: (_, gesture) => {
          const next = clamp(last.current.x + gesture.dx, last.current.y + gesture.dy);
          last.current = next;
          pan.setValue(next);
          void AsyncStorage.setItem(PILL_STORAGE_KEY, JSON.stringify(next));
        },
      }),
    [height, insets.bottom, insets.top, pan, width],
  );

  return (
    <Animated.View style={[styles.float, { transform: pan.getTranslateTransform() }]} {...responder.panHandlers}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  float: {
    left: 0,
    position: "absolute",
    top: 0,
    zIndex: 40,
  },
  shell: {
    alignItems: "center",
    backgroundColor: GLASS,
    borderColor: RIM,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: "row",
    overflow: "hidden",
    shadowColor: "#F4DEC6",
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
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
  pressed: {
    opacity: 0.93,
    shadowOpacity: 0.28,
    transform: [{ scale: 0.975 }],
  },
  tint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 255, 255, 0.055)",
  },
  rim: {
    ...StyleSheet.absoluteFillObject,
    borderColor: "rgba(255, 244, 230, 0.42)",
    borderRadius: 20,
    borderTopColor: "rgba(255, 255, 255, 0.72)",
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
    color: MUTED,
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
