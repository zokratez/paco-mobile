import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import Purchases, {
  LOG_LEVEL,
  type CustomerInfo,
  type PurchasesOffering,
  type PurchasesPackage,
} from "react-native-purchases";

import { useAuth } from "./auth-context";
import { revenueCatConfig } from "../lib/revenuecat";

type SubscriptionContextValue = {
  error: string | null;
  isConfigured: boolean;
  isLoading: boolean;
  isPro: boolean;
  monthlyPackage: PurchasesPackage | null;
  priceLabel: string;
  purchaseMonthly: () => Promise<CustomerInfo | null>;
  refreshCustomerInfo: () => Promise<CustomerInfo | null>;
  restorePurchases: () => Promise<CustomerInfo | null>;
};

const SubscriptionContext = createContext<SubscriptionContextValue | null>(null);

let revenueCatConfigured = false;
let configuredUserId: string | null = null;
let didLogRevenueCatIdentity = false;

function hasActiveEntitlement(customerInfo: CustomerInfo | null) {
  if (!customerInfo) return false;
  return Boolean(customerInfo.entitlements.active[revenueCatConfig.entitlementId]);
}

function pickMonthlyPackage(offerings: Record<string, PurchasesOffering>, current: PurchasesOffering | null) {
  const offeringList = [current, ...Object.values(offerings)].filter(Boolean) as PurchasesOffering[];
  for (const offering of offeringList) {
    const byProduct = offering.availablePackages.find(
      (pkg) => pkg.product.identifier === revenueCatConfig.monthlyProductId,
    );
    if (byProduct) return byProduct;
    if (offering.monthly) return offering.monthly;
  }
  return null;
}

function purchaseWasCancelled(error: unknown) {
  return Boolean(
    error &&
      typeof error === "object" &&
      "userCancelled" in error &&
      (error as { userCancelled?: boolean }).userCancelled,
  );
}

export function SubscriptionProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [customerInfo, setCustomerInfo] = useState<CustomerInfo | null>(null);
  const [monthlyPackage, setMonthlyPackage] = useState<PurchasesPackage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const logCustomerIdentity = useCallback((info: CustomerInfo, userId: string) => {
    if (!__DEV__ || didLogRevenueCatIdentity) return;
    didLogRevenueCatIdentity = true;
    console.log(
      "[revenuecat] originalAppUserId",
      info.originalAppUserId,
      "supabaseUid",
      userId,
      "matches",
      info.originalAppUserId === userId,
    );
  }, []);

  const configure = useCallback(async () => {
    if (Platform.OS !== "ios") {
      setError("RevenueCat IAP is only enabled on iOS for this launch.");
      return false;
    }
    if (!user?.id) return false;
    if (!revenueCatConfig.iosApiKey) {
      setError("RevenueCat is missing EXPO_PUBLIC_REVENUECAT_IOS_API_KEY.");
      return false;
    }

    setError(null);
    Purchases.setLogLevel(LOG_LEVEL.WARN);
    if (!revenueCatConfigured) {
      Purchases.configure({
        apiKey: revenueCatConfig.iosApiKey,
      });
      revenueCatConfigured = true;
    }

    if (configuredUserId !== user.id) {
      const { customerInfo: identifiedInfo } = await Purchases.logIn(user.id);
      configuredUserId = user.id;
      setCustomerInfo(identifiedInfo);
      logCustomerIdentity(identifiedInfo, user.id);
      return true;
    }
    return true;
  }, [logCustomerIdentity, user?.id]);

  const refreshCustomerInfo = useCallback(async () => {
    const ready = await configure();
    if (!ready) return null;

    setIsLoading(true);
    try {
      const [info, offerings] = await Promise.all([
        Purchases.getCustomerInfo(),
        Purchases.getOfferings(),
      ]);
      setCustomerInfo(info);
      setMonthlyPackage(pickMonthlyPackage(offerings.all, offerings.current));
      setError(null);
      return info;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Could not load subscription status.";
      setError(message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [configure]);

  const purchaseMonthly = useCallback(async () => {
    const ready = await configure();
    if (!ready) return null;
    if (!monthlyPackage) {
      setError("RevenueCat default offering does not include paco_pro_monthly.");
      return null;
    }

    setIsLoading(true);
    try {
      const result = await Purchases.purchasePackage(monthlyPackage);
      setCustomerInfo(result.customerInfo);
      setError(null);
      return result.customerInfo;
    } catch (caught) {
      if (!purchaseWasCancelled(caught)) {
        const message = caught instanceof Error ? caught.message : "Purchase failed.";
        setError(message);
      }
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [configure, monthlyPackage]);

  const restorePurchases = useCallback(async () => {
    const ready = await configure();
    if (!ready) return null;

    setIsLoading(true);
    try {
      const info = await Purchases.restorePurchases();
      setCustomerInfo(info);
      setError(null);
      return info;
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "Restore failed.";
      setError(message);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [configure]);

  useEffect(() => {
    if (!user?.id) {
      setCustomerInfo(null);
      setMonthlyPackage(null);
      return;
    }
    void refreshCustomerInfo();
  }, [refreshCustomerInfo, user?.id]);

  useEffect(() => {
    return () => {
      if (!revenueCatConfigured) return;
      configuredUserId = null;
      void Purchases.logOut().catch((caught: unknown) => {
        if (__DEV__) console.warn("[revenuecat] logOut failed", caught);
      });
    };
  }, []);

  useEffect(() => {
    const listener = (info: CustomerInfo) => setCustomerInfo(info);
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, []);

  const value = useMemo<SubscriptionContextValue>(
    () => ({
      error,
      isConfigured: Boolean(revenueCatConfig.iosApiKey),
      isLoading,
      isPro: hasActiveEntitlement(customerInfo),
      monthlyPackage,
      priceLabel: monthlyPackage?.product.priceString ?? "$9.99 / mes",
      purchaseMonthly,
      refreshCustomerInfo,
      restorePurchases,
    }),
    [
      customerInfo,
      error,
      isLoading,
      monthlyPackage,
      purchaseMonthly,
      refreshCustomerInfo,
      restorePurchases,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

export function useSubscription() {
  const value = useContext(SubscriptionContext);
  if (!value) throw new Error("useSubscription must be used inside SubscriptionProvider");
  return value;
}
