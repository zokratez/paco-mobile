import AsyncStorage from "@react-native-async-storage/async-storage";

import { PACO_API_BASE_URL } from "./api-config";
import { getSupabase } from "./supabase";

type MobileAnalyticsEvent =
  | "paywall_viewed"
  | "checkout_started"
  | "subscription_active";

const ANON_ID_KEY = "paco.analytics.anon_id";

async function getAnonId() {
  const existing = await AsyncStorage.getItem(ANON_ID_KEY);
  if (existing) return existing;
  const next = `native_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  await AsyncStorage.setItem(ANON_ID_KEY, next);
  return next;
}

export async function trackMobile(
  eventName: MobileAnalyticsEvent,
  props: Record<string, unknown> = {},
  locale: "es" | "en" = "es",
) {
  try {
    const supabase = getSupabase();
    const [{ data }, anonId] = await Promise.all([
      supabase.auth.getSession(),
      getAnonId(),
    ]);
    const accessToken = data.session?.access_token;

    const response = await fetch(`${PACO_API_BASE_URL}/api/analytics/track`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({
        eventName,
        anonId,
        locale,
        props: {
          platform: "ios",
          surface: "native",
          ...props,
        },
      }),
    });

    if (!response.ok) {
      console.warn("[analytics]", eventName, response.status);
    }
  } catch (error) {
    console.warn("[analytics]", eventName, error);
  }
}
