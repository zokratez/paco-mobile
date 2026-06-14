import React from "react";
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import {
  currentPacoLocale,
  pacoAiConsentCopy,
  PACO_LEGAL_URLS,
} from "../lib/paco-compliance";
import { AlivePressable } from "./alive-pressable";

type ConsentTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];
type ConsentStyles = ReturnType<typeof createConsentStyles>;

export function PacoConsentModal({
  onAccept,
  onClose,
  readOnly = false,
  visible,
}: {
  onAccept?: () => void;
  onClose?: () => void;
  readOnly?: boolean;
  visible: boolean;
}) {
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const themeStyles = React.useMemo(() => createConsentStyles(theme), [theme]);
  const copy = pacoAiConsentCopy(currentPacoLocale());

  const openPrivacy = () => void Linking.openURL(PACO_LEGAL_URLS.privacy);
  const openTerms = () => void Linking.openURL(PACO_LEGAL_URLS.terms);

  return (
    <Modal
      animationType="fade"
      onRequestClose={readOnly ? onClose : undefined}
      transparent
      visible={visible}
    >
      <View style={[styles.overlay, themeStyles.overlay]}>
        <View style={[styles.card, themeStyles.card]}>
          <Text style={[styles.nameLine, themeStyles.nameLine]}>PACO</Text>
          <Text style={[styles.title, themeStyles.title]}>{copy.title}</Text>
          <ScrollView
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {copy.body.map((paragraph) => (
              <Text key={paragraph} style={[styles.body, themeStyles.body]}>
                {paragraph}
              </Text>
            ))}
            <Text style={[styles.body, themeStyles.body]}>
              {copy.legalPrefix}
              <Text onPress={openPrivacy} style={[styles.link, themeStyles.link]}>
                {copy.privacy}
              </Text>
              {copy.legalJoin}
              <Text onPress={openTerms} style={[styles.link, themeStyles.link]}>
                {copy.terms}
              </Text>
              .
            </Text>
          </ScrollView>
          <AlivePressable
            onPress={readOnly ? onClose : onAccept}
            overlayColor={theme.pressOverlay}
            style={[styles.button, themeStyles.button]}
          >
            <Text style={[styles.buttonText, themeStyles.buttonText]}>
              {readOnly ? copy.close : copy.accept}
            </Text>
          </AlivePressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    padding: 22,
  },
  card: {
    borderRadius: 34,
    borderWidth: 1,
    maxHeight: "86%",
    padding: 22,
    width: "100%",
  },
  nameLine: {
    fontFamily: "Iowan Old Style",
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 4,
    marginBottom: 12,
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -0.8,
    marginBottom: 14,
  },
  bodyContent: {
    gap: 14,
    paddingBottom: 8,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
  },
  link: {
    fontWeight: "900",
    textDecorationLine: "underline",
  },
  button: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    marginTop: 18,
    minHeight: 56,
    paddingHorizontal: 18,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
});

function createConsentStyles(theme: ConsentTheme) {
  return StyleSheet.create({
    overlay: {
      backgroundColor:
        theme === PACO_TODAY_THEMES.light
          ? "rgba(45, 32, 25, 0.28)"
          : "rgba(0, 0, 0, 0.78)",
    },
    card: {
      backgroundColor: theme.surface,
      borderColor: theme.borderStrong,
    },
    nameLine: {
      color: theme.voice,
    },
    title: {
      color: theme.textPrimary,
    },
    body: {
      color: theme.textSecondary,
    },
    link: {
      color: theme.textPrimary,
    },
    button: {
      backgroundColor: theme.activePill,
      borderColor: theme.borderStrong,
    },
    buttonText: {
      color: theme.textPrimary,
    },
  });
}
