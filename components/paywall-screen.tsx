import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { COLORS, RADIUS } from "../constants/theme";
import { useSubscription } from "../contexts/subscription-context";
import { trackMobile } from "../lib/mobile-analytics";
import { revenueCatConfig } from "../lib/revenuecat";

type PaywallScreenProps = {
  onBack: () => void;
  surface?: string;
};

const COPY = {
  es: {
    title: "Hazte Pro",
    subtitle: "PACO completo, sin quedarte a media conversación.",
    priceSuffix: "al mes",
    cta: "Empezar Pro",
    restore: "Restaurar compras",
    back: "Volver",
    terms: "Términos",
    privacy: "Privacidad",
    loading: "Revisando tu suscripción...",
    success: "Pro activo. El mapa se abre completo.",
    restoreEmpty: "No encontramos una compra Pro activa.",
    config: "Falta configurar RevenueCat antes de vender.",
    props: [
      "El Fantasma sin límite de prueba.",
      "Scanner, metas y contexto conectados.",
      "Una voz honesta que lee tu mapa y te dice el siguiente paso.",
    ],
  },
  en: {
    title: "Go Pro",
    subtitle: "The full PACO loop, without stopping mid-conversation.",
    priceSuffix: "per month",
    cta: "Start Pro",
    restore: "Restore purchases",
    back: "Back",
    terms: "Terms",
    privacy: "Privacy",
    loading: "Checking your subscription...",
    success: "Pro is active. The full map is open.",
    restoreEmpty: "No active Pro purchase was found.",
    config: "RevenueCat must be configured before selling.",
    props: [
      "Unlimited El Fantasma after the trial.",
      "Scanner, goals, and context working together.",
      "An honest voice that reads your map and names the next move.",
    ],
  },
};

export function PaywallScreen({ onBack, surface = "native" }: PaywallScreenProps) {
  const locale: "es" | "en" = "es";
  const copy = COPY[locale];
  const subscription = useSubscription();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void trackMobile("paywall_viewed", {
      source: surface,
      product_id: "paco_pro_monthly",
    }, locale);
  }, [locale, surface]);

  const onPurchase = async () => {
    setMessage(null);
    void trackMobile("checkout_started", {
      source: surface,
      product_id: "paco_pro_monthly",
    }, locale);

    const info = await subscription.purchaseMonthly();
    if (info?.entitlements.active[revenueCatConfig.entitlementId] || subscription.isPro) {
      await trackMobile("subscription_active", {
        source: surface,
        product_id: "paco_pro_monthly",
        provider: "revenuecat",
      }, locale);
      setMessage(copy.success);
    }
  };

  const onRestore = async () => {
    setMessage(null);
    const info = await subscription.restorePurchases();
    if (info?.entitlements.active[revenueCatConfig.entitlementId] || subscription.isPro) {
      setMessage(copy.success);
    } else if (info) {
      setMessage(copy.restoreEmpty);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Pressable onPress={onBack} style={styles.backButton}>
        <Text style={styles.backText}>{copy.back}</Text>
      </Pressable>

      <Text style={styles.kicker}>PACO PRO</Text>
      <Text style={styles.title}>{copy.title}</Text>
      <Text style={styles.subtitle}>{copy.subtitle}</Text>

      <View style={styles.priceCard}>
        <Text style={styles.price}>{subscription.priceLabel}</Text>
        <Text style={styles.priceMeta}>{copy.priceSuffix}</Text>
      </View>

      <View style={styles.valueCard}>
        {copy.props.map((item) => (
          <View key={item} style={styles.valueRow}>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.valueText}>{item}</Text>
          </View>
        ))}
      </View>

      {!subscription.isConfigured && (
        <Text style={styles.errorText}>{copy.config}</Text>
      )}

      {subscription.error && (
        <Text style={styles.errorText}>{subscription.error}</Text>
      )}
      {message && <Text style={styles.successText}>{message}</Text>}

      <Pressable
        disabled={subscription.isLoading || !subscription.monthlyPackage}
        onPress={() => void onPurchase()}
        style={({ pressed }) => [
          styles.primaryButton,
          pressed && styles.pressed,
          (subscription.isLoading || !subscription.monthlyPackage) && styles.disabled,
        ]}
      >
        {subscription.isLoading ? (
          <ActivityIndicator color={COLORS.bg} />
        ) : (
          <Text style={styles.primaryText}>{copy.cta}</Text>
        )}
      </Pressable>

      <Pressable
        disabled={subscription.isLoading}
        onPress={() => void onRestore()}
        style={({ pressed }) => [styles.restoreButton, pressed && styles.pressed]}
      >
        <Text style={styles.restoreText}>{copy.restore}</Text>
      </Pressable>

      {subscription.isLoading && (
        <Text style={styles.helperText}>{copy.loading}</Text>
      )}

      <View style={styles.legalRow}>
        <Pressable onPress={() => void Linking.openURL("https://pacohealth.co/terms")}>
          <Text style={styles.legalLink}>{copy.terms}</Text>
        </Pressable>
        <Text style={styles.legalSep}>·</Text>
        <Pressable onPress={() => void Linking.openURL("https://pacohealth.co/privacy")}>
          <Text style={styles.legalLink}>{copy.privacy}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 18,
    padding: 24,
    paddingBottom: 44,
  },
  backButton: {
    alignSelf: "flex-start",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backText: {
    color: COLORS.text,
    fontWeight: "800",
  },
  kicker: {
    color: COLORS.brass,
    fontSize: 12,
    fontWeight: "900",
    letterSpacing: 4,
    marginTop: 12,
  },
  title: {
    color: COLORS.text,
    fontSize: 38,
    fontWeight: "900",
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: 17,
    lineHeight: 25,
  },
  priceCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: 22,
  },
  price: {
    color: COLORS.text,
    fontSize: 34,
    fontWeight: "900",
  },
  priceMeta: {
    color: COLORS.textMuted,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: 2,
    marginTop: 4,
    textTransform: "uppercase",
  },
  valueCard: {
    backgroundColor: COLORS.panel,
    borderColor: COLORS.border,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    gap: 12,
    padding: 18,
  },
  valueRow: {
    flexDirection: "row",
    gap: 10,
  },
  dot: {
    color: COLORS.brass,
    fontSize: 22,
    lineHeight: 24,
  },
  valueText: {
    color: COLORS.text,
    flex: 1,
    fontSize: 16,
    lineHeight: 23,
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: RADIUS.pill,
    minHeight: 56,
    justifyContent: "center",
    paddingHorizontal: 22,
  },
  primaryText: {
    color: COLORS.bg,
    fontSize: 17,
    fontWeight: "900",
  },
  restoreButton: {
    alignItems: "center",
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    minHeight: 50,
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  restoreText: {
    color: COLORS.text,
    fontWeight: "800",
  },
  legalRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    paddingTop: 8,
  },
  legalLink: {
    color: COLORS.textMuted,
    fontWeight: "700",
    textDecorationLine: "underline",
  },
  legalSep: {
    color: COLORS.border,
  },
  helperText: {
    color: COLORS.textMuted,
    textAlign: "center",
  },
  errorText: {
    color: COLORS.danger,
    fontWeight: "700",
    lineHeight: 22,
  },
  successText: {
    color: COLORS.success,
    fontWeight: "800",
    lineHeight: 22,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.99 }],
  },
  disabled: {
    opacity: 0.55,
  },
});
