import { BUILTIN_POEMS } from './poems';
import {
  DEFAULT_MOTIVATION_PREFERENCES,
  normalizePetIdleActionPrefSafe,
  normalizePetScale,
  type MotivationDashboardResponse,
  type MotivationEventRequest,
  type MotivationEventResponse,
  type MotivationPoem,
  type MotivationPreferences,
  type PoemScene,
  type ThemeMode,
  type WarmupQuizQuestion,
} from './types';

const PREFS_STORAGE_KEY = 'naiwa.pet.v1.prefs';
const STATE_STORAGE_KEY = 'naiwa.pet.v1.state';
const THEME_STORAGE_KEY = 'naiwa.pet.v1.theme';

const PET_MOOD_MIN = 30;
const PET_MOOD_MAX = 100;
const MAX_SNACKS = 99;
const INITIAL_SNACKS = 3;
const INITIAL_MOOD = 82;
const PROCESSED_SOURCE_IDS_CAP = 64;

const POEMS_BY_ID = new Map<string, MotivationPoem>(BUILTIN_POEMS.map((p) => [p.id, p]));

const EMPTY_WARMUP: WarmupQuizQuestion = {
  id: 'standalone-offline',
  discipline_key: 'general',
  discipline_label: '离线陪伴模式',
  prompt: '',
  options: [],
  answer_index: 0,
  explanation: '',
  estimated_sec: 0,
};

const PAT_LINES = [
  '奶娃捧腹大笑：哈哈好痒呀，拍拍肚子烦恼退散！',
  '奶娃元气满满：电量满格，随时陪你开启下一段专注～',
  '奶娃对你比心：今天哪怕只推进一小步，也很了不起！',
  '奶娃眨眨眼：保持好节奏，学完记得喝口水放松一下～',
] as const;

interface StoredLocalState {
  total_xp: number;
  pet_mood: number;
  pet_snacks: number;
  streak_days: number;
  longest_streak: number;
  last_checkin_date: string | null;
  favorite_poem_ids: string[];
  today_focus_minutes: number;
  today_focus_date: string;
  revision: number;
  processed_source_ids: string[];
}

let inMemoryPrefs: MotivationPreferences | null = null;
let inMemoryState: StoredLocalState | null = null;
let inMemoryTheme: ThemeMode = 'light';
let poemCursor = 0;

function getStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      return localStorage;
    }
  } catch {
    // Ignore restricted storage environments
  }
  return null;
}

function getLocalTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayIso(now = new Date()): string {
  const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return getLocalTodayIso(prev);
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function sanitizePrefs(raw: Partial<MotivationPreferences> | null | undefined): MotivationPreferences {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    pet_enabled:
      typeof src.pet_enabled === 'boolean'
        ? src.pet_enabled
        : DEFAULT_MOTIVATION_PREFERENCES.pet_enabled,
    pet_sound_enabled:
      typeof src.pet_sound_enabled === 'boolean'
        ? src.pet_sound_enabled
        : DEFAULT_MOTIVATION_PREFERENCES.pet_sound_enabled,
    daily_banner_enabled:
      typeof src.daily_banner_enabled === 'boolean'
        ? src.daily_banner_enabled
        : DEFAULT_MOTIVATION_PREFERENCES.daily_banner_enabled,
    daily_reminder_enabled:
      typeof src.daily_reminder_enabled === 'boolean'
        ? src.daily_reminder_enabled
        : DEFAULT_MOTIVATION_PREFERENCES.daily_reminder_enabled,
    reminder_time:
      typeof src.reminder_time === 'string' && /^\d{2}:\d{2}$/.test(src.reminder_time)
        ? src.reminder_time
        : DEFAULT_MOTIVATION_PREFERENCES.reminder_time,
    pet_style:
      src.pet_style === 'quiet' || src.pet_style === 'lively'
        ? src.pet_style
        : DEFAULT_MOTIVATION_PREFERENCES.pet_style,
    pet_dock_x:
      typeof src.pet_dock_x === 'number' && Number.isFinite(src.pet_dock_x)
        ? src.pet_dock_x
        : null,
    pet_dock_y:
      typeof src.pet_dock_y === 'number' && Number.isFinite(src.pet_dock_y)
        ? src.pet_dock_y
        : null,
    pet_idle_action: normalizePetIdleActionPrefSafe(src.pet_idle_action),
    pet_scale: normalizePetScale(src.pet_scale),
  };
}

function createFreshState(todayIso: string): StoredLocalState {
  return {
    total_xp: 0,
    pet_mood: INITIAL_MOOD,
    pet_snacks: INITIAL_SNACKS,
    streak_days: 1,
    longest_streak: 1,
    last_checkin_date: todayIso,
    favorite_poem_ids: [],
    today_focus_minutes: 0,
    today_focus_date: todayIso,
    revision: 1,
    processed_source_ids: [],
  };
}

