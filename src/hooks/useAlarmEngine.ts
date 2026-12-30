import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppSettings, Task } from '../types/task';
import { playGentleAlarm, unlockAudioContext } from '../utils/alarmSound';
import { isNativeApp } from '../utils/nativeBridge';

interface UseAlarmEngineOptions {
  tasks: Task[];
  settings: AppSettings;
  onMarkTriggered: (id: string, alarmAt: number) => void;
}

export function useAlarmEngine({
  tasks,
  settings,
  onMarkTriggered,
}: UseAlarmEngineOptions) {
  const [now, setNow] = useState(() => Date.now());
  const [ringingQueue, setRingingQueue] = useState<Task[]>([]);
  const repeatTimerRef = useRef<number | null>(null);
  const repeatCountRef = useRef(0);

  // Unlock Web Audio API on first user interaction
  useEffect(() => {
    const unlock = () => unlockAudioContext();
    window.addEventListener('pointerdown', unlock, { passive: true, once: true });
    window.addEventListener('keydown', unlock, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // 1-second clock tick for accurate alarms & live countdowns (pauses cleanly when hidden? Keep ticking for web alarms!)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Prune any completed, deleted, or alarm-disabled tasks from ringingQueue so stale alarms never fire
  useEffect(() => {
    setRingingQueue((prev) => {
      if (prev.length === 0) return prev;
      const validMap = new Map(tasks.map((t) => [t.id, t]));
      const next = prev
        .map((queued) => {
          const latest = validMap.get(queued.id);
          if (!latest || latest.completed || !latest.alarmEnabled || latest.alarmAt === null) {
            return null;
          }
          if (latest.alarmAt !== queued.alarmAt) return null;
          return latest;
        })
        .filter((t): t is Task => t !== null);
      return next.length === prev.length && next.every((t, i) => t === prev[i]) ? prev : next;
    });
  }, [tasks]);

  // Check due alarms every tick
  useEffect(() => {
    const dueTasks = tasks.filter(
      (t) =>
        !t.completed &&
        t.alarmEnabled &&
        t.alarmAt !== null &&
        t.alarmAt <= now &&
        t.alarmTriggeredAt !== t.alarmAt
    );

    if (dueTasks.length === 0) return;

    dueTasks.forEach((task) => {
      if (task.alarmAt !== null) {
        onMarkTriggered(task.id, task.alarmAt);
      }

      if (
        !isNativeApp() &&
        settings.notificationsEnabled &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification('ZdotsTask Reminder', {
            body: task.note ? `${task.title} — ${task.note}` : task.title,
            silent: false,
          });
        } catch {
          // ignore notification error
        }
      }
    });

    setRingingQueue((prev) => {
      const existingIds = new Set(prev.map((item) => item.id));
      const fresh = dueTasks.filter((t) => !existingIds.has(t.id));
      return fresh.length > 0 ? [...prev, ...fresh] : prev;
    });
  }, [now, tasks, settings.notificationsEnabled, onMarkTriggered]);

  const activeAlarm = ringingQueue[0] ?? null;

  // Play gentle repeating chime while an alarm modal is open (max 5 gentle chimes)
  useEffect(() => {
    if (repeatTimerRef.current !== null) {
      window.clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }

    if (!activeAlarm || settings.muted) return;

    repeatCountRef.current = 0;
    playGentleAlarm(settings.soundPreset, settings.volume);

    repeatTimerRef.current = window.setInterval(() => {
      repeatCountRef.current += 1;
      if (repeatCountRef.current >= 4) {
        if (repeatTimerRef.current !== null) {
          window.clearInterval(repeatTimerRef.current);
          repeatTimerRef.current = null;
        }
        return;
      }
      playGentleAlarm(settings.soundPreset, settings.volume);
    }, 7000);

    return () => {
      if (repeatTimerRef.current !== null) {
        window.clearInterval(repeatTimerRef.current);
        repeatTimerRef.current = null;
      }
    };
  }, [activeAlarm?.id, activeAlarm?.alarmAt, settings.muted, settings.soundPreset, settings.volume]);

  const dismissCurrent = useCallback(() => {
    setRingingQueue((prev) => prev.slice(1));
  }, []);

  return {
    now,
    activeAlarm,
    pendingRingCount: ringingQueue.length,
    dismissCurrent,
  };
}
