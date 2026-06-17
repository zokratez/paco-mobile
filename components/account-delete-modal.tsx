import React from "react";
import { Modal, Pressable, StyleSheet, Text, useColorScheme, View } from "react-native";

import { COLORS, RADIUS } from "../constants/theme";

function currentPacoLocale(): "es" | "en" {
  const locale = Intl.DateTimeFormat().resolvedOptions().locale;
  return locale.toLowerCase().startsWith("en") ? "en" : "es";
}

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
  const stylesForTheme = React.useMemo(
    () => createAccountDeleteStyles(colorScheme === "light"),
    [colorScheme],
  );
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
            <Pressable
              disabled={isDeleting}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.button,
                stylesForTheme.cancelButton,
                pressed && !isDeleting && styles.pressed,
              ]}
            >
              <Text style={[styles.buttonText, stylesForTheme.cancelText]}>{copy.cancel}</Text>
            </Pressable>
            <Pressable
              disabled={isDeleting}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.button,
                stylesForTheme.deleteButton,
                isDeleting && styles.disabled,
                pressed && !isDeleting && styles.pressed,
              ]}
            >
              <Text style={[styles.buttonText, stylesForTheme.deleteText]}>
                {isDeleting ? copy.deleting : copy.confirm}
              </Text>
            </Pressable>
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
  pressed: {
    opacity: 0.78,
  },
});

function createAccountDeleteStyles(isLight: boolean) {
  return StyleSheet.create({
    overlay: {
      backgroundColor: isLight ? "rgba(45, 32, 25, 0.28)" : "rgba(0, 0, 0, 0.78)",
    },
    card: {
      backgroundColor: COLORS.panel,
      borderColor: COLORS.border,
    },
    eyebrow: {
      color: COLORS.danger,
    },
    title: {
      color: COLORS.text,
    },
    body: {
      color: COLORS.textMuted,
    },
    errorBox: {
      backgroundColor: COLORS.panelStrong,
      borderColor: COLORS.danger,
    },
    errorTitle: {
      color: COLORS.danger,
    },
    errorBody: {
      color: COLORS.textMuted,
    },
    cancelButton: {
      backgroundColor: COLORS.panelStrong,
      borderColor: COLORS.border,
    },
    cancelText: {
      color: COLORS.text,
    },
    deleteButton: {
      backgroundColor: COLORS.panelStrong,
      borderColor: COLORS.danger,
    },
    deleteText: {
      color: COLORS.danger,
    },
  });
}
