import { ChevronDown, ChevronRight, Maximize2, Minus, Plus } from 'lucide-react';
import { type CSSProperties, useState } from 'react';
import {
  NAIWA_DEFAULT_PET_SCALE,
  NAIWA_MAX_PET_SCALE,
  NAIWA_MIN_PET_SCALE,
  normalizePetScale,
} from './types';

export type NaiwaScaleTierLabel = '小巧' | '标准' | '加大' | '特大';

export interface NaiwaSizePreset {
  scale: number;
  percent: number;
  label: NaiwaScaleTierLabel;
}

export const NAIWA_SIZE_STEP = 0.05;

export const NAIWA_SIZE_PRESETS: readonly NaiwaSizePreset[] = [
  { scale: 0.75, percent: 75, label: '小巧' },
  { scale: 1.0, percent: 100, label: '标准' },
  { scale: 1.25, percent: 125, label: '加大' },
  { scale: 1.5, percent: 150, label: '特大' },
];

export function getNaiwaScaleTierLabel(scale: number): NaiwaScaleTierLabel {
  const safe = normalizePetScale(scale);
  if (safe < 0.9) return '小巧';
  if (safe <= 1.12) return '标准';
  if (safe <= 1.37) return '加大';
  return '特大';
}

export function formatNaiwaScalePercent(scale: number): number {
  return Math.round(normalizePetScale(scale) * 100);
}

export interface NaiwaSizeControlModuleProps {
  scale?: number;
  onChangeScale: (nextScale: number, commitMode?: 'live' | 'immediate') => void;
  onCommitScale?: (finalScale: number) => void;
  defaultExpanded?: boolean;
}

/**
 * 「桌宠大小」module inside Naiwa's quick-action popover.
 * Mounted strictly between「待机动作」and「雷霆笑声」; supports 4 quick presets,
 * native accessible range slider (`0.65..1.65`), and `-`/`+` fine steppers.
 */
