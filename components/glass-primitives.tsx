import { BlurView, type BlurTint } from "expo-blur";
import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import { AlivePressable } from "./alive-pressable";

type PacoTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];

type GlassSurfaceProps = {
  children?: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  theme: PacoTheme;
};

function blurTintForTheme(theme: PacoTheme): BlurTint {
  return theme === PACO_TODAY_THEMES.light ? "light" : "dark";
}

export function GlassSurface({
  children,
  contentStyle,
  intensity = 42,
  radius = RADIUS.card,
  style,
  theme,
}: GlassSurfaceProps) {
  return (
    <BlurView
      intensity={intensity}
      style={[styles.glassSurface, { borderColor: theme.border, borderRadius: radius }, style]}
      tint={blurTintForTheme(theme)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.tintOverlay,
          {
            backgroundColor: theme.observationFill,
            borderRadius: radius,
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.hairline,
          {
            borderColor: theme.borderStrong,
            borderRadius: radius,
          },
        ]}
      />
      <Animated.View style={[styles.glassContent, contentStyle]}>{children}</Animated.View>
    </BlurView>
  );
}

export function Tile({
  children,
  style,
  theme,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  theme: PacoTheme;
}) {
  return (
    <GlassSurface
      intensity={36}
      radius={RADIUS.card}
      style={[styles.tile, style]}
      theme={theme}
    >
      {children}
    </GlassSurface>
  );
}

export function BlurredScrollHeader({
  children,
  style,
  theme,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  theme: PacoTheme;
}) {
  return (
    <GlassSurface
      intensity={52}
      radius={30}
      style={[styles.header, style]}
      theme={theme}
    >
      {children}
    </GlassSurface>
  );
}

export function GlassButton({
  children,
  disabled,
  onPress,
  radius = RADIUS.pill,
  scaleTo = 0.96,
  style,
  theme,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  onPress?: () => void;
  radius?: number;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
  theme: PacoTheme;
}) {
  const shadowOpacity = useRef(new Animated.Value(0.08)).current;
  const shadowRadius = useRef(new Animated.Value(10)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  const [pressed, setPressed] = useState(false);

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

  function animateGlow(active: boolean) {
    if (reduceMotion) {
      setPressed(active);
      return;
    }

    Animated.parallel([
      Animated.spring(shadowRadius, {
        damping: 14,
        mass: 0.72,
        stiffness: 220,
        toValue: active ? 28 : 10,
        useNativeDriver: false,
      }),
      Animated.timing(shadowOpacity, {
        duration: active ? 90 : 170,
        toValue: active ? 0.7 : 0.08,
        useNativeDriver: false,
      }),
    ]).start();
  }

  return (
    <Animated.View
      style={[
        styles.glowWrap,
        {
          shadowColor: theme.voice,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity,
          shadowRadius,
        },
        reduceMotion && pressed && { opacity: 0.84 },
      ]}
    >
      <AlivePressable
        disabled={disabled}
        onPress={onPress}
        onPressIn={() => animateGlow(true)}
        onPressOut={() => animateGlow(false)}
        overlayColor={theme.pressOverlay}
        scaleTo={scaleTo}
        style={[
          styles.button,
          {
            borderColor: theme.borderStrong,
            borderRadius: radius,
          },
          style,
        ]}
      >
        <GlassSurface
          intensity={50}
          radius={radius}
          style={StyleSheet.absoluteFill}
          theme={theme}
        />
        <Animated.View style={styles.buttonContent}>{children}</Animated.View>
      </AlivePressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glassSurface: {
    borderCurve: "continuous",
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
  },
  tintOverlay: {
    opacity: 0.86,
  },
  hairline: {
    borderWidth: StyleSheet.hairlineWidth,
    opacity: 0.42,
  },
  glassContent: {
    position: "relative",
  },
  tile: {
    borderWidth: 1,
  },
  header: {
    borderWidth: 1,
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.16,
    shadowRadius: 24,
  },
  glowWrap: {
    borderRadius: RADIUS.pill,
  },
  button: {
    borderWidth: 1,
    overflow: "hidden",
  },
  buttonContent: {
    alignItems: "center",
    justifyContent: "center",
  },
});
