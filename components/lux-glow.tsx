import React, { useEffect, useMemo, useState } from "react";
import { AccessibilityInfo, StyleProp, StyleSheet, ViewStyle } from "react-native";
import AnimatedGlow, {
  type GlowEvent,
  type PresetConfig,
} from "react-native-animated-glow";

type GlowFrameProps = {
  activeState?: GlowEvent;
  children: React.ReactNode;
  delayIndex?: number;
  radius: number;
  style?: StyleProp<ViewStyle>;
};

const BORDER_COLORS = [
  "rgba(255,249,236,0)",
  "rgba(255,249,236,0)",
  "rgba(255,249,236,0.88)",
  "rgba(255,249,236,0.22)",
  "rgba(255,249,236,0)",
];

export function GlowFrame({
  activeState = "default",
  children,
  delayIndex = 0,
  radius,
  style,
}: GlowFrameProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let alive = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (alive) setReduceMotion(enabled);
    });
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  const preset = useMemo<PresetConfig>(
    () => ({
      states: [
        {
          name: "default",
          preset: {
            animationSpeed: reduceMotion ? 0 : 0.085,
            borderColor: reduceMotion ? "rgba(247,235,218,0.2)" : BORDER_COLORS,
            borderSpeedMultiplier: 1 + delayIndex * 0.08,
            cornerRadius: radius,
            outlineWidth: 1,
            glowLayers: reduceMotion
              ? []
              : [
                  {
                    colors: ["rgba(255,249,236,0.72)", "rgba(201,155,106,0.25)"],
                    coverage: 0.12,
                    glowPlacement: "over",
                    glowSize: [0, 9, 2, 0],
                    opacity: 0.28,
                    relativeOffset: (delayIndex * 0.31) % 1,
                    speedMultiplier: 0.85,
                  },
                  {
                    colors: ["rgba(255,247,233,0.5)", "rgba(255,247,233,0)"],
                    coverage: 0.34,
                    glowPlacement: "inside",
                    glowSize: 16,
                    opacity: 0.13,
                    relativeOffset: 0.78,
                    speedMultiplier: 0.18,
                  },
                ],
          },
        },
        {
          name: "hover",
          preset: {
            glowLayers: [{ glowSize: [1, 14, 3, 0], opacity: 0.42 }],
          },
          transition: 260,
        },
        {
          name: "press",
          preset: {
            borderColor: [
              "rgba(255,249,236,0.12)",
              "rgba(255,249,236,0.95)",
              "rgba(201,155,106,0.5)",
              "rgba(255,249,236,0.12)",
            ],
            glowLayers: [
              { glowSize: [4, 22, 8, 2], opacity: 0.58 },
              { glowSize: 22, opacity: 0.24 },
            ],
          },
          transition: 120,
        },
      ],
    }),
    [delayIndex, radius, reduceMotion],
  );

  return (
    <AnimatedGlow
      activeState={reduceMotion ? "default" : activeState}
      preset={preset}
      style={[styles.frame, style]}
      wrapperStyle={styles.wrapper}
    >
      {children}
    </AnimatedGlow>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "visible",
  },
  wrapper: {
    backgroundColor: "transparent",
    overflow: "hidden",
  },
});