function sanitizeState(raw: Partial<StoredLocalState> | null | undefined, todayIso: string): StoredLocalState {
  if (!raw || typeof raw !== 'object') {
    return createFreshState(todayIso);
  }
  const favoriteIds = Array.isArray(raw.favorite_poem_ids)
    ? Array.from(
        new Set(
          raw.favorite_poem_ids.filter(
            (id): id is string => typeof id === 'string' && POEMS_BY_ID.has(id),
          ),
        ),
      )
    : [];
  const processedSourceIds = Array.isArray(raw.processed_source_ids)
    ? raw.processed_source_ids
        .filter((id): id is string => typeof id === 'string' && id.length > 0)
        .slice(-PROCESSED_SOURCE_IDS_CAP)
    : [];
  const streak = clampInt(raw.streak_days, 1, 99999, 1);
  const longest = Math.max(streak, clampInt(raw.longest_streak, 1, 99999, streak));
  const lastCheckin =
    typeof raw.last_checkin_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.last_checkin_date)
      ? raw.last_checkin_date
      : null;
  const focusDate =
    typeof raw.today_focus_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.today_focus_date)
      ? raw.today_focus_date
      : todayIso;

  return {
    total_xp: clampInt(raw.total_xp, 0, 10_000_000, 0),
    pet_mood: clampInt(raw.pet_mood, PET_MOOD_MIN, PET_MOOD_MAX, INITIAL_MOOD),
    pet_snacks: clampInt(raw.pet_snacks, 0, MAX_SNACKS, INITIAL_SNACKS),
    streak_days: streak,
    longest_streak: longest,
    last_checkin_date: lastCheckin,
    favorite_poem_ids: favoriteIds,
    today_focus_minutes: focusDate === todayIso ? clampInt(raw.today_focus_minutes, 0, 1440, 0) : 0,
    today_focus_date: todayIso,
    revision: clampInt(raw.revision, 1, 10_000_000, 1),
    processed_source_ids: processedSourceIds,
  };
}

function loadLocalState(): StoredLocalState {
  const todayIso = getLocalTodayIso();
  const storage = getStorage();
  let state: StoredLocalState | null = null;
  if (storage) {
    try {
      const raw = storage.getItem(STATE_STORAGE_KEY);
      if (raw) {
        state = sanitizeState(JSON.parse(raw) as Partial<StoredLocalState>, todayIso);
      }
    } catch {
      state = null;
    }
  } else if (inMemoryState) {
    state = sanitizeState(inMemoryState, todayIso);
  }

  let dirty = false;
  if (!state) {
    state = createFreshState(todayIso);
    dirty = true;
  } else if (state.last_checkin_date !== todayIso) {
    const yesterdayIso = getYesterdayIso();
    const nextStreak = state.last_checkin_date === yesterdayIso ? state.streak_days + 1 : 1;
    state = {
      ...state,
      streak_days: nextStreak,
      longest_streak: Math.max(state.longest_streak, nextStreak),
      last_checkin_date: todayIso,
      pet_snacks: Math.min(MAX_SNACKS, state.pet_snacks + 1),
      today_focus_minutes: 0,
      today_focus_date: todayIso,
      revision: state.revision + 1,
    };
    dirty = true;
  }

  if (dirty) {
    saveLocalState(state);
  }
  return state;
}

