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

function glassMaterialForTheme(theme: PacoTheme) {
  const isLight = theme === PACO_TODAY_THEMES.light;
  return {
    backgroundColor: isLight ? "rgba(255, 255, 255, 0.52)" : "rgba(255, 255, 255, 0.075)",
    borderColor: isLight ? "rgba(45, 32, 25, 0.24)" : "rgba(255, 255, 255, 0.34)",
    highlightColor: isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(255, 255, 255, 0.38)",
    shadowColor: isLight ? "rgba(45, 32, 25, 0.32)" : "rgba(0, 0, 0, 0.92)",
    tintColor: isLight ? "rgba(255, 255, 255, 0.54)" : "rgba(255, 255, 255, 0.075)",
  };
}

export function GlassSurface({
  children,
  contentStyle,
  intensity = 64,
  radius = RADIUS.card,
  style,
  theme,
}: GlassSurfaceProps) {
  const material = glassMaterialForTheme(theme);

  return (
    <BlurView
      intensity={intensity}
      style={[
        styles.glassSurface,
        {
          backgroundColor: material.backgroundColor,
          borderColor: material.borderColor,
          borderRadius: radius,
          shadowColor: material.shadowColor,
        },
        style,
      ]}
      tint={blurTintForTheme(theme)}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          styles.tintOverlay,
          {
            backgroundColor: material.tintColor,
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
            borderColor: material.borderColor,
            borderRadius: radius,
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.topHighlight,
          {
            backgroundColor: material.highlightColor,
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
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
      intensity={62}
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
      intensity={72}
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
          intensity={74}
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
    borderWidth: 1,
    overflow: "hidden",
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
  },
  tintOverlay: {
    opacity: 1,
  },
  hairline: {
    borderWidth: 1,
    opacity: 0.72,
  },
  topHighlight: {
    height: 1,
    left: 1,
    opacity: 0.92,
    position: "absolute",
    right: 1,
    top: 1,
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
