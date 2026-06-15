import {
  Canvas,
  RadialGradient,
  RoundedRect,
  SweepGradient,
  vec,
} from "@shopify/react-native-skia";
import React, { useEffect, useState } from "react";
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
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

type GlowFrameProps = {
  activeState?: GlowEvent;
  children: React.ReactNode;
  delayIndex?: number;
  radius: number;
  style?: StyleProp<ViewStyle>;
};

export function GlowFrame({
  activeState = "default",
  children,
  delayIndex = 0,
  radius,
  style,
}: GlowFrameProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [layout, setLayout] = useState({ height: 0, width: 0 });
  const [gleamAngle, setGleamAngle] = useState(delayIndex * 56);
  const surfaceGlow = useSharedValue(0.2);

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
    if (reduceMotion) return;

    let frame = 0;
    const duration = 9000 + delayIndex * 900;
    const offset = delayIndex * 1700;
    const startedAt = Date.now();
    const tick = () => {
      const elapsed = Date.now() - startedAt + offset;
      setGleamAngle(((elapsed % duration) / duration) * 360);
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [delayIndex, reduceMotion]);

  useEffect(() => {
    surfaceGlow.value = withTiming(activeState === "press" ? 0.6 : activeState === "hover" ? 0.42 : 0.2, {
      duration: activeState === "press" ? 120 : 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeState, surfaceGlow]);

  const surfaceGlowStyle = useAnimatedStyle(() => ({
    opacity: surfaceGlow.value,
  }));

  const onLayout = (event: LayoutChangeEvent) => {
    const { height, width } = event.nativeEvent.layout;
    setLayout((current) =>
      Math.abs(current.height - height) < 1 && Math.abs(current.width - width) < 1
        ? current
        : { height, width },
    );
  };

  const canDraw = layout.width > 2 && layout.height > 2;

  return (
    <Animated.View onLayout={onLayout} style={[styles.frame, style]}>
      {children}
      {canDraw && (
        <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
          <RoundedRect
            height={layout.height}
            r={radius}
            width={layout.width}
            x={0}
            y={0}
          >
            <RadialGradient
              c={vec(layout.width / 2, 0)}
              colors={["rgba(255,247,233,0.06)", "rgba(255,247,233,0)"]}
              positions={[0, 0.66]}
              r={Math.max(layout.width * 0.7, layout.height * 0.9)}
            />
          </RoundedRect>
          <RoundedRect
            color="rgba(247,235,218,0.18)"
            height={layout.height - 1}
            r={radius}
            strokeWidth={1}
            style="stroke"
            width={layout.width - 1}
            x={0.5}
            y={0.5}
          />
          <RoundedRect
            color="rgba(255,255,255,0.08)"
            height={1}
            r={radius}
            width={layout.width - 4}
            x={2}
            y={1}
          />
          {!reduceMotion && (
            <RoundedRect
              height={layout.height - 2}
              r={radius}
              strokeWidth={2}
              style="stroke"
              width={layout.width - 2}
              x={1}
              y={1}
            >
              <SweepGradient
                c={vec(layout.width / 2, layout.height / 2)}
                colors={[
                  "rgba(255,249,236,0)",
                  "rgba(255,249,236,0)",
                  "rgba(255,249,236,0.85)",
                  "rgba(255,249,236,0.28)",
                  "rgba(255,249,236,0)",
                ]}
                end={gleamAngle + 360}
                positions={[0, 0.79, 0.84, 0.895, 1]}
                start={gleamAngle}
              />
            </RoundedRect>
          )}
        </Canvas>
      )}
      <Animated.View pointerEvents="none" style={[styles.surfaceGlow, { borderRadius: radius }, surfaceGlowStyle]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: "transparent",
    overflow: "visible",
    position: "relative",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.5,
    shadowRadius: 34,
  },
  surfaceGlow: {
    backgroundColor: "rgba(255,247,233,0.18)",
    height: 42,
    left: "16%",
    position: "absolute",
    right: "16%",
    shadowColor: "#C99B6A",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.72,
    shadowRadius: 22,
    top: -8,
  },
});
