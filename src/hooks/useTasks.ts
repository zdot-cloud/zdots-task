import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ALARM_PRESETS, type AlarmSoundPreset, type AppSettings, type Task } from '../types/task';
import {
  checkNativeNotificationPermission,
  isNativeApp,
  requestNativeNotificationPermission,
  syncNativeStatusBar,
  syncNativeTaskAlarms,
} from '../utils/nativeBridge';

const TASKS_STORAGE_KEY = 'zdotstask_tasks_v1';
const SETTINGS_STORAGE_KEY = 'zdotstask_settings_v1';
const VALID_PRESETS = new Set<AlarmSoundPreset>(ALARM_PRESETS.map((p) => p.id));

const DEFAULT_SETTINGS: AppSettings = {
  soundPreset: 'soft-chime',
  volume: 0.45,
  muted: false,
  notificationsEnabled: false,
  theme: 'dark',
};

function sanitizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  if (typeof t.id !== 'string' || !t.id.trim()) return null;
  if (typeof t.title !== 'string' || !t.title.trim()) return null;
  const alarmAt =
    typeof t.alarmAt === 'number' && Number.isFinite(t.alarmAt) ? t.alarmAt : null;
  return {
    id: t.id,
    title: t.title.trim(),
    note: typeof t.note === 'string' ? t.note.trim() : '',
    completed: Boolean(t.completed),
    important: Boolean(t.important),
    alarmAt,
    alarmEnabled: alarmAt !== null ? Boolean(t.alarmEnabled) : false,
    alarmTriggeredAt:
      typeof t.alarmTriggeredAt === 'number' && Number.isFinite(t.alarmTriggeredAt)
        ? t.alarmTriggeredAt
        : null,
    createdAt:
      typeof t.createdAt === 'number' && Number.isFinite(t.createdAt)
        ? t.createdAt
        : Date.now(),
    completedAt:
      typeof t.completedAt === 'number' && Number.isFinite(t.completedAt)
        ? t.completedAt
        : null,
  };
}

function sanitizeSettings(raw: unknown): AppSettings {
  if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS;
  const s = raw as Record<string, unknown>;
  const preset =
    typeof s.soundPreset === 'string' && VALID_PRESETS.has(s.soundPreset as AlarmSoundPreset)
      ? (s.soundPreset as AlarmSoundPreset)
      : DEFAULT_SETTINGS.soundPreset;
  const volume =
    typeof s.volume === 'number' && Number.isFinite(s.volume)
      ? Math.max(0.1, Math.min(1, s.volume))
      : DEFAULT_SETTINGS.volume;
  return {
    soundPreset: preset,
    volume,
    muted: typeof s.muted === 'boolean' ? s.muted : DEFAULT_SETTINGS.muted,
    notificationsEnabled:
      typeof s.notificationsEnabled === 'boolean'
        ? s.notificationsEnabled
        : DEFAULT_SETTINGS.notificationsEnabled,
    theme: s.theme === 'light' ? 'light' : 'dark',
  };
}

function createStarterTasks(): Task[] {
  const now = Date.now();
  const in30Min = now + 30 * 60 * 1000;
  const laterToday = now + 3 * 60 * 60 * 1000;

  return [
    {
      id: 'starter-1',
      title: 'Take a short hydration & stretch break',
      note: 'A gentle chime will remind you when it is time.',
      completed: false,
      important: true,
      alarmAt: in30Min,
      alarmEnabled: true,
      alarmTriggeredAt: null,
      createdAt: now - 120000,
      completedAt: null,
    },
    {
      id: 'starter-2',
      title: 'Review today’s priorities',
      note: 'Keep the list short and focused on 3 key things.',
      completed: false,
      important: false,
      alarmAt: laterToday,
      alarmEnabled: true,
      alarmTriggeredAt: null,
      createdAt: now - 60000,
      completedAt: null,
    },
    {
      id: 'starter-3',
      title: 'Set up ZdotsTask locally',
      note: 'Everything saves automatically on your device.',
      completed: true,
      important: false,
      alarmAt: null,
      alarmEnabled: false,
      alarmTriggeredAt: null,
      createdAt: now - 300000,
      completedAt: now - 180000,
    },
  ];
}