function saveLocalState(state: StoredLocalState): void {
  inMemoryState = state;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function computePetLevel(totalXp: number): {
  pet_level: number;
  pet_level_xp: number;
  pet_next_level_xp: number;
  pet_title: string;
} {
  let xp = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  let level = 1;
  while (true) {
    const needed = 100 + (level - 1) * 50;
    if (xp < needed) break;
    xp -= needed;
    level += 1;
  }
  const nextNeeded = 100 + (level - 1) * 50;
  let title = '深学殿堂守护灵';
  if (level <= 2) title = '初见奶娃';
  else if (level <= 4) title = '陪读小奶娃';
  else if (level <= 7) title = '卷王小助手';
  else if (level <= 11) title = '诗书满腹奶娃';

  return {
    pet_level: level,
    pet_level_xp: xp,
    pet_next_level_xp: nextNeeded,
    pet_title: title,
  };
}

function pickDailyPoem(todayIso: string): MotivationPoem {
  let hash = 0;
  for (let i = 0; i < todayIso.length; i += 1) {
    hash = (hash * 31 + todayIso.charCodeAt(i)) >>> 0;
  }
  return BUILTIN_POEMS[hash % BUILTIN_POEMS.length];
}

function buildDashboard(state: StoredLocalState, prefs: MotivationPreferences): MotivationDashboardResponse {
  const todayIso = getLocalTodayIso();
  const levelInfo = computePetLevel(state.total_xp);
  const favoritePoems = state.favorite_poem_ids
    .map((id) => POEMS_BY_ID.get(id))
    .filter((p): p is MotivationPoem => Boolean(p));

  return {
    today_iso: todayIso,
    streak_days: state.streak_days,
    longest_streak: state.longest_streak,
    freeze_cards: 0,
    freeze_max: 2,
    checked_in_today: true,
    warmup_done_today: false,
    total_xp: state.total_xp,
    ...levelInfo,
    pet_mood: state.pet_mood,
    pet_snacks: state.pet_snacks,
    poem: pickDailyPoem(todayIso),
    warmup: EMPTY_WARMUP,
    favorite_poem_ids: [...state.favorite_poem_ids],
    favorite_poems: favoritePoems,
    heatmap: [
      {
        date: todayIso,
        score: state.today_focus_minutes >= 25 ? 4 : state.today_focus_minutes >= 10 ? 3 : state.today_focus_minutes > 0 ? 2 : 1,
        focus_minutes: state.today_focus_minutes,
        quiz_answered: 0,
        warmup_done: false,
      },
    ],
    prefs,
    reminder_due_now: false,
    revision: state.revision,
  };
}

export function loadCachedMotivationPrefs(): MotivationPreferences {
  const storage = getStorage();
  if (!storage) {
    return inMemoryPrefs ? { ...inMemoryPrefs } : { ...DEFAULT_MOTIVATION_PREFERENCES };
  }
  try {
    const raw = storage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_MOTIVATION_PREFERENCES };
    return sanitizePrefs(JSON.parse(raw) as Partial<MotivationPreferences>);
  } catch {
    return { ...DEFAULT_MOTIVATION_PREFERENCES };
  }
}

