import { useEffect, useState } from 'react';
import { Bell, Star, Trash2, X } from 'lucide-react';
import type { Task } from '../types/task';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '../utils/dateUtils';
import { triggerLightHaptic } from '../utils/nativeBridge';

interface TaskEditModalProps {
  task: Task | null;
  onClose: () => void;
  onSave: (
    id: string,
    patch: Partial<Pick<Task, 'title' | 'note' | 'important' | 'alarmAt' | 'alarmEnabled'>>
  ) => void;
  onDelete: (id: string) => void;
}

export function TaskEditModal({ task, onClose, onSave, onDelete }: TaskEditModalProps) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [important, setImportant] = useState(false);
  const [alarmAt, setAlarmAt] = useState<number | null>(null);
  const [alarmEnabled, setAlarmEnabled] = useState(false);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title);
    setNote(task.note);
    setImportant(task.important);
    setAlarmAt(task.alarmAt);
    setAlarmEnabled(task.alarmEnabled);
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [task, onClose]);

  if (!task) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    triggerLightHaptic();
    onSave(task.id, {
      title: title.trim(),
      note: note.trim(),
      important,
      alarmAt,
      alarmEnabled: alarmAt !== null ? alarmEnabled : false,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm modal-backdrop-in"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="glass-modal w-full max-w-md max-h-[88dvh] overflow-y-auto no-scrollbar rounded-3xl p-5 space-y-4 modal-sheet-in"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            Edit Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--pill-bg)] active:scale-90 transition-transform"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
              Task
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-2xl text-sm bg-[var(--input-bg)] border border-[var(--card-border)] text-[var(--text-primary)] focus:outline-none focus:border-sky-400/40"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
              Note
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional details..."
              className="w-full px-3.5 py-2.5 rounded-2xl text-sm bg-[var(--input-bg)] border border-[var(--card-border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-sky-400/40 resize-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-medium text-[var(--text-muted)] inline-flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-sky-400" />
                Gentle Alarm
              </label>
              {alarmAt && (
                <button
                  type="button"
                  onClick={() => {
                    setAlarmAt(null);
                    setAlarmEnabled(false);
                  }}
                  className="text-[11px] text-rose-400 hover:text-rose-300"
                >
                  Remove
                </button>
              )}
            </div>

            <input
              type="datetime-local"
              value={alarmAt ? toDateTimeLocalValue(alarmAt) : ''}
              onChange={(e) => {
                const next = fromDateTimeLocalValue(e.target.value);
                setAlarmAt(next);
                setAlarmEnabled(next !== null);
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl text-sm bg-[var(--input-bg)] border border-[var(--card-border)] text-[var(--text-primary)] focus:outline-none focus:border-sky-400/40"
            />

            <div className="flex items-center gap-1.5 flex-wrap">
              {[5, 15, 30, 60].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    triggerLightHaptic();
                    setAlarmAt(Date.now() + m * 60 * 1000);
                    setAlarmEnabled(true);
                  }}
                  className="glass-pill px-2.5 py-1 rounded-full text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  +{m < 60 ? `${m}m` : '1h'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                triggerLightHaptic();
                setImportant((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors active:scale-95 ${
                important
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-300'
                  : 'glass-pill text-[var(--text-secondary)]'
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={important ? 'currentColor' : 'none'} />
              Important
            </button>

            {alarmAt && (
              <button
                type="button"
                onClick={() => {
                  triggerLightHaptic();
                  setAlarmEnabled((v) => !v);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors active:scale-95 ${
                  alarmEnabled
                    ? 'bg-sky-500/15 border-sky-500/30 text-sky-600 dark:text-sky-300'
                    : 'glass-pill text-[var(--text-muted)]'
                }`}
              >
                {alarmEnabled ? 'Alarm On' : 'Alarm Paused'}
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--card-border)]">
          <button
            type="button"
            onClick={() => {
              triggerLightHaptic();
              onDelete(task.id);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-rose-400 hover:bg-rose-500/10 transition-colors active:scale-95"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-full text-xs font-semibold bg-indigo-500 hover:bg-indigo-400 text-white shadow-lg shadow-indigo-500/20 transition-colors active:scale-95"
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