export function NaiwaSizeControlModule({
  scale = NAIWA_DEFAULT_PET_SCALE,
  onChangeScale,
  onCommitScale,
  defaultExpanded = false,
}: NaiwaSizeControlModuleProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const safeScale = normalizePetScale(scale);
  const percent = formatNaiwaScalePercent(safeScale);
  const tierLabel = getNaiwaScaleTierLabel(safeScale);
  const progressPct = Math.round(
    ((safeScale - NAIWA_MIN_PET_SCALE) / (NAIWA_MAX_PET_SCALE - NAIWA_MIN_PET_SCALE)) * 1000,
  ) / 10;

  const canStepDown = safeScale > NAIWA_MIN_PET_SCALE + 0.001;
  const canStepUp = safeScale < NAIWA_MAX_PET_SCALE - 0.001;

  const handleStep = (delta: number) => {
    const next = normalizePetScale(Math.round((safeScale + delta) * 100) / 100);
    if (Math.abs(next - safeScale) < 0.001) return;
    onChangeScale(next, 'immediate');
  };

  return (
    <div className="my-0.5 rounded-2xl" data-naiwa-size-module="true">
      <button
        type="button"
        data-naiwa-action="pet-size"
        aria-expanded={expanded}
        aria-controls="naiwa-size-control-panel"
        onClick={() => setExpanded((prev) => !prev)}
        className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
          expanded
            ? 'bg-[var(--ds-subtle-hover)] text-[var(--color-foreground)]'
            : 'text-[var(--color-foreground)] hover:bg-[var(--ds-subtle-hover)]'
        }`}
      >
        <Maximize2
          className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300"
          aria-hidden="true"
        />
        <span className="shrink-0">桌宠大小</span>
        <span
          data-naiwa-size-badge="true"
          className="ds-tabular ml-auto inline-flex items-center gap-1 rounded-full border border-sky-500/20 bg-sky-500/10 px-2 py-0.5 text-[10.5px] font-semibold text-sky-800 dark:border-sky-400/25 dark:bg-sky-400/14 dark:text-sky-200"
        >
          <span>{percent}%</span>
          <span className="opacity-65">·</span>
          <span>{tierLabel}</span>
        </span>
        {expanded ? (
          <ChevronDown
            className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
        ) : (
          <ChevronRight
            className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]"
            aria-hidden="true"
          />
        )}
      </button>

      {expanded && (
        <div
          id="naiwa-size-control-panel"
          role="region"
          aria-label="桌宠大小调节"
          data-naiwa-size-panel="true"
          className="mt-1.5 rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.02] p-2 dark:bg-white/[0.03]"
        >
          {/* 4 quick size preset pills */}
          <div className="grid grid-cols-4 gap-1" role="group" aria-label="快捷缩放预设">
            {NAIWA_SIZE_PRESETS.map((preset) => {
              const active = Math.abs(safeScale - preset.scale) < 0.005;
              return (
                <button
                  key={preset.scale}
                  type="button"
                  data-naiwa-size-preset={String(preset.scale)}
                  aria-pressed={active}
                  onClick={() => onChangeScale(preset.scale, 'immediate')}
                  className={`flex min-h-[34px] flex-col items-center justify-center rounded-xl border px-1 py-1 leading-tight transition-colors ${
                    active
                      ? 'border-sky-600/40 bg-sky-500/14 text-sky-900 dark:border-sky-400/40 dark:bg-sky-400/18 dark:text-sky-100'
                      : 'border-[var(--ds-hairline)] text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]'
                  }`}
                >
                  <span className="ds-tabular text-[11px] font-semibold">{preset.percent}%</span>
                  <span className="mt-0.5 text-[9.5px] font-medium opacity-85">{preset.label}</span>
                </button>
              );
            })}
          </div>

          {/* Fine stepper + native accessible range slider */}
          <div className="mt-2 flex items-center gap-1.5">
            <button
              type="button"
              data-naiwa-size-step="down"
              aria-label="缩小桌宠 5%"
              disabled={!canStepDown}
              onClick={() => handleStep(-NAIWA_SIZE_STEP)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--ds-hairline)] bg-[var(--color-card)]/70 text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <input
              type="range"
              data-naiwa-size-slider="true"
              aria-label="调节桌宠缩放比例"
              aria-valuetext={`${percent}% ${tierLabel}`}
              min={NAIWA_MIN_PET_SCALE}
              max={NAIWA_MAX_PET_SCALE}
              step={NAIWA_SIZE_STEP}
              value={safeScale}
              style={{ '--slider-progress': `${progressPct}%` } as CSSProperties}
              onChange={(e) => {
                const parsed = Number.parseFloat(e.target.value);
                if (Number.isFinite(parsed)) {
                  onChangeScale(normalizePetScale(parsed), 'live');
                }
              }}
              onPointerUp={(e) => {
                const parsed = Number.parseFloat(e.currentTarget.value);
                if (Number.isFinite(parsed)) {
                  onCommitScale?.(normalizePetScale(parsed));
                }
              }}
              onKeyUp={(e) => {
                const parsed = Number.parseFloat(e.currentTarget.value);
                if (Number.isFinite(parsed)) {
                  onCommitScale?.(normalizePetScale(parsed));
                }
              }}
              className="ds-naiwa-size-slider flex-1"
            />

            <button
              type="button"
              data-naiwa-size-step="up"
              aria-label="放大桌宠 5%"
              disabled={!canStepUp}
              onClick={() => handleStep(NAIWA_SIZE_STEP)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[var(--ds-hairline)] bg-[var(--color-card)]/70 text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="ds-tabular mt-1 flex items-center justify-between px-0.5 text-[10px] text-[var(--color-muted-foreground)]">
            <span>65%</span>
            <span>实时缩放 · 自动防越界</span>
            <span>165%</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default NaiwaSizeControlModule;
