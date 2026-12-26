import type { DesktopThemeMode } from '../lib/desktopBridge';

export type ThemeMode = DesktopThemeMode;
export type PoemScene = 'morning' | 'sprint' | 'calm' | 'resilience' | 'persist' | 'night';
export type PetStyleMode = 'quiet' | 'lively';

export const NAIWA_IDLE_ACTION_IDS = [
  'melt-puddle',
  'thunder-belly-laugh',
  'gravity-off',
  'soul-drift',
  'noodle-master',
  'patrol-inspect',
  'focus-gavel',
  'rubric-review',
  'pomodoro-sentinel',
  'recite-quiz',
] as const;

export type NaiwaIdleActionId = (typeof NAIWA_IDLE_ACTION_IDS)[number];

/** Persisted idle-slot preference: native breathing idle, random rotation, or one of 10 idle actions. */
export type PetIdleActionPreference = 'default' | 'random' | NaiwaIdleActionId;

const VALID_IDLE_ACTION_ID_SET = new Set<string>(NAIWA_IDLE_ACTION_IDS);

export function isValidNaiwaIdleActionId(value: unknown): value is NaiwaIdleActionId {
  return typeof value === 'string' && VALID_IDLE_ACTION_ID_SET.has(value);
}

export function normalizePetIdleActionPrefSafe(value: unknown): PetIdleActionPreference {
  if (value === 'default' || value === 'random') return value;
  if (isValidNaiwaIdleActionId(value)) return value;
  return 'default';
}

export interface MotivationPoem {
  id: string;
  line: string;
  title: string;
  author: string;
  dynasty: string;
  scene: PoemScene;
  note: string;
}

export interface WarmupQuizQuestion {
  id: string;
  discipline_key: string;
  discipline_label: string;
  prompt: string;
  options: string[];
  answer_index: number;
  explanation: string;
  estimated_sec: number;
}

export const NAIWA_MIN_PET_SCALE = 0.65;
export const NAIWA_MAX_PET_SCALE = 1.65;
export const NAIWA_DEFAULT_PET_SCALE = 1.0;

/** Clamp & round pet_scale to [0.65, 1.65] at 2-decimal half-up precision; fallback to 1.0. */
export function normalizePetScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return NAIWA_DEFAULT_PET_SCALE;
  }
  const clamped = Math.min(NAIWA_MAX_PET_SCALE, Math.max(NAIWA_MIN_PET_SCALE, value));
  const shifted = Number(`${clamped}e2`);
  return Number.isFinite(shifted)
    ? Math.round(shifted) / 100
    : Math.round(clamped * 100) / 100;
}

export interface MotivationPreferences {
  pet_enabled: boolean;
  pet_sound_enabled: boolean;
  daily_banner_enabled: boolean;
  daily_reminder_enabled: boolean;
  reminder_time: string;
  pet_style: PetStyleMode;
  pet_dock_x: number | null;
  pet_dock_y: number | null;
  pet_idle_action: PetIdleActionPreference;
  pet_scale: number;
}

export const DEFAULT_MOTIVATION_PREFERENCES: MotivationPreferences = {
  pet_enabled: true,
  pet_sound_enabled: true,
  daily_banner_enabled: true,
  daily_reminder_enabled: false,
  reminder_time: '20:30',
  pet_style: 'lively',
  pet_dock_x: null,
  pet_dock_y: null,
  pet_idle_action: 'default',
  pet_scale: NAIWA_DEFAULT_PET_SCALE,
};

export interface MotivationHeatmapDay {
  date: string;
  score: number;
  focus_minutes: number;
  quiz_answered: number;
  warmup_done: boolean;
}

export interface MotivationDashboardResponse {
  today_iso: string;
  streak_days: number;
  longest_streak: number;
  freeze_cards: number;
  freeze_max: number;
  checked_in_today: boolean;
  warmup_done_today: boolean;
  total_xp: number;
  pet_level: number;
  pet_level_xp: number;
  pet_next_level_xp: number;
  pet_mood: number;
  pet_snacks: number;
  pet_title: string;
  poem: MotivationPoem;
  warmup: WarmupQuizQuestion;
  favorite_poem_ids: string[];
  favorite_poems: MotivationPoem[];
  heatmap: MotivationHeatmapDay[];
  prefs: MotivationPreferences;
  reminder_due_now: boolean;
  revision?: number;
}

export type MotivationEventType =
  | 'warmup_answer'
  | 'quiz_answer'
  | 'focus_complete'
  | 'poem_favorite'
  | 'pet_feed'
  | 'pet_pat';

export interface MotivationEventRequest {
  event_type: MotivationEventType;
  question_id?: string;
  selected_index?: number;
  warmup_date?: string;
  is_correct?: boolean;
  focus_minutes?: number;
  poem_id?: string;
  source_id?: string;
  favorite?: boolean;
}

export interface MotivationEventResponse {
  ok: boolean;
  xp_delta: number;
  snacks_delta: number;
  mood_delta: number;
  streak_days: number;
  longest_streak: number;
  freeze_cards: number;
  checked_in_today: boolean;
  warmup_done_today: boolean;
  total_xp: number;
  pet_level: number;
  pet_level_xp: number;
  pet_next_level_xp: number;
  pet_mood: number;
  pet_snacks: number;
  pet_title: string;
  is_correct?: boolean | null;
  correct_index?: number | null;
  explanation?: string | null;
  today_heatmap_day?: MotivationHeatmapDay | null;
  revision?: number;
  message: string;
  favorite_poem_ids: string[];
}

export type NaiwaAnimState =
  | 'idle'
  | 'idle-performance'
  | 'running-right'
  | 'running-left'
  | 'waving'
  | 'jumping'
  | 'failed'
  | 'waiting'
  | 'running'
  | 'review'
  | 'look';

export type StudyPetEvent =
  | { type: 'page:welcome'; message?: string; poemLine?: string }
  | { type: 'quiz:correct'; streak?: number; xpDelta?: number }
  | { type: 'quiz:wrong'; encouragement?: string }
  | { type: 'warmup:correct'; xpDelta?: number }
  | { type: 'warmup:wrong' }
  | { type: 'focus:start'; durationMin?: number }
  | { type: 'focus:pause' }
  | { type: 'focus:complete'; durationMin?: number; xpDelta?: number }
  | { type: 'ai:thinking' }
  | { type: 'ai:done' }
  | { type: 'study:typing' }
  | { type: 'reminder:due'; message: string }
  | { type: 'pet:feed'; mood?: number }
  | { type: 'pet:poem'; poem: MotivationPoem };

export interface NaiwaDesktopPetProps {
  dashboard: MotivationDashboardResponse | null;
  prefs: MotivationPreferences;
  theme: ThemeMode;
  focusRunning: boolean;
  onStartQuickFocus: (minutes: number) => void;
  onOpenHeatmap: () => void;
  onOpenMotivationSettings: () => void;
  onPrefsUpdated: (next: MotivationPreferences) => void;
  onDashboardUpdated: (next: MotivationDashboardResponse) => void;
  onNotify: (msg: string) => void;
  onDraggingChange?: (dragging: boolean) => void;
}
