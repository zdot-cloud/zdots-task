export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function formatTimeOnly(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatAlarmLabel(timestamp: number, now = Date.now()): string {
  const d = new Date(timestamp);
  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(today.getDate() + 1);

  const timeStr = formatTimeOnly(timestamp);

  if (isSameDay(timestamp, today.getTime())) {
    return `Today, ${timeStr}`;
  }
  if (isSameDay(timestamp, tomorrow.getTime())) {
    return `Tomorrow, ${timeStr}`;
  }
  const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${dateStr}, ${timeStr}`;
}

export function formatCountdown(timestamp: number, now = Date.now()): string {
  const diffMs = timestamp - now;
  if (diffMs <= 0) {
    const pastMin = Math.floor(Math.abs(diffMs) / 60000);
    if (pastMin < 1) return 'Now';
    if (pastMin < 60) return `${pastMin}m ago`;
    const pastHours = Math.floor(pastMin / 60);
    if (pastHours < 24) return `${pastHours}h ago`;
    return 'Past';
  }

  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) return `in ${totalSec}s`;

  const totalMin = Math.ceil(diffMs / 60000);
  if (totalMin < 60) return `in ${totalMin}m`;

  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hours < 24) {
    return mins > 0 ? `in ${hours}h ${mins}m` : `in ${hours}h`;
  }

  const days = Math.floor(hours / 24);
  return `in ${days}d`;
}

export function toDateTimeLocalValue(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDateTimeLocalValue(value: string): number | null {
  if (!value) return null;
  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? null : parsed;
}
