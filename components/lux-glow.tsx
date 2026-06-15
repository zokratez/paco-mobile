import {
  Canvas,
  Group,
  RadialGradient,
  RoundedRect,
  SweepGradient,
  vec,
} from "@shopify/react-native-skia";
import React, { useEffect, useMemo, useState } from "react";
import {
  AccessibilityInfo,
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  ViewStyle,
} from "react-native";
import type { GlowEvent } from "react-native-animated-glow";
import Animated, {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

type GlowMaterial = "hero" | "slim" | "tile";

type GlowFrameProps = {
  activeState?: GlowEvent;
  children: React.ReactNode;
  gleamDurationMs?: number;
  gleamPhase?: number;
  material?: GlowMaterial;
  radius: number;
  style?: StyleProp<ViewStyle>;
};

const MATERIALS = {
  hero: {
    border: "rgba(247,235,218,0.18)",
    gleamDurationMs: 13000,
    gleamPhase: 0,
    highlightColor: "rgba(255,247,233,0.06)",
    highlightOpacity: 0.6,
    highlightPressOpacity: 1,
    highlightRMultiplier: 0.9,
    highlightStop: 0.66,
    insetTop: "rgba(255,255,255,0.08)",
    outerRim: "rgba(255,255,255,0.05)",
    shadowRadius: 34,
    shadowY: 14,
  },
  slim: {
    border: "rgba(247,235,218,0.2)",
    gleamDurationMs: 13000,
    gleamPhase: 3400 / 13000,
    highlightColor: "rgba(255,247,233,0.07)",
    highlightOpacity: 0.55,
    highlightPressOpacity: 1,
    highlightRMultiplier: 0.95,
    highlightStop: 0.7,
    insetTop: "rgba(255,255,255,0.08)",
    outerRim: "rgba(255,255,255,0.05)",
    shadowRadius: 30,
    shadowY: 12,
  },
  tile: {
    border: "rgba(247,235,218,0.13)",
    gleamDurationMs: 9000,
    gleamPhase: 0,
    highlightColor: "rgba(255,247,233,0.05)",
    highlightOpacity: 0.5,
    highlightPressOpacity: 1,
    highlightRMultiplier: 0.8,
    highlightStop: 0.7,
    insetTop: "rgba(255,255,255,0.05)",
    outerRim: "rgba(255,255,255,0.05)",
    shadowRadius: 34,
    shadowY: 14,
  },
} as const satisfies Record<GlowMaterial, {
  border: string;
  gleamDurationMs: number;
  gleamPhase: number;
  highlightColor: string;
  highlightOpacity: number;
  highlightPressOpacity: number;
  highlightRMultiplier: number;
  highlightStop: number;
  insetTop: string;
  outerRim: string;
  shadowRadius: number;
  shadowY: number;
}>;

export function GlowFrame({
  activeState = "default",
  children,
  gleamDurationMs,
  gleamPhase,
  material = "tile",
  radius,
  style,
}: GlowFrameProps) {
  const spec = MATERIALS[material];
  const [reduceMotion, setReduceMotion] = useState(false);
  const [layout, setLayout] = useState({ height: 0, width: 0 });
  const angle = useSharedValue<number>(0);
  const highlightOpacity = useSharedValue<number>(spec.highlightOpacity);
  const durationMs = gleamDurationMs ?? spec.gleamDurationMs;
  const initialPhase = gleamPhase ?? spec.gleamPhase;
  const initialAngle = initialPhase * 360;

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

  useEffect(() => {
    angle.value = initialAngle;
    if (reduceMotion) return;
    angle.value = withRepeat(
      withTiming(initialAngle + 360, { duration: durationMs, easing: Easing.linear }),
      -1,
      false,
    );
  }, [angle, durationMs, initialAngle, reduceMotion]);

  useEffect(() => {
    const isPressing = activeState === "press";
    const target =
      isPressing
        ? Math.min(0.9, spec.highlightOpacity + 0.35)
        : activeState === "hover"
          ? Math.min(1, spec.highlightOpacity + 0.28)
          : spec.highlightOpacity;
    highlightOpacity.value = withTiming(target, {
      duration: isPressing ? 150 : 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeState, highlightOpacity, spec.highlightOpacity, spec.highlightPressOpacity]);

  const gleamStart = useDerivedValue(() => angle.value);
  const gleamEnd = useDerivedValue(() => angle.value + 360);

  const onLayout = (event: LayoutChangeEvent) => {
    const { height, width } = event.nativeEvent.layout;
    setLayout((current) =>
      Math.abs(current.height - height) < 1 && Math.abs(current.width - width) < 1
        ? current
        : { height, width },
    );
  };

  const canDraw = layout.width > 2 && layout.height > 2;
  const frameStyle = useMemo(
    () => ({
      shadowOffset: { width: 0, height: spec.shadowY },
      shadowOpacity: 0.5,
      shadowRadius: spec.shadowRadius,
    }),
    [spec.shadowRadius, spec.shadowY],
  );

  return (
    <Animated.View onLayout={onLayout} style={[styles.frame, frameStyle, style]}>
      {children}
      {canDraw && (
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Group opacity={highlightOpacity as unknown as number}>
            <RoundedRect
              height={layout.height}
              r={radius}
              width={layout.width}
              x={0}
              y={0}
            >
              <RadialGradient
                c={vec(layout.width / 2, 0)}
                colors={[spec.highlightColor, "rgba(255,247,233,0)"]}
                positions={[0, spec.highlightStop]}
                r={Math.max(layout.width * 0.6, layout.height * spec.highlightRMultiplier)}
              />
            </RoundedRect>
          </Group>
          <RoundedRect
            color={spec.outerRim}
            height={layout.height - 0.5}
            r={radius}
            strokeWidth={0.5}
            style="stroke"
            width={layout.width - 0.5}
            x={0.25}
            y={0.25}
          />
          <RoundedRect
            color={spec.border}
            height={layout.height - 1}
            r={radius}
            strokeWidth={1}
            style="stroke"
            width={layout.width - 1}
            x={0.5}
            y={0.5}
          />
          <RoundedRect
            color={spec.insetTop}
            height={1}
            r={radius}
            width={layout.width - 4}
            x={2}
            y={1}
          />
          {!reduceMotion && (
            <RoundedRect
              height={layout.height - 1}
              r={radius}
              strokeWidth={1.2}
              style="stroke"
              width={layout.width - 1}
              x={0.5}
              y={0.5}
            >
              <SweepGradient
                c={vec(layout.width / 2, layout.height / 2)}
                colors={[
                  "rgba(255,249,236,0)",
                  "rgba(255,249,236,0)",
                  "rgba(255,249,236,0.15)",
                  "rgba(255,249,236,0.55)",
                  "rgba(255,249,236,0.9)",
                  "rgba(255,249,236,0.55)",
                  "rgba(255,249,236,0.15)",
                  "rgba(255,249,236,0)",
                  "rgba(255,249,236,0)",
                ]}
                end={gleamEnd as unknown as number}
                positions={[0, 0.72, 0.8, 0.87, 0.92, 0.95, 0.98, 1, 1]}
                start={gleamStart as unknown as number}
              />
            </RoundedRect>
          )}
        </Canvas>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: "transparent",
    overflow: "visible",
    position: "relative",
    shadowColor: "#000",
  },
});
