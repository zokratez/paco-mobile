export const DEFAULT_PACO_API_BASE_URL = "https://www.pacopeptide.com";

export function cleanBaseUrl(value: string | undefined) {
  return value?.trim().replace(/\/$/, "") || null;
}

export const PACO_API_BASE_URL =
  cleanBaseUrl(process.env.EXPO_PUBLIC_PACO_API_URL) ??
  DEFAULT_PACO_API_BASE_URL;
