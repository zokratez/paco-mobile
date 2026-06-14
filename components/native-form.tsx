import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  useColorScheme,
  View,
} from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import { AlivePressable } from "./alive-pressable";

type NativeFormTheme =
  (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type NativeFormStyles = ReturnType<typeof createNativeFormStyles>;

export type Option<T extends string> = {
  label: string;
  value: T;
};

export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "email-address" | "numeric" | "decimal-pad";
  multiline?: boolean;
  secureTextEntry?: boolean;
}) {
  const { theme, themeStyles } = useNativeFormTheme();
  const isNumeric =
    keyboardType === "numeric" || keyboardType === "decimal-pad";

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, themeStyles.label]}>{label}</Text>
      <TextInput
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.textQuiet}
        secureTextEntry={secureTextEntry}
        style={[
          styles.input,
          themeStyles.input,
          isNumeric && styles.monoInput,
          multiline && styles.multiline,
        ]}
        value={value}
      />
    </View>
  );
}

export function OptionChips<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { theme, themeStyles } = useNativeFormTheme();

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, themeStyles.label]}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <AlivePressable
              key={option.value}
              onPress={() => onChange(option.value)}
              overlayColor={theme.pressOverlay}
              style={[
                styles.chip,
                themeStyles.chip,
                active && themeStyles.chipActive,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  themeStyles.chipText,
                  active && themeStyles.chipTextActive,
                ]}
              >
                {option.label}
              </Text>
            </AlivePressable>
          );
        })}
      </View>
    </View>
  );
}

export function SubmitButton({
  label,
  disabled,
  loading,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
}) {
  const { theme, themeStyles } = useNativeFormTheme();

  return (
    <AlivePressable
      disabled={disabled || loading}
      onPress={onPress}
      overlayColor={theme.pressOverlay}
      style={[
        styles.submit,
        themeStyles.submit,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.textPrimary} />
      ) : (
        <Text style={[styles.submitText, themeStyles.submitText]}>{label}</Text>
      )}
    </AlivePressable>
  );
}

export function Message({ message, tone }: { message: string | null; tone?: "error" | "success" }) {
  const { themeStyles } = useNativeFormTheme();
  if (!message) return null;
  return (
    <Text
      style={[
        styles.message,
        tone === "error" ? themeStyles.error : themeStyles.success,
      ]}
    >
      {message}
    </Text>
  );
}

function useNativeFormTheme(): {
  theme: NativeFormTheme;
  themeStyles: NativeFormStyles;
} {
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const themeStyles = React.useMemo(() => createNativeFormStyles(theme), [theme]);
  return { theme, themeStyles };
}

const styles = StyleSheet.create({
  fieldWrap: {
    gap: 8,
    marginTop: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  input: {
    borderRadius: RADIUS.input,
    borderWidth: 1,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  monoInput: {
    fontFamily: "Courier",
    fontWeight: "800",
  },
  multiline: {
    minHeight: 86,
    textAlignVertical: "top",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
  },
  submit: {
    alignItems: "center",
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    justifyContent: "center",
    marginTop: 20,
    minHeight: 52,
  },
  submitText: {
    fontSize: 15,
    fontWeight: "900",
  },
  disabled: {
    opacity: 0.45,
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 14,
  },
});

function createNativeFormStyles(theme: NativeFormTheme) {
  return StyleSheet.create({
    label: {
      color: theme.textQuiet,
    },
    input: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.border,
      color: theme.textPrimary,
    },
    chip: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    chipActive: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    chipText: {
      color: theme.textSecondary,
    },
    chipTextActive: {
      color: theme.textPrimary,
    },
    submit: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    submitText: {
      color: theme.textPrimary,
    },
    error: {
      color: theme.danger,
    },
    success: {
      color: theme.voice,
    },
  });
}
