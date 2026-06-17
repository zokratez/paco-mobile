import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthScreen } from "./components/auth-screen";
import { BukowskiOnboardingScreen } from "./components/bukowski-onboarding-screen";
import { HomeScreen } from "./components/home-screen";
import { COLORS } from "./constants/theme";
import { AuthProvider, useAuth } from "./contexts/auth-context";
import { FantasmaSettingsProvider } from "./contexts/fantasma-settings";
import { SubscriptionProvider } from "./contexts/subscription-context";
import { SharedUserContextProvider } from "./contexts/user-context";
import { loadOnboardingCompletedAt } from "./lib/onboarding";

const queryClient = new QueryClient();

function AppContent() {
  const { isLoading, session } = useAuth();

  useEffect(() => {
    // Keep the first native pass boring: no splash custom behavior yet.
  }, []);

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.brass} />
      </View>
    );
  }

  return session ? <AuthenticatedApp /> : <AuthScreen />;
}

function AuthenticatedApp() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const onboardingQuery = useQuery({
    enabled: Boolean(user?.id),
    queryFn: () => loadOnboardingCompletedAt(user!.id),
    queryKey: ["native-onboarding-status", user?.id],
  });

  if (onboardingQuery.isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.brass} />
        <Text style={styles.loadingText}>Leyendo tu mapa...</Text>
      </View>
    );
  }

  if (onboardingQuery.error) {
    return (
      <View style={styles.errorState}>
        <Text style={styles.errorTitle}>No pude leer tu mapa.</Text>
        <Text style={styles.errorBody}>
          Revisa la conexión e intenta de nuevo. No voy a inventar el inicio.
        </Text>
        <Pressable
          onPress={() => onboardingQuery.refetch()}
          style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
        >
          <Text style={styles.retryText}>Intentar de nuevo</Text>
        </Pressable>
      </View>
    );
  }

  if (!onboardingQuery.data) {
    return (
      <BukowskiOnboardingScreen
        onComplete={() =>
          queryClient.invalidateQueries({ queryKey: ["native-onboarding-status", user?.id] })
        }
      />
    );
  }

  return (
    <SubscriptionProvider>
      <FantasmaSettingsProvider>
        <SharedUserContextProvider>
          <HomeScreen />
        </SharedUserContextProvider>
      </FantasmaSettingsProvider>
    </SubscriptionProvider>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SafeAreaProvider>
            <View style={styles.root}>
              <AppContent />
              <StatusBar style="light" />
            </View>
          </SafeAreaProvider>
        </AuthProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  loading: {
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    flex: 1,
    justifyContent: 'center',
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 12,
  },
  errorState: {
    backgroundColor: COLORS.bg,
    flex: 1,
    justifyContent: "center",
    padding: 24,
  },
  errorTitle: {
    color: COLORS.text,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.6,
  },
  errorBody: {
    color: COLORS.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  retryButton: {
    alignItems: "center",
    backgroundColor: COLORS.brass,
    borderRadius: 999,
    justifyContent: "center",
    marginTop: 22,
    minHeight: 52,
  },
  retryText: {
    color: COLORS.bg,
    fontSize: 15,
    fontWeight: "900",
  },
  pressed: {
    opacity: 0.86,
    transform: [{ scale: 0.99 }],
  },
});
