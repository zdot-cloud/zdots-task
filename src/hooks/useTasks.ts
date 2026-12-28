import { useCallback, useEffect, useState } from 'react';
import type { AppSettings, Task } from '../types/task';
import {
  isNativeApp,
  requestNativeNotificationPermission,
  syncNativeStatusBar,
  syncNativeTaskAlarms,
} from '../utils/nativeBridge';

const TASKS_STORAGE_KEY = 'zdotstask_tasks_v1';
const SETTINGS_STORAGE_KEY = 'zdotstask_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  soundPreset: 'soft-chime',
  volume: 0.45,
  muted: false,
  notificationsEnabled: false,
  theme: 'dark',
};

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
      note: 'Everything saves automatically in your browser.',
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
    return Array.isArray(parsed) ? parsed : createStarterTasks();
  } catch {
    return createStarterTasks();
  }
}

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useTasks() {
  const [tasks, setTasks] = useState<Task[]>(loadTasks);
  const [settings, setSettings] = useState<AppSettings>(loadSettings);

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

  useEffect(() => {
    if (isNativeApp()) {
      requestNativeNotificationPermission().then((granted) => {
        if (granted) {
          syncNativeTaskAlarms(tasks, settings.muted);
        }
      });
    }
  }, []);

  useEffect(() => {
    syncNativeTaskAlarms(tasks, settings.muted);
  }, [tasks, settings.muted]);

  const addTask = useCallback(
    (payload: { title: string; note?: string; important?: boolean; alarmAt?: number | null }) => {
      const trimmed = payload.title.trim();
      if (!trimmed) return;
      const newTask: Task = {
        id:
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        title: trimmed,
        note: (payload.note ?? '').trim(),
        completed: false,
        important: Boolean(payload.important),
        alarmAt: payload.alarmAt ?? null,
        alarmEnabled: payload.alarmAt != null,
        alarmTriggeredAt: null,
        createdAt: Date.now(),
        completedAt: null,
      };
      setTasks((prev) => [newTask, ...prev]);
    },
    []
  );

  const updateTask = useCallback(
    (
      id: string,
      patch: Partial<Pick<Task, 'title' | 'note' | 'important' | 'alarmAt' | 'alarmEnabled'>>
    ) => {
      setTasks((prev) =>
        prev.map((task) => {
          if (task.id !== id) return task;
          const alarmChanged = patch.alarmAt !== undefined && patch.alarmAt !== task.alarmAt;
          return {
            ...task,
            ...patch,
            alarmTriggeredAt: alarmChanged ? null : task.alarmTriggeredAt,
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

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((task) => task.id !== id));
  }, []);

  const clearCompleted = useCallback(() => {
    setTasks((prev) => prev.filter((task) => !task.completed));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const exportBackup = useCallback(() => {
    const payload = JSON.stringify({ tasks, settings, exportedAt: new Date().toISOString() }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zdotstask-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [tasks, settings]);

  const importBackup = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || !Array.isArray(parsed.tasks)) return false;
      setTasks(parsed.tasks);
      if (parsed.settings && typeof parsed.settings === 'object') {
        setSettings((prev) => ({ ...prev, ...parsed.settings }));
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
