import { Bell, BellOff, Check, Pencil, Star, Trash2 } from 'lucide-react';
import type { Task } from '../types/task';
import { formatAlarmLabel, formatCountdown } from '../utils/dateUtils';

interface TaskItemProps {
  task: Task;
  now: number;
  onToggleComplete: (id: string) => void;
  onToggleImportant: (id: string) => void;
  onToggleAlarm: (id: string) => void;
  onEdit: (task: Task) => void;
  onDelete: (id: string) => void;
}

export function TaskItem({
  task,
  now,
  onToggleComplete,
  onToggleImportant,
  onToggleAlarm,
  onEdit,
  onDelete,
}: TaskItemProps) {
  const hasAlarm = task.alarmAt !== null;
  const isOverdue =
    hasAlarm && !task.completed && task.alarmEnabled && task.alarmAt! < now;

  return (
    <div className="glass-card glass-card-interactive card-slide-in group rounded-3xl px-4 py-3.5 flex items-start gap-3">
      {/* Minimal Circle Checkbox */}
      <button
        type="button"
        onClick={() => onToggleComplete(task.id)}
        aria-label={task.completed ? 'Mark as active' : 'Mark as completed'}
        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-all ${
          task.completed
            ? 'bg-emerald-500/80 border-emerald-400/70 text-white'
            : 'border-[var(--text-muted)]/60 hover:border-[var(--text-primary)]'
        }`}
      >
        {task.completed && <Check className="w-3 h-3" strokeWidth={3} />}
      </button>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onEdit(task)}
            className="text-left flex-1 min-w-0 focus:outline-none"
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

          {/* Subtle Action Buttons */}
          <div className="flex items-center gap-0.5 shrink-0 opacity-85 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            {!task.completed && (
              <button
                type="button"
                onClick={() => onToggleImportant(task.id)}
                title="Toggle important"
                className={`p-1.5 rounded-full transition-colors ${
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
              onClick={() => onEdit(task)}
              title="Edit task"
              className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              title="Delete task"
              className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-rose-400 transition-colors"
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
                onClick={() => !task.completed && onToggleAlarm(task.id)}
                title={task.alarmEnabled ? 'Pause alarm' : 'Enable alarm'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border transition-colors ${
                  task.completed || !task.alarmEnabled
                    ? 'bg-[var(--pill-bg)] border-[var(--pill-border)] text-[var(--text-muted)]'
                    : isOverdue
                    ? 'bg-rose-500/15 border-rose-500/25 text-rose-600 dark:text-rose-300'
                    : 'bg-sky-500/12 border-sky-500/25 text-sky-600 dark:text-sky-300'
                }`}
              >
                {task.alarmEnabled && !task.completed ? (
                  <Bell className="w-3 h-3" />
                ) : (
                  <BellOff className="w-3 h-3" />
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
}
