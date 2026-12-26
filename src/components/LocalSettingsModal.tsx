import {
  BookOpen,
  Eye,
  Moon,
  Power,
  RotateCcw,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import type { DesktopThemeMode } from '../lib/desktopBridge';
import type { MotivationPreferences } from '../pet/types';

export interface LocalSettingsModalProps {
  open: boolean;
  theme: DesktopThemeMode;
  prefs: MotivationPreferences;
  isElectron: boolean;
  autoLaunch: boolean;
  onChangeTheme: (theme: DesktopThemeMode) => void;
  onToggleSound: () => void;
  onToggleStyle: () => void;
  onToggleAutoLaunch: () => void;
  onResetPosition: () => void;
  onResetData: () => void;
  onClose: () => void;
}

const THEME_OPTIONS: ReadonlyArray<{ id: DesktopThemeMode; label: string }> = [
  { id: 'light', label: '浅色玻璃' },
  { id: 'sepia', label: '护眼纸感' },
  { id: 'dark', label: '深邃暗夜' },
];

export function LocalSettingsModal({
  open,
  theme,
  prefs,
  isElectron,
  autoLaunch,
  onChangeTheme,
  onToggleSound,
  onToggleStyle,
  onToggleAutoLaunch,
  onResetPosition,
  onResetData,
  onClose,
}: LocalSettingsModalProps) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-naiwa-interactive="true"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="奶蛙桌宠设置"
        className="ds-naiwa-bubble flex max-h-[82vh] w-full max-w-[400px] flex-col overflow-hidden rounded-[24px] p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--color-foreground)]">
              奶蛙桌宠设置
            </h2>
            <p className="text-[11.5px] text-[var(--color-muted-foreground)]">
              纯本地离线运行 · 偏好自动保存
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭设置"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5 text-[12.5px]">
          {/* Theme */}
          <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-3 dark:bg-white/[0.04]">
            <div className="mb-2 flex items-center gap-1.5 font-medium text-[var(--color-foreground)]">
              <Sun className="h-4 w-4 text-amber-600 dark:text-amber-300" />
              外观主题
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeTheme(opt.id)}
                    className={`rounded-xl border px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border-sky-600/40 bg-sky-500/14 text-sky-900 dark:border-sky-400/40 dark:bg-sky-400/18 dark:text-sky-100'
                        : 'border-[var(--ds-hairline)] text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-1.5 rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-2 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={onToggleSound}
              className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
            >
              {prefs.pet_sound_enabled ? (
                <Volume2 className="h-4 w-4 text-amber-600 dark:text-amber-300" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
              <span className="flex-1">奶蛙专属雷霆笑声</span>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {prefs.pet_sound_enabled ? '已开启' : '已静音'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleStyle}
              className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
            >
              {prefs.pet_style === 'lively' ? (
                <Eye className="h-4 w-4 text-sky-600 dark:text-sky-300" />
              ) : (
                <Moon className="h-4 w-4 text-slate-500 dark:text-slate-300" />
              )}
              <span className="flex-1">互动风格</span>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {prefs.pet_style === 'lively' ? '活力互动（眼神+巡逻）' : '静默陪读'}
              </span>
            </button>

            {isElectron && (
              <button
                type="button"
                onClick={onToggleAutoLaunch}
                className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
              >
                <Power className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span className="flex-1">开机自动启动</span>
                <span className="text-[11px] text-[var(--color-muted-foreground)]">
                  {autoLaunch ? '已开启' : '未开启'}
                </span>
              </button>
            )}
          </div>

          {/* Maintenance actions */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onResetPosition}
              className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[var(--ds-hairline)] px-2.5 py-1.5 text-[12px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重置桌宠位置
            </button>
            <button
              type="button"
              onClick={onResetData}
              className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/25 px-2.5 py-1.5 text-[12px] font-medium text-rose-700 transition-colors hover:bg-rose-500/10 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              恢复默认数据
            </button>
          </div>

          {/* Open-source MIT attribution */}
          <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.02] p-2.5 text-[10.5px] leading-relaxed text-[var(--color-muted-foreground)] dark:bg-white/[0.03]">
            <div className="mb-1 flex items-center gap-1 font-semibold text-[var(--color-foreground)]">
              <BookOpen className="h-3 w-3" />
              开源协议与素材致谢（MIT License）
            </div>
            <p>精灵图：timerring/codex-pet-naiwa · 状态机参考：crafter-station/petdex</p>
            <p>雷霆笑声音频：mosterpath/pet-nailong</p>
          </div>
        </div>
      </div>
    </div>
  );
}
