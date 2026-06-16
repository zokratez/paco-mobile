const REVENUECAT_ENTITLEMENT_ID = "pro";

function revenueCatEntitlementId() {
  const value = process.env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID?.trim();
  return value === REVENUECAT_ENTITLEMENT_ID ? value : REVENUECAT_ENTITLEMENT_ID;
}

export const revenueCatConfig = {
  iosApiKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY ?? "",
  entitlementId: revenueCatEntitlementId(),
  monthlyProductId: process.env.EXPO_PUBLIC_REVENUECAT_MONTHLY_PRODUCT_ID ?? "paco_pro_monthly",
};
