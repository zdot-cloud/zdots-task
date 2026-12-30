import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { LocalNotifications } from '@capacitor/local-notifications';
import { StatusBar, Style } from '@capacitor/status-bar';
import type { Task, ThemeMode } from '../types/task';

const ALARM_CHANNEL_ID = 'zdotstask_gentle_alarm';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

function stableNotificationId(taskId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < taskId.length; i += 1) {
    hash ^= taskId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 2147480000) + 1;
}

export async function syncNativeStatusBar(theme: ThemeMode): Promise<void> {
  const color = theme === 'dark' ? '#000000' : '#f2f3f7';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', color);

  if (!isNativeApp()) return;
  try {
    await StatusBar.setStyle({
      style: theme === 'dark' ? Style.Dark : Style.Light,
    });
    await StatusBar.setBackgroundColor({ color });
  } catch {
    // ignore on unsupported platforms
  }
}

export function triggerLightHaptic(): void {
  if (!isNativeApp()) return;
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) {
    if (typeof Notification === 'undefined') return false;
    if (Notification.permission === 'granted') return true;
    try {
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    } catch {
      return false;
    }
  }
  try {
    await LocalNotifications.createChannel({
      id: ALARM_CHANNEL_ID,
      name: 'Gentle Task Alarms',
      description: 'Soft reminders for your ZdotsTask schedule',
      importance: 4,
      visibility: 1,
      vibration: true,
    });
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return true;
    const req = await LocalNotifications.requestPermissions();
    return req.display === 'granted';
  } catch {
    return false;
  }
}

export async function checkNativeNotificationPermission(): Promise<boolean> {
  if (!isNativeApp()) {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  }
  try {
    const status = await LocalNotifications.checkPermissions();
    return status.display === 'granted';
  } catch {
    return false;
  }
}

export async function clearNativeTaskAlarms(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }
  } catch {
    // ignore errors
  }
}

export async function syncNativeTaskAlarms(
  tasks: Task[],
  muted: boolean,
  enabled: boolean
): Promise<void> {
  if (!isNativeApp()) return;
  try {
    if (!enabled) {
      await clearNativeTaskAlarms();
      return;
    }

    const perms = await LocalNotifications.checkPermissions();
    if (perms.display !== 'granted') return;

    await LocalNotifications.createChannel({
      id: ALARM_CHANNEL_ID,
      name: 'Gentle Task Alarms',
      description: 'Soft reminders for your ZdotsTask schedule',
      importance: muted ? 2 : 4,
      visibility: 1,
      vibration: !muted,
    });

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const now = Date.now();
    const upcoming = tasks.filter(
      (t) =>
        !t.completed &&
        t.alarmEnabled &&
        t.alarmAt !== null &&
        t.alarmAt > now + 1500
    );

    if (upcoming.length === 0) return;

    await LocalNotifications.schedule({
      notifications: upcoming.map((task) => ({
        id: stableNotificationId(task.id),
        title: task.title,
        body: task.note || 'Gentle ZdotsTask reminder',
        channelId: ALARM_CHANNEL_ID,
        schedule: {
          at: new Date(task.alarmAt!),
          allowWhileIdle: true,
        },
        extra: { taskId: task.id },
      })),
    });
  } catch {
    // ignore scheduling errors
  }
}
