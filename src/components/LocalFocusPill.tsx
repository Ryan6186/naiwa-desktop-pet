import { Check, Pause, Play, Timer, X } from 'lucide-react';

export interface LocalFocusPillProps {
  remainingSec: number;
  paused: boolean;
  onTogglePause: () => void;
  onCancel: () => void;
  onFinishNow: () => void;
}

function formatMmSs(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function LocalFocusPill({
  remainingSec,
  paused,
  onTogglePause,
  onCancel,
  onFinishNow,
}: LocalFocusPillProps) {
  return (
    <div
      data-naiwa-interactive="true"
      data-naiwa-focus-pill="true"
      role="status"
      aria-live="polite"
      className="ds-naiwa-bubble pointer-events-auto fixed top-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-full px-3.5 py-2 text-[12.5px] font-medium"
    >
      <Timer
        className={`h-4 w-4 shrink-0 ${paused ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-400'}`}
        aria-hidden="true"
      />
      <span className="text-[var(--color-muted-foreground)]">微专注陪读</span>
      <span className="ds-tabular font-semibold text-[var(--color-foreground)]">
        {formatMmSs(remainingSec)}
      </span>

      <div className="ml-1 flex items-center gap-1">
        <button
          type="button"
          onClick={onTogglePause}
          aria-label={paused ? '继续微专注' : '暂停微专注'}
          title={paused ? '继续' : '暂停'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
        >
          {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onFinishNow}
          aria-label="提前完成并领取奖励"
          title="完成专注"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-emerald-700 transition-colors hover:bg-emerald-500/12 dark:text-emerald-300"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onCancel}
          aria-label="取消微专注"
          title="取消"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
