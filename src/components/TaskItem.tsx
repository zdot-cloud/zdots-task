import { memo, useState } from 'react';
import { Bell, BellOff, Check, Star, Trash2 } from 'lucide-react';
import type { Task } from '../types/task';
import { formatAlarmLabel, formatCountdown } from '../utils/dateUtils';
import { triggerLightHaptic } from '../utils/nativeBridge';

interface TaskItemProps {
  task: Task;
  now: number;
  onToggleComplete: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onToggleAlarm: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

export const TaskItem = memo(function TaskItem({
  task,
  now,
  onToggleComplete,
  onToggleImportant,
  onToggleAlarm,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const [animatingDone, setAnimatingDone] = useState(false);

  const hasAlarm = task.alarmAt !== null;
  const isOverdue =
    hasAlarm && !task.completed && task.alarmEnabled && task.alarmAt! < now;

  const handleCheck = () => {
    triggerLightHaptic();
    if (!task.completed) {
      setAnimatingDone(true);
      window.setTimeout(() => {
        onToggleComplete(task.id);
      }, 210);
      return;
    }
    onToggleComplete(task.id);
  };

  return (
    <div
      className={`glass-card glass-card-interactive card-enter group rounded-3xl px-4 py-3.5 flex items-start gap-3 ${
        animatingDone ? 'task-completing' : ''
      }`}
    >
      {/* Minimal Circle Checkbox with generous tap area */}
      <button
        type="button"
        onClick={handleCheck}
        aria-label={task.completed ? 'Mark as active' : 'Mark as completed'}
        className="mt-0.5 -m-1.5 p-1.5 rounded-full flex items-center justify-center shrink-0 focus:outline-none"
      >
        <span
          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all duration-200 ${
            task.completed || animatingDone
              ? 'bg-emerald-500 border-emerald-400 text-white scale-105'
              : 'border-[var(--text-muted)]/60 hover:border-[var(--text-primary)]'
          }`}
        >
          {(task.completed || animatingDone) && <Check className="w-3 h-3" strokeWidth={3} />}
        </span>
      </button>

      {/* Main Content (tap title/note to edit) */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onEdit(task)}
            className="text-left flex-1 min-w-0 focus:outline-none active:opacity-80 transition-opacity"
          >
            <p
              className={`text-sm sm:text-[15px] font-medium leading-snug break-words transition-colors ${
                task.completed
                  ? 'line-through text-[var(--text-muted)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {task.title}
            </p>
            {task.note && (
              <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed break-words">
                {task.note}
              </p>
            )}
          </button>

          {/* Clean, spacious Action Buttons (Star + Delete; tap row to Edit) */}
          <div className="flex items-center gap-0.5 shrink-0 -mr-1">
            {!task.completed && (
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  onToggleImportant(task.id);
                }}
                title="Toggle important"
                aria-label="Toggle important"
                className={`p-2 rounded-full transition-colors active:scale-90 ${
                  task.important
                    ? 'text-amber-400'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Star className="w-3.5 h-3.5" fill={task.important ? 'currentColor' : 'none'} />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                onDelete(task.id);
              }}
              title="Delete task"
              aria-label="Delete task"
              className="p-2 rounded-full text-[var(--text-muted)] hover:text-rose-400 transition-colors active:scale-90"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Minimal Meta Pills */}
        {(hasAlarm || (task.important && !task.completed)) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            {task.important && !task.completed && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-amber-500/15 border border-amber-500/25 text-amber-600 dark:text-amber-300">
                Important
              </span>
            )}

            {hasAlarm && (
              <button
                type="button"
                onClick={() => {
                  if (task.completed) return;
                  triggerLightHaptic();
                  onToggleAlarm(task.id);
                }}
                title={task.alarmEnabled ? 'Pause alarm' : 'Enable alarm'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors active:scale-95 ${
                  task.completed || !task.alarmEnabled
                    ? 'bg-[var(--pill-bg)] border-[var(--pill-border)] text-[var(--text-muted)]'
                    : isOverdue
                    ? 'bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-300'
                    : 'bg-sky-500/12 border-sky-500/25 text-sky-600 dark:text-sky-300'
                }`}
              >
                {task.alarmEnabled && !task.completed ? (
                  <Bell className="w-3 h-3 shrink-0" />
                ) : (
                  <BellOff className="w-3 h-3 shrink-0" />
                )}
                <span>{formatAlarmLabel(task.alarmAt!, now)}</span>
                {task.alarmEnabled && !task.completed && (
                  <span className="opacity-75">· {formatCountdown(task.alarmAt!, now)}</span>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
