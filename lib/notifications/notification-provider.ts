import * as Notifications from "expo-notifications";

export type NotificationPermissionState =
  | "granted"
  | "denied"
  | "undetermined";

export type NotificationPayload = {
  title: string;
  body: string;
  data?: Record<string, string | number | boolean | null>;
};

export type LocalNotificationRequest = NotificationPayload & {
  identifier?: string;
  triggerSeconds?: number;
};

export type NotificationProvider = {
  getPermissionState: () => Promise<NotificationPermissionState>;
  requestPermission: () => Promise<NotificationPermissionState>;
  scheduleLocal: (request: LocalNotificationRequest) => Promise<string>;
  cancel: (identifier: string) => Promise<void>;
};

function normalizePermission(status: Notifications.PermissionStatus) {
  if (status === Notifications.PermissionStatus.GRANTED) return "granted";
  if (status === Notifications.PermissionStatus.DENIED) return "denied";
  return "undetermined";
}

export const expoNotificationProvider: NotificationProvider = {
  async getPermissionState() {
    const permissions = await Notifications.getPermissionsAsync();
    return normalizePermission(permissions.status);
  },

  async requestPermission() {
    const permissions = await Notifications.requestPermissionsAsync();
    return normalizePermission(permissions.status);
  },

  async scheduleLocal(request) {
    return Notifications.scheduleNotificationAsync({
      identifier: request.identifier,
      content: {
        title: request.title,
        body: request.body,
        data: request.data,
      },
      trigger:
        request.triggerSeconds && request.triggerSeconds > 0
          ? {
              type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
              seconds: request.triggerSeconds,
            }
          : null,
    });
  },

  async cancel(identifier) {
    await Notifications.cancelScheduledNotificationAsync(identifier);
  },
};

export const dormantNotificationProvider: NotificationProvider = {
  async getPermissionState() {
    return "undetermined";
  },

  async requestPermission() {
    return "undetermined";
  },

  async scheduleLocal(request) {
    return request.identifier ?? `dormant-${Date.now()}`;
  },

  async cancel() {
    // Dormant by design until notifications move into the active v1.5 scope.
  },
};
