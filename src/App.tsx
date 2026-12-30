import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Moon,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AlarmModal } from './components/AlarmModal';
import { FloatingBottomNav } from './components/FloatingBottomNav';
import { TaskEditModal } from './components/TaskEditModal';
import { TaskInput } from './components/TaskInput';
import { TaskItem } from './components/TaskItem';
import { useAlarmEngine } from './hooks/useAlarmEngine';
import { useTasks } from './hooks/useTasks';
import { ALARM_PRESETS, type TabId, type Task } from './types/task';
import { playGentleAlarm } from './utils/alarmSound';
import { formatAlarmLabel, formatCountdown } from './utils/dateUtils';
import {
  isNativeApp,
  requestNativeNotificationPermission,
  triggerLightHaptic,
} from './utils/nativeBridge';

const TAB_META: Record<
  TabId,
  { title: string; subtitle: string; orb1: string; orb2: string; index: number }
> = {
  tasks: {
    title: 'Tasks',
    subtitle: 'ZdotsTask',
    orb1: '#6366f1',
    orb2: '#8b5cf6',
    index: 0,
  },
  alarms: {
    title: 'Alarms',
    subtitle: 'Gentle Reminders',
    orb1: '#0ea5e9',
    orb2: '#14b8a6',
    index: 1,
  },
  done: {
    title: 'Done',
    subtitle: 'Completed',
    orb1: '#10b981',
    orb2: '#06b6d4',
    index: 2,
  },
  settings: {
    title: 'Settings',
    subtitle: 'Sound & OLED',
    orb1: '#d946ef',
    orb2: '#6366f1',
    index: 3,
  },
};

interface ToastState {
  message: string;
  undoTask?: Task;
}

