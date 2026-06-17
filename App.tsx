import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StatusBar } from "expo-status-bar";
import React, { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthScreen } from "./components/auth-screen";
import { HomeScreen } from "./components/home-screen";
import { COLORS } from "./constants/theme";
import { AuthProvider, useAuth } from "./contexts/auth-context";
import { FantasmaSettingsProvider } from "./contexts/fantasma-settings";
import { SharedUserContextProvider } from "./contexts/user-context";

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

  return session ? (
    <FantasmaSettingsProvider>
      <SharedUserContextProvider>
        <HomeScreen />
      </SharedUserContextProvider>
    </FantasmaSettingsProvider>
  ) : (
    <AuthScreen />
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
});
