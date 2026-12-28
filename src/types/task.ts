export type AlarmSoundPreset = 'soft-chime' | 'morning-dew' | 'calm-pulse';

export type ThemeMode = 'dark' | 'light';

export type TabId = 'tasks' | 'alarms' | 'done' | 'settings';

export interface Task {
  id: string;
  title: string;
  note: string;
  completed: boolean;
  important: boolean;
  alarmAt: number | null;
  alarmEnabled: boolean;
  alarmTriggeredAt: number | null;
  createdAt: number;
  completedAt: number | null;
}

export interface AppSettings {
  soundPreset: AlarmSoundPreset;
  volume: number;
  muted: boolean;
  notificationsEnabled: boolean;
  theme: ThemeMode;
}

export const ALARM_PRESETS: {
  id: AlarmSoundPreset;
  label: string;
  description: string;
}[] = [
  {
    id: 'soft-chime',
    label: 'Soft Chime',
    description: 'Warm C-major gentle bell triad',
  },
  {
    id: 'morning-dew',
    label: 'Morning Dew',
    description: 'Delicate glassy droplet tones',
  },
  {
    id: 'calm-pulse',
    label: 'Calm Pulse',
    description: 'Ultra-soft warm ambient breath',
  },
];
