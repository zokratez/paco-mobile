import React from "react";
import { StyleSheet, Text, View } from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import type { UserContextData } from "../contexts/user-context";
import { AlivePressable } from "./alive-pressable";

type GoalPillTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];

type GoalPillState = {
  detail: string;
  progressPct: number | null;
  title: string;
  value: string;
};

type GoalPillLocale = "es" | "en";

function currentLocale(): GoalPillLocale {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

function copy(locale: GoalPillLocale) {
  if (locale === "en") {
    return {
      caloriesLeft: (remaining: number) => `${remaining} kcal left`,
      covered: "Goal covered",
      dailyGoal: "daily goal",
      goalTypes: {
        gain: "gain",
        lose: "lose",
        maintain: "maintain",
      },
      loading: "Loading",
      loadingDetail: "reading your map",
      noMap: "No map",
      reviewDetail: "tap to review",
      setGoal: "Set your goal",
      setupDetail: "tap to set",
      title: "My goal",
    };
  }

  return {
    caloriesLeft: (remaining: number) => `${remaining} kcal quedan`,
    covered: "Meta cubierta",
    dailyGoal: "meta diaria",
    goalTypes: {
      gain: "subir",
      lose: "bajar",
      maintain: "mantener",
    },
    loading: "Cargando",
    loadingDetail: "leyendo tu mapa",
    noMap: "Sin mapa",
    reviewDetail: "toca para revisar",
    setGoal: "Configura tu meta",
    setupDetail: "toca para configurar",
    title: "Mi meta",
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
      detail: strings.loadingDetail,
      progressPct: null,
      title: strings.title,
      value: strings.loading,
    };
  }

  if (!data) {
    return {
      detail: strings.reviewDetail,
      progressPct: null,
      title: strings.title,
      value: strings.noMap,
    };
  }

  const target = data.targets.calories;
  if (target === null || target <= 0) {
    return {
      detail: strings.setupDetail,
      progressPct: null,
      title: strings.title,
      value: strings.setGoal,
    };
  }

  const consumed = Math.max(0, Math.round(data.caloriesIn));
  const remaining = Math.round(target - consumed);
  const progressPct = Math.min(100, Math.max(0, (consumed / target) * 100));

  if (remaining <= 0) {
    return {
      detail: `${consumed}/${Math.round(target)} kcal · ${goalTypeLabel(data.targets.goalType, strings)}`,
      progressPct,
      title: strings.title,
      value: strings.covered,
    };
  }

  return {
    detail: `${consumed}/${Math.round(target)} kcal · ${goalTypeLabel(data.targets.goalType, strings)}`,
    progressPct,
    title: strings.title,
    value: strings.caloriesLeft(remaining),
  };
}

export function GoalPill({
  data,
  isLoading,
  onPress,
  theme,
}: {
  data?: UserContextData;
  isLoading?: boolean;
  onPress: () => void;
  theme: GoalPillTheme;
}) {
  const locale = currentLocale();
  const state = buildGoalPillState(data, isLoading, locale);
  const stylesForTheme = React.useMemo(() => createGoalPillStyles(theme), [theme]);

  return (
    <AlivePressable
      accessibilityLabel={`${state.title}: ${state.value}. ${state.detail}`}
      accessibilityRole="button"
      onPress={onPress}
      overlayColor={theme.pressOverlay}
      scaleTo={0.985}
      style={[styles.shell, stylesForTheme.shell]}
    >
      <View style={styles.copy}>
        <Text style={[styles.title, stylesForTheme.title]}>{state.title}</Text>
        <Text numberOfLines={1} style={[styles.value, stylesForTheme.value]}>
          {state.value}
        </Text>
        <Text numberOfLines={1} style={[styles.detail, stylesForTheme.detail]}>
          {state.detail}
        </Text>
      </View>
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
    </AlivePressable>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    maxWidth: 190,
    minHeight: 54,
    minWidth: 150,
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  copy: {
    gap: 2,
  },
  title: {
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  value: {
    fontFamily: "Iowan Old Style",
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 19,
  },
  detail: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.1,
  },
  track: {
    borderRadius: RADIUS.pill,
    height: 3,
    marginTop: 7,
    overflow: "hidden",
  },
  fill: {
    borderRadius: RADIUS.pill,
    height: 3,
  },
});

function createGoalPillStyles(theme: GoalPillTheme) {
  return StyleSheet.create({
    shell: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    title: {
      color: theme.textQuiet,
    },
    value: {
      color: theme.voice,
    },
    detail: {
      color: theme.textSecondary,
    },
    track: {
      backgroundColor: theme.surfaceStrong,
    },
    fill: {
      backgroundColor: theme.textSecondary,
    },
  });
}
