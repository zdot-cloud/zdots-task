import { useEffect } from 'react';
import { BellRing, Check, Clock, X } from 'lucide-react';
import type { Task } from '../types/task';
import { formatTimeOnly } from '../utils/dateUtils';
import { triggerLightHaptic } from '../utils/nativeBridge';

interface AlarmModalProps {
  task: Task | null;
  extraCount: number;
  onSnooze: (id: string, minutes: number) => void;
  onMarkDone: (id: string) => void;
  onDismiss: () => void;
}

export function AlarmModal({
  task,
  extraCount,
  onSnooze,
  onMarkDone,
  onDismiss,
}: AlarmModalProps) {
  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onDismiss]);

  if (!task) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-md modal-backdrop-in"
      onClick={onDismiss}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alarm-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="glass-modal w-full max-w-sm rounded-[2rem] p-6 text-center modal-sheet-in relative overflow-hidden"
      >
        {/* Soft glowing icon ring */}
        <div className="relative mx-auto w-16 h-16 flex items-center justify-center mb-4">
          <span className="alarm-halo absolute inset-0 rounded-full bg-sky-400/30 border border-sky-300/30" />
          <div className="relative w-12 h-12 rounded-full bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400 dark:text-sky-300">
            <BellRing className="w-5 h-5" />
          </div>
        </div>

        <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-sky-600 dark:text-sky-300/90">
          Gentle Reminder {task.alarmAt ? `· ${formatTimeOnly(task.alarmAt)}` : ''}
        </p>

        <h2
          id="alarm-modal-title"
          className="text-lg font-semibold text-[var(--text-primary)] mt-2 leading-snug break-words"
        >
          {task.title}
        </h2>

        {task.note && (
          <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
            {task.note}
          </p>
        )}

        {extraCount > 1 && (
          <p className="text-[11px] text-[var(--text-muted)] mt-2">
            +{extraCount - 1} more reminder waiting
          </p>
        )}

        {/* Primary Action: Mark Done */}
        <button
          type="button"
          onClick={() => {
            triggerLightHaptic();
            onMarkDone(task.id);
          }}
          className="mt-5 w-full py-2.5 px-4 rounded-full text-sm font-medium bg-emerald-500 hover:bg-emerald-400 text-white inline-flex items-center justify-center gap-2 transition-colors active:scale-97 shadow-lg shadow-emerald-500/20"
        >
          <Check className="w-4 h-4" />
          Mark Done
        </button>

        {/* Snooze & Dismiss */}
        <div className="grid grid-cols-3 gap-2 mt-2.5">
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              onSnooze(task.id, 5);
            }}
            className="glass-pill py-2 px-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-white/10 inline-flex items-center justify-center gap-1"
          >
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            5m
          </button>
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              onSnooze(task.id, 10);
            }}
            className="glass-pill py-2 px-2 rounded-full text-xs font-medium text-[var(--text-primary)] hover:bg-white/10 inline-flex items-center justify-center gap-1"
          >
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            10m
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="glass-pill py-2 px-2 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
}
