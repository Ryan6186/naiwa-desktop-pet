import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LocalFocusPill } from '../LocalFocusPill';
import { LocalGrowthModal, buildPoemCardSvg } from '../LocalGrowthModal';
import { LocalSettingsModal } from '../LocalSettingsModal';
import { BUILTIN_POEMS } from '../../pet/poems';
import {
  DEFAULT_MOTIVATION_PREFERENCES,
  type MotivationDashboardResponse,
} from '../../pet/types';

const DEMO_DASHBOARD: MotivationDashboardResponse = {
  today_iso: '2026-12-26',
  streak_days: 3,
  longest_streak: 5,
  freeze_cards: 0,
  freeze_max: 2,
  checked_in_today: true,
  warmup_done_today: false,
  total_xp: 140,
  pet_level: 2,
  pet_level_xp: 40,
  pet_next_level_xp: 150,
  pet_mood: 92,
  pet_snacks: 4,
  pet_title: '初见奶娃',
  poem: BUILTIN_POEMS[0],
  warmup: {
    id: 'offline',
    discipline_key: 'general',
    discipline_label: '离线陪伴模式',
    prompt: '',
    options: [],
    answer_index: 0,
    explanation: '',
    estimated_sec: 0,
  },
  favorite_poem_ids: [BUILTIN_POEMS[0].id],
  favorite_poems: [BUILTIN_POEMS[0]],
  heatmap: [],
  prefs: { ...DEFAULT_MOTIVATION_PREFERENCES },
  reminder_due_now: false,
  revision: 2,
};

describe('lightweight offline desktop UI shell components', () => {
  it('renders LocalFocusPill with interactive hit-target, countdown & controls', () => {
    const html = renderToStaticMarkup(
      createElement(LocalFocusPill, {
        remainingSec: 275,
        paused: false,
        onTogglePause: vi.fn(),
        onCancel: vi.fn(),
        onFinishNow: vi.fn(),
      }),
    );
    expect(html).toContain('data-naiwa-interactive="true"');
    expect(html).toContain('04:35');
    expect(html).toContain('微专注陪读');
  });

  it('renders LocalGrowthModal with level, mood, snacks, favorites, and SVG poem card builder', () => {
    const html = renderToStaticMarkup(
      createElement(LocalGrowthModal, {
        open: true,
        dashboard: DEMO_DASHBOARD,
        onToggleFavorite: vi.fn(),
        onFeedSnack: vi.fn(),
        onClose: vi.fn(),
      }),
    );
    expect(html).toContain('data-naiwa-interactive="true"');
    expect(html).toContain('Lv.2');
    expect(html).toContain('初见奶娃');
    expect(html).toContain('导出今日诗签');
    expect(html).toContain(BUILTIN_POEMS[0].line);

    const svg = buildPoemCardSvg(DEMO_DASHBOARD);
    expect(svg).toContain('<svg');
    expect(svg).toContain('奶蛙桌宠');
    expect(svg).toContain(BUILTIN_POEMS[0].line);
  });

  it('renders LocalSettingsModal with Light/Sepia/Dark theme switch, sound, style, and reset controls', () => {
    const html = renderToStaticMarkup(
      createElement(LocalSettingsModal, {
        open: true,
        theme: 'sepia',
        prefs: DEFAULT_MOTIVATION_PREFERENCES,
        isElectron: true,
        autoLaunch: false,
        onChangeTheme: vi.fn(),
        onToggleSound: vi.fn(),
        onToggleStyle: vi.fn(),
        onToggleAutoLaunch: vi.fn(),
        onResetPosition: vi.fn(),
        onResetData: vi.fn(),
        onClose: vi.fn(),
      }),
    );
    expect(html).toContain('data-naiwa-interactive="true"');
    expect(html).toContain('外观主题');
    expect(html).toContain('开机自动启动');
    expect(html).toContain('重置桌宠位置');
    expect(html).toContain('timerring/codex-pet-naiwa');
  });
});
