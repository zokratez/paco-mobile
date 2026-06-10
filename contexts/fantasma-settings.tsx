import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "paco.fantasma.alerts.enabled";

type FantasmaSettings = {
  alertsEnabled: boolean;
  isLoading: boolean;
  setAlertsEnabled: (enabled: boolean) => Promise<void>;
};

const FantasmaSettingsContext = createContext<FantasmaSettings | null>(null);

export function FantasmaSettingsProvider({ children }: { children: React.ReactNode }) {
  const [alertsEnabled, setAlertsEnabledState] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (value === "false") setAlertsEnabledState(false);
        if (value === "true") setAlertsEnabledState(true);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const value = useMemo<FantasmaSettings>(
    () => ({
      alertsEnabled,
      isLoading,
      setAlertsEnabled: async (enabled: boolean) => {
        setAlertsEnabledState(enabled);
        await AsyncStorage.setItem(STORAGE_KEY, String(enabled));
      },
    }),
    [alertsEnabled, isLoading],
  );

  return (
    <FantasmaSettingsContext.Provider value={value}>
      {children}
    </FantasmaSettingsContext.Provider>
  );
}

export function useFantasmaSettings() {
  const value = useContext(FantasmaSettingsContext);
  if (!value) throw new Error("useFantasmaSettings must be used inside FantasmaSettingsProvider");
  return value;
}
