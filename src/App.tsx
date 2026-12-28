import { useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Download,
  Moon,
  Play,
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
    subtitle: 'Sound & Glass',
    orb1: '#d946ef',
    orb2: '#6366f1',
    index: 3,
  },
};

export default function App() {
  const {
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
  } = useTasks();

  const [activeTab, setActiveTab] = useState<TabId>('tasks');
  const [slideDir, setSlideDir] = useState<'right' | 'left'>('right');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [previewAlarm, setPreviewAlarm] = useState<Task | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollViewportRef = useRef<HTMLDivElement | null>(null);

  const handleTabChange = (nextTab: TabId) => {
    if (nextTab === activeTab) return;
    const prevIdx = TAB_META[activeTab].index;
    const nextIdx = TAB_META[nextTab].index;
    setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
    setActiveTab(nextTab);
    scrollViewportRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const { now, activeAlarm, pendingRingCount, dismissCurrent } = useAlarmEngine({
    tasks,
    settings,
    onMarkTriggered: markAlarmTriggered,
  });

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
      .sort((a, b) => (a.alarmAt ?? 0) - (b.alarmAt ?? 0));
  }, [tasks]);

  const upcomingAlarms = useMemo(() => {
    return alarmTasks.filter((t) => t.alarmEnabled && (t.alarmAt ?? 0) > now);
  }, [alarmTasks, now]);

  const nextAlarm = upcomingAlarms[0] ?? null;

  const doneTasks = useMemo(() => {
    return tasks
      .filter((t) => t.completed)
      .sort((a, b) => (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt));
  }, [tasks]);

  const currentMeta = TAB_META[activeTab];

  const handleNotificationToggle = async () => {
    if (settings.notificationsEnabled) {
      updateSettings({ notificationsEnabled: false });
      return;
    }
    const granted = await requestNativeNotificationPermission();
    updateSettings({ notificationsEnabled: granted });
  };

  const handleTriggerPreviewAlarm = () => {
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
    const text = await file.text();
    const ok = importBackup(text);
    setImportStatus(ok ? 'Backup restored locally.' : 'Invalid backup file.');
    e.target.value = '';
    window.setTimeout(() => setImportStatus(null), 3000);
  };

  const displayedAlarm = activeAlarm ?? previewAlarm;

  return (
    <div className="h-full w-full relative">
      {/* Ambient frosted-glass background orbs (visible in Light mode; hidden on OLED Dark) */}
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

      {/* Native-smooth scrollable viewport container (fixes Android scrolling) */}
      <div ref={scrollViewportRef} className="app-scroll-viewport no-scrollbar">
        <main className="max-w-xl mx-auto px-5 safe-top pb-40 min-h-full flex flex-col">
          {/* Minimal Top Header */}
          <header className="flex items-center justify-between mb-7">
            <div className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="ZdotsTask"
                className="w-9 h-9 rounded-xl border border-white/10 shadow-sm shrink-0"
              />
              <div>
                <p className="text-[10.5px] font-medium uppercase tracking-[0.2em] text-[var(--text-muted)]">
                  {currentMeta.subtitle}
                </p>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight">
                  {currentMeta.title}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {nextAlarm && activeTab !== 'settings' && (
                <button
                  type="button"
                  onClick={() => handleTabChange('alarms')}
                  className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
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
              aria-label={settings.theme === 'dark' ? 'Switch to Light mode' : 'Switch to OLED Dark mode'}
              title={settings.theme === 'dark' ? 'OLED Dark (tap for Light)' : 'Light mode (tap for OLED Dark)'}
              className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {settings.theme === 'dark' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ muted: !settings.muted })}
              aria-label={settings.muted ? 'Unmute gentle alarms' : 'Mute gentle alarms'}
              title={settings.muted ? 'Alarms muted' : 'Gentle alarms active'}
              className="glass-pill w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {settings.muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Active Tab Content with Directional Slide Animation */}
        <div
          key={activeTab}
          className={`${slideDir === 'right' ? 'slide-from-right' : 'slide-from-left'} flex-1 space-y-4`}
        >
          {/* TAB 0: TASKS */}
          {activeTab === 'tasks' && (
            <>
              <TaskInput onAdd={addTask} placeholder="What needs to get done?" />

              {tasks.filter((t) => !t.completed).length > 2 && (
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
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between px-1 pt-1">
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
                <div className="glass-card rounded-3xl p-9 text-center space-y-2">
                  <Sparkles className="w-6 h-6 mx-auto text-indigo-400/80" />
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    {searchQuery ? 'No matching tasks' : 'All clear for now'}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {searchQuery
                      ? 'Try a different keyword.'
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
                      onDelete={deleteTask}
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
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-wider text-sky-400">
                    Next Gentle Alarm
                  </p>
                  {nextAlarm ? (
                    <>
                      <h2 className="text-base sm:text-lg font-semibold text-[var(--text-primary)] mt-1">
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
                  onClick={() => playGentleAlarm(settings.soundPreset, settings.volume)}
                  title="Test gentle chime"
                  className="glass-pill px-3.5 py-2 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0 hover:bg-white/10 transition-colors"
                >
                  <Play className="w-3.5 h-3.5 text-sky-400" />
                  Chime
                </button>
              </div>

              <TaskInput
                onAdd={addTask}
                defaultOpenAlarm
                placeholder="New task with gentle alarm..."
              />

              {alarmTasks.length === 0 ? (
                <div className="glass-card rounded-3xl p-8 text-center space-y-2">
                  <BellOff className="w-6 h-6 mx-auto text-[var(--text-muted)]" />
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Quiet schedule
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Keep this tab open in your browser so local alarms ring right on time.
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
                      onDelete={deleteTask}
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
                    onClick={clearCompleted}
                    className="glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear all
                  </button>
                )}
              </div>

              {doneTasks.length === 0 ? (
                <div className="glass-card rounded-3xl p-9 text-center space-y-2">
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
                      onDelete={deleteTask}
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
                <div className="flex items-center justify-between">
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
                    className="glass-pill px-3 py-1.5 rounded-full text-xs font-medium text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 transition-colors"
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
                          updateSettings({ soundPreset: preset.id, muted: false });
                          playGentleAlarm(preset.id, settings.volume);
                        }}
                        className={`w-full text-left px-3.5 py-3 rounded-2xl border flex items-center justify-between transition-all ${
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
                          className={`w-7 h-7 rounded-full flex items-center justify-center ${
                            selected
                              ? 'bg-sky-400/20 text-sky-300'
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
                  <div className="flex items-center justify-between text-xs mb-2">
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
                    className="w-full accent-sky-400 cursor-pointer"
                  />
                </div>
              </div>

              {/* Appearance & Notifications */}
              <div className="glass-card rounded-3xl p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    {settings.theme === 'dark' ? (
                      <Moon className="w-4 h-4 text-indigo-300" />
                    ) : (
                      <Sun className="w-4 h-4 text-amber-500" />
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
                    className="glass-pill px-3.5 py-1.5 rounded-full text-xs font-medium text-[var(--text-primary)]"
                  >
                    {settings.theme === 'dark' ? 'Light' : 'OLED Dark'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[var(--card-border)]">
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
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center ${
                      settings.notificationsEnabled
                        ? 'bg-sky-500/80 justify-end'
                        : 'bg-zinc-900/15 dark:bg-white/15 justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow" />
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
                    Saved 100% locally in your browser. Export anytime as JSON.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={exportBackup}
                    className="glass-pill flex-1 py-2 px-3 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:bg-white/10 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="glass-pill flex-1 py-2 px-3 rounded-full text-xs font-medium text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 hover:bg-white/10 transition-colors"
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

      {/* Floating Matte Frosted-Glass Liquid Bottom Navigation Bar */}
      <FloatingBottomNav
        activeTab={activeTab}
        onTabChange={handleTabChange}
        activeAlarmCount={upcomingAlarms.length}
      />

      {/* Task Edit Modal */}
      <TaskEditModal
        task={editingTask}
        onClose={() => setEditingTask(null)}
        onSave={updateTask}
        onDelete={deleteTask}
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
        }}
        onMarkDone={(id) => {
          if (previewAlarm && id === previewAlarm.id) {
            setPreviewAlarm(null);
            return;
          }
          toggleComplete(id);
          dismissCurrent();
        }}
        onDismiss={() => {
          if (activeAlarm) dismissCurrent();
          else setPreviewAlarm(null);
        }}
      />
    </div>
  );
}