function loadTasks(): Task[] {
  try {
    const raw = localStorage.getItem(TASKS_STORAGE_KEY);
    if (!raw) return createStarterTasks();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return createStarterTasks();
    return parsed.map(sanitizeTask).filter((t): t is Task => t !== null);
  } catch {
    return createStarterTasks();
  }
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return sanitizeSettings(JSON.parse(raw));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>(loadTasks);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    try {
      localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore storage quota errors
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }
    syncNativeStatusBar(settings.theme);
  }, [settings.theme]);

  // Sync native notification permission state cleanly on launch (no stale closures)
  useEffect(() => {
    let active = true;
    const initPermissions = async () => {
      if (isNativeApp()) {
        const alreadyGranted = await checkNativeNotificationPermission();
        const granted = alreadyGranted || (await requestNativeNotificationPermission());
        if (!active) return;
        if (granted && !settingsRef.current.notificationsEnabled) {
          setSettings((prev) => ({ ...prev, notificationsEnabled: true }));
        }
        syncNativeTaskAlarms(tasksRef.current, settingsRef.current.muted, granted);
      } else {
        const webGranted = await checkNativeNotificationPermission();
        if (!active) return;
        if (!webGranted && settingsRef.current.notificationsEnabled) {
          setSettings((prev) => ({ ...prev, notificationsEnabled: false }));
        }
      }
    };
    initPermissions();
    return () => {
      active = false;
    };
  }, []);

  // Stable signature so Android notifications only reschedule when alarms actually change
  const alarmScheduleSignature = useMemo(() => {
    const activeEntries = tasks
      .filter((t) => !t.completed && t.alarmEnabled && t.alarmAt !== null)
      .map((t) => `${t.id}:${t.alarmAt}:${t.title}:${t.note}`)
      .sort()
      .join('|');
    return `${settings.notificationsEnabled ? '1' : '0'}:${settings.muted ? '1' : '0'}:${activeEntries}`;
  }, [tasks, settings.muted, settings.notificationsEnabled]);

  useEffect(() => {
    syncNativeTaskAlarms(
      tasksRef.current,
      settingsRef.current.muted,
      settingsRef.current.notificationsEnabled
    );
  }, [alarmScheduleSignature]);

  const addTask = useCallback(
    (payload: { title: string; note?: string; important?: boolean; alarmAt?: number | null }) => {
      const trimmed = payload.title.trim();
      if (!trimmed) return;
      const validAlarm =
        typeof payload.alarmAt === 'number' && Number.isFinite(payload.alarmAt)
          ? payload.alarmAt
          : null;
      const newTask: Task = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: trimmed,
        note: (payload.note ?? '').trim(),
        completed: false,
        important: Boolean(payload.important),
        alarmAt: validAlarm,
        alarmEnabled: validAlarm !== null,
        alarmTriggeredAt: null,
        createdAt: Date.now(),
        completedAt: null,
      };
      setTasks((prev) => [newTask, ...prev]);
    },
    []
  );

  const restoreTask = useCallback((task: Task) => {
    setTasks((prev) => {
      if (prev.some((t) => t.id === task.id)) return prev;
      return [task, ...prev];
    });
  }, []);

  const updateTask = useCallback(
    (
      id: string,
      patch: Partial<Pick<Task, 'title' | 'note' | 'important' | 'alarmAt' | 'alarmEnabled'>>
    ) => {
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== id) return task;
          const alarmChanged = patch.alarmAt !== undefined && patch.alarmAt !== task.alarmAt;
          const reEnabled = patch.alarmEnabled === true && !task.alarmEnabled;
          return {
            ...task,
            ...patch,
            alarmTriggeredAt: alarmChanged || reEnabled ? null : task.alarmTriggeredAt,
          };
        })
      );
    },
    []
  );

  const toggleComplete = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const completed = !task.completed;
        return {
          ...task,
          completed,
          completedAt: completed ? Date.now() : null,
        };
      })
    );
  }, []);

  const toggleImportant = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((task) => (task.id === id ? { ...task, important: !task.important } : task))
    );
  }, []);

  const toggleAlarm = useCallback((id: string) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (task.id !== id) return task;
        const nextEnabled = !task.alarmEnabled;
        return {
          ...task,
          alarmEnabled: nextEnabled,
          alarmTriggeredAt: nextEnabled ? null : task.alarmTriggeredAt,
        };
      })
    );
  }, []);

  const markAlarmTriggered = useCallback((id: string, alarmTimestamp: number) => {
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id ? { ...task, alarmTriggeredAt: alarmTimestamp } : task
      )
    );
  }, []);

  const snoozeTask = useCallback((id: string, minutes: number) => {
    const nextAlarm = Date.now() + minutes * 60 * 1000;
    setTasks((prev) =>
      prev.map((task) =>
        task.id === id
          ? {
              ...task,
              completed: false,
              completedAt: null,
              alarmAt: nextAlarm,
              alarmEnabled: true,
              alarmTriggeredAt: null,
            }
          : task
      )
    );
  }, []);

  const deleteTask = useCallback((id: string): Task | null => {
    const removed = tasksRef.current.find((t) => t.id === id) ?? null;
    setTasks((prev) => prev.filter((task) => task.id !== id));
    return removed;
  }, []);

  const clearCompleted = useCallback(() => {
    setTasks((prev) => prev.filter((task) => !task.completed));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => sanitizeSettings({ ...prev, ...patch }));
  }, []);

  const exportBackup = useCallback(() => {
    const payload = JSON.stringify(
      { tasks, settings, exportedAt: new Date().toISOString() },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zdotstask-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [tasks, settings]);

  const importBackup = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.tasks)) return false;
      const validTasks = parsed.tasks.map(sanitizeTask).filter((t: Task | null): t is Task => t !== null);
      setTasks(validTasks);
      if (parsed.settings && typeof parsed.settings === 'object') {
        setSettings((prev) => sanitizeSettings({ ...prev, ...parsed.settings }));
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  return {
    tasks,
    settings,
    addTask,
    restoreTask,
    updateTask,
    toggleComplete,
    toggleImportant,
    toggleAlarm,
    markAlarmTriggered,
    snoozeTask,
    deleteTask,
    clearCompleted,
    updateSettings,
    exportBackup,
    importBackup,
  };
}