export function saveCachedMotivationPrefs(prefs: MotivationPreferences): void {
  const clean = sanitizePrefs(prefs);
  inMemoryPrefs = clean;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(PREFS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDesktopTheme(): ThemeMode {
  const storage = getStorage();
  if (!storage) return inMemoryTheme;
  try {
    const raw = storage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'sepia' || raw === 'dark') {
      return raw;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveDesktopTheme(theme: ThemeMode): void {
  const safe: ThemeMode = theme === 'dark' || theme === 'sepia' ? theme : 'light';
  inMemoryTheme = safe;
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(THEME_STORAGE_KEY, safe);
  } catch {
    // Ignore storage quota errors
  }
}

export function resetLocalMotivationData(): {
  prefs: MotivationPreferences;
  dashboard: MotivationDashboardResponse;
} {
  const todayIso = getLocalTodayIso();
  const freshPrefs = { ...DEFAULT_MOTIVATION_PREFERENCES };
  const freshState = createFreshState(todayIso);
  saveCachedMotivationPrefs(freshPrefs);
  saveLocalState(freshState);
  saveDesktopTheme('light');
  return {
    prefs: freshPrefs,
    dashboard: buildDashboard(freshState, freshPrefs),
  };
}

export const motivationApi = {
  dashboard: async (_discipline?: string): Promise<MotivationDashboardResponse> => {
    const prefs = loadCachedMotivationPrefs();
    const state = loadLocalState();
    return buildDashboard(state, prefs);
  },

  updatePreferences: async (
    patch: Partial<MotivationPreferences>,
  ): Promise<{ saved: boolean; prefs: MotivationPreferences }> => {
    const merged = sanitizePrefs({
      ...loadCachedMotivationPrefs(),
      ...patch,
    });
    saveCachedMotivationPrefs(merged);
    return { saved: true, prefs: merged };
  },

  recordEvent: async (payload: MotivationEventRequest): Promise<MotivationEventResponse> => {
    const state = loadLocalState();
    const todayIso = getLocalTodayIso();

    const makeResp = (
      ok: boolean,
      xpDelta: number,
      snacksDelta: number,
      moodDelta: number,
      message: string,
      nextState: StoredLocalState,
    ): MotivationEventResponse => {
      const levelInfo = computePetLevel(nextState.total_xp);
      return {
        ok,
        xp_delta: xpDelta,
        snacks_delta: snacksDelta,
        mood_delta: moodDelta,
        streak_days: nextState.streak_days,
        longest_streak: nextState.longest_streak,
        freeze_cards: 0,
        checked_in_today: true,
        warmup_done_today: false,
        total_xp: nextState.total_xp,
        ...levelInfo,
        pet_mood: nextState.pet_mood,
        pet_snacks: nextState.pet_snacks,
        today_heatmap_day: {
          date: todayIso,
          score: nextState.today_focus_minutes >= 25 ? 4 : nextState.today_focus_minutes >= 10 ? 3 : nextState.today_focus_minutes > 0 ? 2 : 1,
          focus_minutes: nextState.today_focus_minutes,
          quiz_answered: 0,
          warmup_done: false,
        },
        revision: nextState.revision,
        message,
        favorite_poem_ids: [...nextState.favorite_poem_ids],
      };
    };

    const sourceId = typeof payload.source_id === 'string' && payload.source_id.trim().length > 0
      ? payload.source_id.trim()
      : null;

    if (sourceId && state.processed_source_ids.includes(sourceId)) {
      return makeResp(true, 0, 0, 0, '该次互动已记录', state);
    }

    const withSource = (next: StoredLocalState): StoredLocalState => {
      const ids = sourceId
        ? [...next.processed_source_ids, sourceId].slice(-PROCESSED_SOURCE_IDS_CAP)
        : next.processed_source_ids;
      const updated = {
        ...next,
        revision: next.revision + 1,
        processed_source_ids: ids,
      };
      saveLocalState(updated);
      return updated;
    };

    if (payload.event_type === 'pet_feed') {
      if (state.pet_snacks <= 0) {
        return makeResp(
          false,
          0,
          0,
          0,
          '零食吃光啦，完成 1 次 5 分钟专注或明天再来看看即可补充！',
          state,
        );
      }
      const nextMood = Math.min(PET_MOOD_MAX, state.pet_mood + 15);
      const moodDelta = nextMood - state.pet_mood;
      const next = withSource({
        ...state,
        pet_snacks: state.pet_snacks - 1,
        pet_mood: nextMood,
        total_xp: state.total_xp + 20,
      });
      return makeResp(true, 20, -1, moodDelta, '啊呜！谢谢你的小零食，奶娃元气满满！', next);
    }

    if (payload.event_type === 'pet_pat') {
      const nextMood = Math.min(PET_MOOD_MAX, state.pet_mood + 2);
      const moodDelta = nextMood - state.pet_mood;
      const next = withSource({
        ...state,
        pet_mood: nextMood,
        total_xp: state.total_xp + 3,
      });
      const line = PAT_LINES[next.revision % PAT_LINES.length];
      return makeResp(true, 3, 0, moodDelta, line, next);
    }

    if (payload.event_type === 'focus_complete') {
      const mins = clampInt(payload.focus_minutes, 1, 180, 5);
      const xpDelta = Math.max(30, mins * 6);
      const nextMood = Math.min(PET_MOOD_MAX, state.pet_mood + 10);
      const moodDelta = nextMood - state.pet_mood;
      const nextSnacks = Math.min(MAX_SNACKS, state.pet_snacks + 1);
      const snacksDelta = nextSnacks - state.pet_snacks;
      const next = withSource({
        ...state,
        total_xp: state.total_xp + xpDelta,
        pet_mood: nextMood,
        pet_snacks: nextSnacks,
        today_focus_minutes: state.today_focus_minutes + mins,
        today_focus_date: todayIso,
      });
      return makeResp(
        true,
        xpDelta,
        snacksDelta,
        moodDelta,
        `完成 ${mins} 分钟专注！XP +${xpDelta}，零食 +${snacksDelta}`,
        next,
      );
    }

    if (payload.event_type === 'poem_favorite' && payload.poem_id) {
      const pid = payload.poem_id;
      if (!POEMS_BY_ID.has(pid)) {
        return makeResp(false, 0, 0, 0, '未找到对应诗签', state);
      }
      const wantFav = payload.favorite !== false;
      const nextFavs = wantFav
        ? Array.from(new Set([...state.favorite_poem_ids, pid]))
        : state.favorite_poem_ids.filter((id) => id !== pid);
      const next = withSource({
        ...state,
        favorite_poem_ids: nextFavs,
      });
      return makeResp(true, 0, 0, 0, wantFav ? '已收藏到诗签夹' : '已移出诗签夹', next);
    }

    return makeResp(true, 0, 0, 0, '已记录', state);
  },

  nextPoem: async (params?: {
    scene?: PoemScene;
    exclude_id?: string;
  }): Promise<{ poem: MotivationPoem }> => {
    const pool = params?.scene
      ? BUILTIN_POEMS.filter((p) => p.scene === params.scene)
      : BUILTIN_POEMS;
    const candidates = pool.length > 0 ? pool : BUILTIN_POEMS;
    const filtered = params?.exclude_id
      ? candidates.filter((p) => p.id !== params.exclude_id)
      : candidates;
    const usable = filtered.length > 0 ? filtered : candidates;
    const poem = usable[poemCursor % usable.length];
    poemCursor += 1;
    return { poem };
  },
};
