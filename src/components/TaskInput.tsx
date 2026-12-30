import { useState } from 'react';
import { Bell, Plus, Star, StickyNote, X } from 'lucide-react';
import {
  formatAlarmLabel,
  fromDateTimeLocalValue,
  toDateTimeLocalValue,
} from '../utils/dateUtils';
import { triggerLightHaptic } from '../utils/nativeBridge';

interface TaskInputProps {
  onAdd: (payload: {
    title: string;
    note?: string;
    important?: boolean;
    alarmAt?: number | null;
  }) => void;
  defaultOpenAlarm?: boolean;
  placeholder?: string;
}

export function TaskInput({
  onAdd,
  defaultOpenAlarm = false,
  placeholder = 'Add a task...',
}: TaskInputProps) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [important, setImportant] = useState(false);
  const [alarmAt, setAlarmAt] = useState<number | null>(null);
  const [showOptions, setShowOptions] = useState(defaultOpenAlarm);
  const [showNote, setShowNote] = useState(false);

  const setQuickAlarm = (minutesFromNow: number) => {
    triggerLightHaptic();
    setAlarmAt(Date.now() + minutesFromNow * 60 * 1000);
  };

  const setTomorrowMorning = () => {
    triggerLightHaptic();
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    setAlarmAt(d.getTime());
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    triggerLightHaptic();
    onAdd({
      title,
      note,
      important,
      alarmAt,
    });
    setTitle('');
    setNote('');
    setImportant(false);
    setAlarmAt(null);
    setShowNote(false);
    if (!defaultOpenAlarm) setShowOptions(false);
  };

  return (
    <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-3.5 sm:p-4">
      <div className="flex items-center gap-2.5">
        <button
          type="submit"
          aria-label="Add task"
          disabled={!title.trim()}
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform bg-[var(--pill-bg)] border border-[var(--pill-border)] text-[var(--text-primary)] disabled:opacity-35 active:scale-90"
        >
          <Plus className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onFocus={() => setShowOptions(true)}
          placeholder={placeholder}
          enterKeyHint="done"
          className="flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
        />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              setImportant((v) => !v);
            }}
            title="Mark important"
            aria-label="Mark important"
            aria-pressed={important}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
              important
                ? 'text-amber-400 bg-amber-400/15'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className="w-4 h-4" fill={important ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            title="Set gentle alarm"
            aria-label="Toggle alarm options"
            aria-expanded={showOptions}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors active:scale-90 ${
              alarmAt
                ? 'text-sky-400 bg-sky-400/15'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Bell className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Smooth CSS Grid-Row Collapse / Expand */}
      <div className={`smooth-collapse ${showOptions ? 'open' : ''}`}>
        <div>
          <div className="mt-3 pt-3 border-t border-[var(--card-border)] space-y-2.5">
            {showNote && (
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Short note (optional)..."
                className="w-full px-3 py-2 rounded-2xl text-xs bg-[var(--input-bg)] border border-[var(--card-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-400/40"
              />
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setQuickAlarm(15)}
                className="glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                +15m
              </button>
              <button
                type="button"
                onClick={() => setQuickAlarm(60)}
                className="glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={setTomorrowMorning}
                className="glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Tomorrow 9am
              </button>

              <label className="glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer">
                <Bell className="w-3 h-3 text-sky-400 shrink-0" />
                <input
                  type="datetime-local"
                  aria-label="Custom alarm time"
                  value={alarmAt ? toDateTimeLocalValue(alarmAt) : ''}
                  onChange={(e) => setAlarmAt(fromDateTimeLocalValue(e.target.value))}
                  className="bg-transparent text-[11px] text-[var(--text-primary)] focus:outline-none max-w-[146px]"
                />
              </label>

              <button
                type="button"
                onClick={() => setShowNote((v) => !v)}
                className={`glass-pill px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 ${
                  showNote ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <StickyNote className="w-3 h-3" />
                Note
              </button>

              {title.trim() && (
                <button
                  type="submit"
                  className="ml-auto px-3.5 py-1 rounded-full text-[11px] font-semibold bg-sky-500 text-white active:scale-95 transition-transform"
                >
                  Add
                </button>
              )}
            </div>

            {alarmAt && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-2xl bg-sky-500/10 border border-sky-400/20 text-xs card-enter">
                <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-300">
                  <Bell className="w-3.5 h-3.5 shrink-0" />
                  Gentle alarm:{' '}
                  <strong className="font-medium">{formatAlarmLabel(alarmAt)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setAlarmAt(null)}
                  aria-label="Clear alarm"
                  className="text-sky-600/70 dark:text-sky-300/70 hover:text-sky-500 dark:hover:text-sky-200 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
