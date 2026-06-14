import React from "react";
import { Modal, StyleSheet, Text, useColorScheme, View } from "react-native";

import { PACO_TODAY_THEMES, RADIUS } from "../constants/theme";
import { currentPacoLocale } from "../lib/paco-compliance";
import { AlivePressable } from "./alive-pressable";

type AccountDeleteTheme = (typeof PACO_TODAY_THEMES)[keyof typeof PACO_TODAY_THEMES];

function deleteAccountCopy(locale: "es" | "en") {
  if (locale === "en") {
    return {
      cancel: "Cancel",
      confirm: "Delete account permanently",
      deleting: "Deleting...",
      eyebrow: "ACCOUNT",
      errorTitle: "Deletion did not complete",
      body:
        "This permanently deletes your PACO account and account data. This cannot be undone. If deletion fails, you will stay signed in so we can finish it safely.",
      title: "Delete account?",
    };
  }

  return {
    cancel: "Cancelar",
    confirm: "Eliminar cuenta permanentemente",
    deleting: "Eliminando...",
    eyebrow: "CUENTA",
    errorTitle: "No se completó la eliminación",
    body:
      "Esto elimina permanentemente tu cuenta de PACO y los datos de tu cuenta. No se puede deshacer. Si falla, mantendremos tu sesión abierta para terminarlo con seguridad.",
    title: "¿Eliminar cuenta?",
  };
}

export function AccountDeleteModal({
  error,
  isDeleting,
  onCancel,
  onConfirm,
  visible,
}: {
  error: string | null;
  isDeleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  visible: boolean;
}) {
  const colorScheme = useColorScheme();
  const theme =
    colorScheme === "light" ? PACO_TODAY_THEMES.light : PACO_TODAY_THEMES.dark;
  const stylesForTheme = React.useMemo(() => createAccountDeleteStyles(theme), [theme]);
  const copy = deleteAccountCopy(currentPacoLocale());

  return (
    <Modal
      animationType="fade"
      onRequestClose={isDeleting ? undefined : onCancel}
      transparent
      visible={visible}
    >
      <View style={[styles.overlay, stylesForTheme.overlay]}>
        <View style={[styles.card, stylesForTheme.card]}>
          <Text style={[styles.eyebrow, stylesForTheme.eyebrow]}>{copy.eyebrow}</Text>
          <Text style={[styles.title, stylesForTheme.title]}>{copy.title}</Text>
          <Text style={[styles.body, stylesForTheme.body]}>{copy.body}</Text>

          {error && (
            <View style={[styles.errorBox, stylesForTheme.errorBox]}>
              <Text style={[styles.errorTitle, stylesForTheme.errorTitle]}>
                {copy.errorTitle}
              </Text>
              <Text style={[styles.errorBody, stylesForTheme.errorBody]}>{error}</Text>
            </View>
          )}

          <View style={styles.actions}>
            <AlivePressable
              disabled={isDeleting}
              onPress={onCancel}
              overlayColor={theme.pressOverlay}
              style={[styles.button, stylesForTheme.cancelButton]}
            >
              <Text style={[styles.buttonText, stylesForTheme.cancelText]}>{copy.cancel}</Text>
            </AlivePressable>
            <AlivePressable
              disabled={isDeleting}
              onPress={onConfirm}
              overlayColor={theme.pressOverlay}
              style={[styles.button, stylesForTheme.deleteButton, isDeleting && styles.disabled]}
            >
              <Text style={[styles.buttonText, stylesForTheme.deleteText]}>
                {isDeleting ? copy.deleting : copy.confirm}
              </Text>
            </AlivePressable>
          </View>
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
    padding: 22,
    width: "100%",
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 2.4,
    marginBottom: 12,
    textTransform: "uppercase",
  },
  title: {
    fontSize: 30,
    fontWeight: "900",
    letterSpacing: -0.8,
    marginBottom: 14,
  },
  body: {
    fontSize: 16,
    lineHeight: 23,
  },
  errorBox: {
    borderRadius: 18,
    borderWidth: 1,
    marginTop: 16,
    padding: 14,
  },
  errorTitle: {
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 1.4,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  errorBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  actions: {
    gap: 10,
    marginTop: 20,
  },
  button: {
    alignItems: "center",
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 18,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
  disabled: {
    opacity: 0.72,
  },
});

function createAccountDeleteStyles(theme: AccountDeleteTheme) {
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
    eyebrow: {
      color: theme.danger,
    },
    title: {
      color: theme.textPrimary,
    },
    body: {
      color: theme.textSecondary,
    },
    errorBox: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.danger,
    },
    errorTitle: {
      color: theme.danger,
    },
    errorBody: {
      color: theme.textSecondary,
    },
    cancelButton: {
      backgroundColor: theme.pill,
      borderColor: theme.border,
    },
    cancelText: {
      color: theme.textPrimary,
    },
    deleteButton: {
      backgroundColor: theme.surfaceStrong,
      borderColor: theme.danger,
    },
    deleteText: {
      color: theme.danger,
    },
  });
}