export default function App() {
  const {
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
  } = useTasks();

  const [activeTab, setActiveTab] = useState<TabId>('tasks');
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [previewAlarm, setPreviewAlarm] = useState<Task | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const scrollPositionsRef = useRef<Record<TabId, number>>({
    tasks: 0,
    alarms: 0,
    done: 0,
    settings: 0,
  });

  const showToast = useCallback((message: string, undoTask?: Task) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, undoTask });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, undoTask ? 4200 : 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Measure actual fixed header height so content ALWAYS starts strictly beneath it
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const applyHeight = () => {
      const h = Math.ceil(header.getBoundingClientRect().height);
      if (h > 0) {
        document.documentElement.style.setProperty('--header-offset', `${h}px`);
      }
    };
    applyHeight();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(applyHeight) : null;
    ro?.observe(header);
    window.addEventListener('resize', applyHeight);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', applyHeight);
    };
  }, []);

  // Smooth passive scroll listener for frosted header divider transition
  useEffect(() => {
    const el = scrollViewportRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const scrolled = el.scrollTop > 8;
        setIsScrolled((prev) => (prev === scrolled ? prev : scrolled));
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const handleTabChange = useCallback(
    (nextTab: TabId) => {
      setActiveTab((prevTab) => {
        if (nextTab === prevTab) return prevTab;
        const scroller = scrollViewportRef.current;
        if (scroller) {
          scrollPositionsRef.current[prevTab] = scroller.scrollTop;
        }
        const prevIdx = TAB_META[prevTab].index;
        const nextIdx = TAB_META[nextTab].index;
        setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
        requestAnimationFrame(() => {
          const targetTop = scrollPositionsRef.current[nextTab] ?? 0;
          scrollViewportRef.current?.scrollTo({ top: targetTop, behavior: 'auto' });
          setIsScrolled(targetTop > 8);
        });
        return nextTab;
      });
    },
    []
  );

  const { now, activeAlarm, pendingRingCount, dismissCurrent } = useAlarmEngine({
    tasks,
    settings,
    onMarkTriggered: markAlarmTriggered,
  });

  const incompleteCount = useMemo(
    () => tasks.filter((t) => !t.completed).length,
    [tasks]
  );

  const activeTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter((t) => !t.completed)
      .filter(
        (t) =>
          !q ||
          t.title.toLowerCase().includes(q) ||
          t.note.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        if (a.important !== b.important) return a.important ? -1 : 1;
        if (a.alarmAt && b.alarmAt) return a.alarmAt - b.alarmAt;
        if (a.alarmAt) return -1;
        if (b.alarmAt) return 1;
        return b.createdAt - a.createdAt;
      });
  }, [tasks, searchQuery]);

  const alarmTasks = useMemo(() => {
    return tasks
      .filter((t) => !t.completed && t.alarmAt !== null)
      .sort((a, b) => {
        if (a.alarmEnabled !== b.alarmEnabled) return a.alarmEnabled ? -1 : 1;
        return (a.alarmAt ?? 0) - (b.alarmAt ?? 0);
      });
  }, [tasks]);

  const upcomingAlarms = useMemo(
    () => alarmTasks.filter((t) => t.alarmEnabled && (t.alarmAt ?? 0) > now),
    [alarmTasks, now]
  );

  const activeAlarmBadgeCount = useMemo(
    () => alarmTasks.filter((t) => t.alarmEnabled).length,
    [alarmTasks]
  );

  const nextAlarm = upcomingAlarms[0] ?? null;

  const doneTasks = useMemo(() => {
    return tasks
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
  }, [tasks]);

  const currentMeta = TAB_META[activeTab];

  const handleAddTask = useCallback(
    (payload: { title: string; note?: string; important?: boolean; alarmAt?: number | null }) => {
      addTask(payload);
      showToast(payload.alarmAt ? 'Task & gentle alarm saved' : 'Task added');
    },
    [addTask, showToast]
  );

  const handleDeleteTask = useCallback(
    (id: string) => {
      const removed = deleteTask(id);
      if (removed) {
        showToast('Task deleted', removed);
      }
    },
    [deleteTask, showToast]
  );

  const handleNotificationToggle = async () => {
    triggerLightHaptic();
    if (settings.notificationsEnabled) {
      updateSettings({ notificationsEnabled: false });
      return;
    }
    const granted = await requestNativeNotificationPermission();
    updateSettings({ notificationsEnabled: granted });
    showToast(granted ? 'Reminders enabled' : 'Permission denied');
  };

  const handleTriggerPreviewAlarm = () => {
    triggerLightHaptic();
    if (!settings.muted) {
      playGentleAlarm(settings.soundPreset, settings.volume);
    }
    setPreviewAlarm({
      id: 'preview-alarm',
      title: 'Time for a calm focus check-in',
      note: 'This is how your gentle ZdotsTask reminder looks and sounds.',
      completed: false,
      important: false,
      alarmAt: Date.now(),
      alarmEnabled: true,
      alarmTriggeredAt: null,
      createdAt: Date.now(),
      completedAt: null,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = importBackup(text);
      setImportStatus(ok ? 'Backup restored locally.' : 'Invalid backup file.');
      if (ok) showToast('Backup restored');
    } catch {
      setImportStatus('Could not read file.');
    } finally {
      e.target.value = '';
      window.setTimeout(() => setImportStatus(null), 3000);
    }
  };

  const displayedAlarm = activeAlarm ?? previewAlarm;

  return (
    <div className="h-full w-full relative">
      {/* Ambient frosted-glass background orbs (Light mode only; OLED Dark stays pure #000000) */}
      <div
        className="ambient-orb w-80 h-80 sm:w-[28rem] sm:h-[28rem] -top-24 -left-20"
        style={{
          backgroundColor: currentMeta.orb1,
          transform: `translate3d(${currentMeta.index * 18}px, ${
            currentMeta.index % 2 === 0 ? 0 : 28
          }px, 0)`,
        }}
      />
      <div
        className="ambient-orb w-72 h-72 sm:w-[26rem] sm:h-[26rem] bottom-16 -right-24"
        style={{
          backgroundColor: currentMeta.orb2,
          transform: `translate3d(${-currentMeta.index * 16}px, ${
            currentMeta.index % 2 === 0 ? 0 : -24
          }px, 0)`,
        }}
      />
      <div className="ambient-orb w-64 h-64 sm:w-80 sm:h-80 top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-sky-500/40" />

      {/* FIXED TOP HEADER — stays pinned while content scrolls cleanly beneath */}
      <header
        ref={headerRef}
        className={`app-fixed-header ${isScrolled ? 'is-scrolled' : ''}`}
      >
        <div className="max-w-xl mx-auto px-5 pb-3 pt-1 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="ZdotsTask"
              className="w-9 h-9 rounded-xl border border-white/10 shrink-0"
            />
            <div key={activeTab} className="header-title-swap min-w-0">
              <p className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-[var(--text-muted)] leading-none mb-0.5 truncate">
                {currentMeta.subtitle}
              </p>
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight truncate">
                {currentMeta.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {nextAlarm && activeTab !== 'settings' && (
              <button
                type="button"
                onClick={() => handleTabChange('alarms')}
                className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
                <span>{formatCountdown(nextAlarm.alarmAt!, now)}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                updateSettings({
                  theme: settings.theme === 'dark' ? 'light' : 'dark',
                });
              }}
              aria-label={
                settings.theme === 'dark'
                  ? 'Switch to Light mode'
                  : 'Switch to OLED Dark mode'
              }
              title={
                settings.theme === 'dark'
                  ? 'OLED Dark (tap for Light)'
                  : 'Light mode (tap for OLED Dark)'
              }
              className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {settings.theme === 'dark' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                updateSettings({ muted: !settings.muted });
              }}
              aria-label={settings.muted ? 'Unmute gentle alarms' : 'Mute gentle alarms'}
              title={settings.muted ? 'Alarms muted' : 'Gentle alarms active'}
              className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {settings.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* SCROLLABLE CONTENT VIEWPORT — strictly beneath fixed header */}
      <div ref={scrollViewportRef} className="app-scroll-viewport no-scrollbar">
        <main className="max-w-xl mx-auto px-5">
          {/* Active Tab Content with Smooth Directional Slide */}
          <div
            key={activeTab}
            className={`${slideDir === 'right' ? 'slide-from-right' : 'slide-from-left'} space-y-4`}
          >
            {/* TAB 0: TASKS */}
            {activeTab === 'tasks' && (
              <>
                <TaskInput onAdd={handleAddTask} placeholder="What needs to get done?" />

                {(incompleteCount > 2 || searchQuery.length > 0) && (
                  <div className="glass-card rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5">
                    <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter tasks..."
                      className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="text-[11px] font-medium text-sky-400 hover:text-sky-300"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between px-1 pt-0.5">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {activeTasks.length} remaining
                  </span>
                  {doneTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleTabChange('done')}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                    >
                      {doneTasks.length} completed
                    </button>
                  )}
                </div>

                {activeTasks.length === 0 ? (
                  <div className="glass-card rounded-3xl p-9 text-center space-y-2 card-enter">
                    <Sparkles className="w-6 h-6 mx-auto text-indigo-400/80" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {searchQuery ? 'No matching tasks' : 'All clear for now'}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {searchQuery
                        ? 'Try a different keyword or clear the filter.'
                        : 'Add a task above and attach a gentle alarm if you want a nudge.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        now={now}
                        onToggleComplete={toggleComplete}
                        onToggleImportant={toggleImportant}
                        onToggleAlarm={toggleAlarm}
                        onEdit={setEditingTask}
                        onDelete={handleDeleteTask}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* TAB 1: ALARMS */}
            {activeTab === 'alarms' && (
              <>
                <div className="glass-card rounded-3xl p-5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-wider text-sky-400">
                      Next Gentle Alarm
                    </p>
                    {nextAlarm ? (
                      <>
                        <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] mt-1 truncate">
                          {nextAlarm.title}
                        </h2>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {formatAlarmLabel(nextAlarm.alarmAt!, now)} ·{' '}
                          <span className="text-sky-400 font-medium">
                            {formatCountdown(nextAlarm.alarmAt!, now)}
                          </span>
                        </p>
                      </>
                    ) : (
                      <>
                        <h2 className="text-base font-semibold text-[var(--text-primary)] mt-1">
                          No upcoming alarms
                        </h2>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5">
                          Set a time below for a calm, soft chime reminder.
                        </p>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      triggerLightHaptic();
                      playGentleAlarm(settings.soundPreset, settings.volume);
                    }}
                    title="Test gentle chime"
                    className="glass-pill px-3.5 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 text-sky-400" />
                    Chime
                  </button>
                </div>

                <TaskInput
                  onAdd={handleAddTask}
                  defaultOpenAlarm
                  placeholder="New task with gentle alarm..."
                />

                {alarmTasks.length === 0 ? (
                  <div className="glass-card rounded-3xl p-8 text-center space-y-2 card-enter">
                    <BellOff className="w-6 h-6 mx-auto text-[var(--text-muted)]" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Quiet schedule
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {isNativeApp()
                        ? 'Your gentle alarms will ring even when the screen is off.'
                        : 'Keep this tab open in your browser so local alarms ring right on time.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {alarmTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        now={now}
                        onToggleComplete={toggleComplete}
                        onToggleImportant={toggleImportant}
                        onToggleAlarm={toggleAlarm}
                        onEdit={setEditingTask}
                        onDelete={handleDeleteTask}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: DONE */}
            {activeTab === 'done' && (
              <>
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-[var(--text-muted)]">
                    {doneTasks.length} completed
                  </span>
                  {doneTasks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerLightHaptic();
                        clearCompleted();
                        showToast('Cleared completed tasks');
                      }}
                      className="glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear all
                    </button>
                  )}
                </div>

                {doneTasks.length === 0 ? (
                  <div className="glass-card rounded-3xl p-9 text-center space-y-2 card-enter">
                    <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-400/70" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Nothing completed yet
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Tasks you check off will rest peacefully here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {doneTasks.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        now={now}
                        onToggleComplete={toggleComplete}
                        onToggleImportant={toggleImportant}
                        onToggleAlarm={toggleAlarm}
                        onEdit={setEditingTask}
                        onDelete={handleDeleteTask}
                      />
                    ))}
                  </div>
                )}
              </>
            )}

            {/* TAB 3: SETTINGS */}
            {activeTab === 'settings' && (
              <>
                {/* Gentle Alarm Sound Card */}
                <div className="glass-card rounded-3xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        Gentle Alarm Tone
                      </h2>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5">
                        Soft synthesized chimes — never harsh
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleTriggerPreviewAlarm}
                      className="glass-pill px-3 py-1.5 rounded-full text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Bell className="w-3.5 h-3.5" />
                      Preview
                    </button>
                  </div>

                  <div className="space-y-2">
                    {ALARM_PRESETS.map((preset) => {
                      const selected = settings.soundPreset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            triggerLightHaptic();
                            updateSettings({ soundPreset: preset.id, muted: false });
                            playGentleAlarm(preset.id, settings.volume);
                          }}
                          className={`w-full text-left px-3.5 py-3 rounded-2xl border flex items-center justify-between transition-all active:scale-[0.985] ${
                            selected
                              ? 'bg-sky-500/12 border-sky-400/30'
                              : 'bg-[var(--input-bg)] border-[var(--card-border)] hover:border-[var(--card-border-hover)]'
                          }`}
                        >
                          <div>
                            <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)]">
                              {preset.label}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {preset.description}
                            </p>
                          </div>
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-sky-400/20 text-sky-400 dark:text-sky-300'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            <Play className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Volume Slider */}
                  <div className="pt-2 border-t border-[var(--card-border)]">
                    <div className="flex items-center justify-between text-xs mb-2.5">
                      <span className="text-[var(--text-secondary)]">Chime Volume</span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={settings.volume}
                      onChange={(e) =>
                        updateSettings({ volume: Number(e.target.value), muted: false })
                      }
                      className="w-full zdots-slider cursor-pointer"
                    />
                  </div>
                </div>

                {/* Appearance & Notifications */}
                <div className="glass-card rounded-3xl p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {settings.theme === 'dark' ? (
                        <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
                      ) : (
                        <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                      )}
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {settings.theme === 'dark' ? 'OLED Dark' : 'Light Frosted'}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {settings.theme === 'dark'
                            ? 'Pure #000000 pitch black · Battery Saver'
                            : 'Clean airy frosted glass surface'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        triggerLightHaptic();
                        updateSettings({
                          theme: settings.theme === 'dark' ? 'light' : 'dark',
                        });
                      }}
                      className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text-primary)] shrink-0"
                    >
                      {settings.theme === 'dark' ? 'Light' : 'OLED Dark'}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--card-border)]">
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {isNativeApp() ? 'Android Background Alarms' : 'Browser Notifications'}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {isNativeApp()
                          ? 'Ring reminders even when screen is off'
                          : 'Show desktop pop-up while on another tab'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleNotificationToggle}
                      aria-pressed={settings.notificationsEnabled}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 active:scale-95 ${
                        settings.notificationsEnabled
                          ? 'bg-sky-500 justify-end'
                          : 'bg-zinc-900/15 dark:bg-white/15 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow transition-transform" />
                    </button>
                  </div>
                </div>

                {/* Local Storage Backup */}
                <div className="glass-card rounded-3xl p-5 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Local Data
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Saved 100% locally on your device. Export anytime as JSON.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerLightHaptic();
                        exportBackup();
                        showToast('Backup exported');
                      }}
                      className="glass-pill flex-1 py-2 px-3 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-pill flex-1 py-2 px-3 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import JSON
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="application/json"
                      onChange={handleImportFile}
                      className="hidden"
                    />
                  </div>

                  {importStatus && (
                    <p className="text-xs text-sky-400 text-center">{importStatus}</p>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Subtle bottom fade scrim so scrolling cards tuck cleanly under the floating nav */}
      <div className="bottom-scroll-scrim" aria-hidden="true" />

      {/* Subtle Non-Blocking Toast (with Undo for Delete) */}
      {toast && (
        <div className="toast-pill glass-modal rounded-full px-4 py-2 flex items-center gap-3 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap">
          <span>{toast.message}</span>
          {toast.undoTask && (
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                restoreTask(toast.undoTask!);
                setToast(null);
              }}
              className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-semibold"
            >
              <RotateCcw className="w-3 h-3" />
              Undo
            </button>
          )}
        </div>
      )}

      {/* Floating Matte Frosted-Glass Liquid Bottom Navigation Bar (untouched) */}
      <FloatingBottomNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        activeAlarmCount={activeAlarmBadgeCount}
      />

      {/* Task Edit Modal */}
      <TaskEditModal
        task={editingTask}
        onClose={() => setEditingTask(null)}
        onSave={updateTask}
        onDelete={handleDeleteTask}
      />

      {/* Gentle Alarm Ringing Modal */}
      <AlarmModal
        task={displayedAlarm}
        extraCount={activeAlarm ? pendingRingCount : 1}
        onSnooze={(id, minutes) => {
          if (previewAlarm && id === previewAlarm.id) {
            setPreviewAlarm(null);
            return;
          }
          snoozeTask(id, minutes);
          dismissCurrent();
          showToast(`Snoozed ${minutes}m`);
        }}
        onMarkDone={(id) => {
          if (previewAlarm && id === previewAlarm.id) {
            setPreviewAlarm(null);
            return;
          }
          toggleComplete(id);
          dismissCurrent();
          showToast('Task completed');
        }}
        onDismiss={() => {
          if (activeAlarm) dismissCurrent();
          else setPreviewAlarm(null);
        }}
      />
    </div>
  );
}
