import { Bookmark, Cookie, Download, Flame, Heart, Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import type { MotivationDashboardResponse, PoemScene } from '../pet/types';

const SCENE_LABELS: Readonly<Record<PoemScene, string>> = {
  morning: '晨起破冰',
  sprint: '考前冲刺',
  calm: '静心研读',
  resilience: '韧性进阶',
  persist: '长期主义',
  night: '深夜陪伴',
};

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapChineseLines(text: string, maxCharsPerLine: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  if (clean.length <= maxCharsPerLine) return [clean];
  const punctIdx = clean.search(/[，。！？；：、]/);
  if (punctIdx >= 4 && punctIdx < clean.length - 2 && punctIdx <= maxCharsPerLine) {
    return [clean.slice(0, punctIdx + 1), clean.slice(punctIdx + 1).trim()];
  }
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += maxCharsPerLine) {
    lines.push(clean.slice(i, i + maxCharsPerLine));
  }
  return lines.slice(0, 3);
}

export function buildPoemCardSvg(dashboard: MotivationDashboardResponse): string {
  const { poem, streak_days, longest_streak, pet_level, pet_title, today_iso } = dashboard;
  const sceneLabel = SCENE_LABELS[poem.scene] ?? '静心研读';
  const poemLines = wrapChineseLines(`「${poem.line}」`, 18);
  const noteLines = wrapChineseLines(poem.note, 32);

  const poemTextNodes = poemLines
    .map(
      (line, idx) =>
        `<text x="64" y="${178 + idx * 44}" font-family="'Songti SC','STSong','Noto Serif CJK SC',Georgia,serif" font-size="30" font-weight="600" fill="#141413">${escapeXml(line)}</text>`,
    )
    .join('\n  ');

  const attrY = 178 + poemLines.length * 44 + 8;
  const noteBaseY = attrY + 34;
  const noteNodes = noteLines
    .map(
      (line, idx) =>
        `<text x="64" y="${noteBaseY + idx * 24}" font-family="'PingFang SC','Noto Sans SC',-apple-system,sans-serif" font-size="15" fill="#52504A">${escapeXml(line)}</text>`,
    )
    .join('\n  ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="760" height="440" viewBox="0 0 760 440">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FAF9F5"/>
      <stop offset="52%" stop-color="#F5F3EC"/>
      <stop offset="100%" stop-color="#EEF2FA"/>
    </linearGradient>
    <radialGradient id="glow1" cx="18%" cy="10%" r="55%">
      <stop offset="0%" stop-color="#C3D4FA" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#C3D4FA" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="86%" cy="90%" r="50%">
      <stop offset="0%" stop-color="#FBD6D1" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#FBD6D1" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="760" height="440" rx="28" fill="url(#bg)"/>
  <rect x="0" y="0" width="760" height="440" rx="28" fill="url(#glow1)"/>
  <rect x="0" y="0" width="760" height="440" rx="28" fill="url(#glow2)"/>
  <rect x="24" y="24" width="712" height="392" rx="22" fill="#FFFFFF" fill-opacity="0.82" stroke="#DDD7CD" stroke-width="1"/>
  <rect x="64" y="58" width="96" height="30" rx="15" fill="#FEF3C7"/>
  <text x="112" y="78" text-anchor="middle" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="13" font-weight="600" fill="#B45309">${escapeXml(sceneLabel)}</text>
  <text x="696" y="78" text-anchor="end" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="13" font-weight="500" fill="#52504A">${escapeXml(today_iso)} · 奶蛙桌宠今日学习签</text>
  ${poemTextNodes}
  <text x="64" y="${attrY}" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="15" font-weight="600" fill="#162E4D">《${escapeXml(poem.title.replace(/^《+|》+$/g, ''))}》 · ${escapeXml(poem.dynasty)}·${escapeXml(poem.author)}</text>
  ${noteNodes}
  <line x1="64" y1="344" x2="696" y2="344" stroke="#E5E0D6" stroke-width="1"/>
  <text x="64" y="382" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="14" font-weight="600" fill="#162E4D">连续陪伴 ${streak_days} 天 · 最长连击 ${longest_streak} 天</text>
  <text x="696" y="382" text-anchor="end" font-family="'PingFang SC','Noto Sans SC',sans-serif" font-size="13" font-weight="500" fill="#52504A">奶娃 Lv.${pet_level} · ${escapeXml(pet_title)}</text>
</svg>`;
}

export interface LocalGrowthModalProps {
  open: boolean;
  dashboard: MotivationDashboardResponse | null;
  onToggleFavorite: (poemId: string, nextFav: boolean) => void;
  onFeedSnack: () => void;
  onClose: () => void;
}

export function LocalGrowthModal({
  open,
  dashboard,
  onToggleFavorite,
  onFeedSnack,
  onClose,
}: LocalGrowthModalProps) {
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !dashboard) return null;

  const xpPct =
    dashboard.pet_next_level_xp > 0
      ? Math.min(100, Math.round((dashboard.pet_level_xp / dashboard.pet_next_level_xp) * 100))
      : 0;
  const moodPct = Math.max(0, Math.min(100, Math.round(dashboard.pet_mood)));
  const isTodayFav = dashboard.favorite_poem_ids.includes(dashboard.poem.id);

  const handleExportSvg = () => {
    const svg = buildPoemCardSvg(dashboard);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `naiwa-poem-${dashboard.today_iso}.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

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
        aria-label="奶蛙成长档案与诗签"
        className="ds-naiwa-bubble flex max-h-[82vh] w-full max-w-[440px] flex-col overflow-hidden rounded-[24px] p-4"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--color-foreground)]">
              成长档案与诗签
            </h2>
            <p className="text-[11.5px] text-[var(--color-muted-foreground)]">
              本地离线记录 · 奶娃 Lv.{dashboard.pet_level} {dashboard.pet_title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭成长档案"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
          {/* Stats strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-2.5 dark:bg-white/[0.04]">
              <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
                <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                连续陪伴
              </div>
              <div className="ds-tabular mt-1 text-[16px] font-semibold text-[var(--color-foreground)]">
                {dashboard.streak_days} 天
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-2.5 dark:bg-white/[0.04]">
              <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
                <Heart className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                当前心情
              </div>
              <div className="ds-tabular mt-1 text-[16px] font-semibold text-[var(--color-foreground)]">
                {moodPct}%
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-2.5 dark:bg-white/[0.04]">
              <div className="flex items-center gap-1 text-[11px] text-[var(--color-muted-foreground)]">
                <Cookie className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                零食库存
              </div>
              <div className="ds-tabular mt-1 text-[16px] font-semibold text-[var(--color-foreground)]">
                × {dashboard.pet_snacks}
              </div>
            </div>
          </div>

          {/* Level & Feed */}
          <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-3 dark:bg-white/[0.04]">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-[var(--color-foreground)]">
                Lv.{dashboard.pet_level} · {dashboard.pet_title}
              </span>
              <span className="ds-tabular text-[11px] text-[var(--color-muted-foreground)]">
                {dashboard.pet_level_xp} / {dashboard.pet_next_level_xp} XP
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/12">
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-300 dark:bg-emerald-400"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                每日打开自动补 1 份零食，完成 5 分钟专注再补 1 份
              </span>
              <button
                type="button"
                disabled={dashboard.pet_snacks <= 0}
                onClick={onFeedSnack}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11.5px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-45"
              >
                <Sparkles className="h-3 w-3" />
                投喂零食
              </button>
            </div>
          </div>

          {/* Daily Poem Card */}
          <div className="rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.025] p-3 dark:bg-white/[0.04]">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-200">
                今日诗签 · {SCENE_LABELS[dashboard.poem.scene] ?? '静心研读'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(dashboard.poem.id, !isTodayFav)}
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    isTodayFav
                      ? 'bg-amber-500/18 text-amber-800 dark:text-amber-200'
                      : 'text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)]'
                  }`}
                >
                  <Bookmark className="h-3 w-3" />
                  {isTodayFav ? '已收藏' : '收藏'}
                </button>
                <button
                  type="button"
                  onClick={handleExportSvg}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--ds-hairline)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
                >
                  <Download className="h-3 w-3" />
                  导出今日诗签
                </button>
              </div>
            </div>

            <p className="mt-2 font-serif text-[15px] font-semibold leading-relaxed text-[var(--color-foreground)]">
              「{dashboard.poem.line}」
            </p>
            <p className="mt-1 text-[11.5px] text-[var(--color-muted-foreground)]">
              {dashboard.poem.title} · {dashboard.poem.dynasty}·{dashboard.poem.author}
            </p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--color-muted-foreground)]">
              {dashboard.poem.note}
            </p>
          </div>

          {/* Favorite Poems List */}
          {dashboard.favorite_poems.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 text-[11.5px] font-semibold text-[var(--color-muted-foreground)]">
                收藏诗签（{dashboard.favorite_poems.length}）
              </div>
              {dashboard.favorite_poems.map((p) => (
                <div
                  key={p.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-[var(--ds-hairline)] bg-black/[0.02] px-2.5 py-2 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-[12.5px] font-medium text-[var(--color-foreground)]">
                      {p.line}
                    </p>
                    <p className="mt-0.5 text-[10.5px] text-[var(--color-muted-foreground)]">
                      {p.title} · {p.author}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`取消收藏 ${p.title}`}
                    onClick={() => onToggleFavorite(p.id, false)}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
