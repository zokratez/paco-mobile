import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type AlivePressableProps = Omit<PressableProps, "children" | "style"> & {
  children: React.ReactNode;
  overlayColor: string;
  scaleTo?: number;
  style?: StyleProp<ViewStyle>;
};

export function AlivePressable({
  children,
  disabled,
  onPressIn,
  onPressOut,
  overlayColor,
  scaleTo = 0.97,
  style,
  ...props
}: AlivePressableProps) {
  const scale = useRef(new Animated.Value(1)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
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

  function animate(toScale: number, toOverlay: number) {
    if (reduceMotion) return;
    Animated.parallel([
      Animated.spring(scale, {
        damping: 18,
        mass: 0.7,
        stiffness: 260,
        toValue: toScale,
        useNativeDriver: true,
      }),
      Animated.timing(overlayOpacity, {
        duration: toOverlay > 0 ? 90 : 150,
        toValue: toOverlay,
        useNativeDriver: true,
      }),
    ]).start();
  }

  function handlePressIn(event: GestureResponderEvent) {
    setPressed(true);
    animate(scaleTo, 1);
    onPressIn?.(event);
  }

  function handlePressOut(event: GestureResponderEvent) {
    setPressed(false);
    animate(1, 0);
    onPressOut?.(event);
  }

  return (
    <Pressable
      {...props}
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
    >
      <Animated.View
        style={[
          styles.shell,
          style,
          reduceMotion && pressed && styles.reducedMotionPressed,
          !reduceMotion && { transform: [{ scale }] },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            { backgroundColor: overlayColor, opacity: overlayOpacity },
          ]}
        />
        {children}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: "relative",
  },
  overlay: {
    borderRadius: 999,
  },
  reducedMotionPressed: {
    opacity: 0.86,
  },
});
