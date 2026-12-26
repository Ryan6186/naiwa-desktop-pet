import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  computePetLevel,
  loadCachedMotivationPrefs,
  loadDesktopTheme,
  motivationApi,
  resetLocalMotivationData,
  saveCachedMotivationPrefs,
  saveDesktopTheme,
} from '../api';
import { BUILTIN_POEMS } from '../poems';
import {
  DEFAULT_MOTIVATION_PREFERENCES,
  NAIWA_MAX_PET_SCALE,
  NAIWA_MIN_PET_SCALE,
} from '../types';

function installMemoryStorage(): Storage {
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  return storage;
}

describe('offline motivation engine (poems, leveling, snacks, focus, corrupt storage recovery)', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = installMemoryStorage();
  });

  afterEach(() => {
    storage.clear();
  });

  it('ships all 48 verified classic poems evenly across 6 scenes', () => {
    expect(BUILTIN_POEMS).toHaveLength(48);
    expect(new Set(BUILTIN_POEMS.map((p) => p.id)).size).toBe(48);
    const counts = new Map<string, number>();
    for (const p of BUILTIN_POEMS) {
      counts.set(p.scene, (counts.get(p.scene) ?? 0) + 1);
      expect(p.line.length).toBeGreaterThan(4);
      expect(p.author.length).toBeGreaterThan(0);
    }
    expect(counts.size).toBe(6);
    for (const count of counts.values()) {
      expect(count).toBe(8);
    }
  });

  it('computes pet levels & titles identically to DeepStudy formula 100 + (level - 1) * 50', () => {
    expect(computePetLevel(0)).toEqual({
      pet_level: 1,
      pet_level_xp: 0,
      pet_next_level_xp: 100,
      pet_title: '初见奶娃',
    });
    expect(computePetLevel(100)).toEqual({
      pet_level: 2,
      pet_level_xp: 0,
      pet_next_level_xp: 150,
      pet_title: '初见奶娃',
    });
    expect(computePetLevel(250)).toEqual({
      pet_level: 3,
      pet_level_xp: 0,
      pet_next_level_xp: 200,
      pet_title: '陪读小奶娃',
    });
    expect(computePetLevel(-50)).toEqual({
      pet_level: 1,
      pet_level_xp: 0,
      pet_next_level_xp: 100,
      pet_title: '初见奶娃',
    });
  });

  it('initializes fresh dashboard with starter snacks, mood, daily check-in, and poem', async () => {
    const dash = await motivationApi.dashboard();
    expect(dash.pet_snacks).toBeGreaterThanOrEqual(3);
    expect(dash.pet_mood).toBe(82);
    expect(dash.streak_days).toBe(1);
    expect(dash.checked_in_today).toBe(true);
    expect(dash.poem.id).toBeTruthy();
    expect(dash.pet_level).toBe(1);
  });

  it('handles pet_feed with mood/XP rewards, source_id idempotency, and empty-snack guard', async () => {
    const dash = await motivationApi.dashboard();
    const initialSnacks = dash.pet_snacks;

    const first = await motivationApi.recordEvent({ event_type: 'pet_feed', source_id: 'feed-1' });
    expect(first.ok).toBe(true);
    expect(first.pet_snacks).toBe(initialSnacks - 1);
    expect(first.pet_mood).toBe(Math.min(100, 82 + 15));
    expect(first.total_xp).toBe(20);
    expect(first.snacks_delta).toBe(-1);

    // Duplicate source_id is idempotent and does not double-charge
    const dup = await motivationApi.recordEvent({ event_type: 'pet_feed', source_id: 'feed-1' });
    expect(dup.ok).toBe(true);
    expect(dup.pet_snacks).toBe(first.pet_snacks);
    expect(dup.total_xp).toBe(first.total_xp);
    expect(dup.snacks_delta).toBe(0);

    // Exhaust remaining snacks
    let remaining = first.pet_snacks;
    for (let i = 0; i < remaining; i++) {
      const r = await motivationApi.recordEvent({ event_type: 'pet_feed', source_id: `drain-${i}` });
      expect(r.ok).toBe(true);
    }

    const empty = await motivationApi.recordEvent({ event_type: 'pet_feed', source_id: 'empty-1' });
    expect(empty.ok).toBe(false);
    expect(empty.pet_snacks).toBe(0);
  });

  it('awards XP, snacks, and mood on 5-minute focus completion and supports poem favorites & non-repeating nextPoem', async () => {
    const dash = await motivationApi.dashboard();
    const focusRes = await motivationApi.recordEvent({
      event_type: 'focus_complete',
      focus_minutes: 5,
      source_id: 'focus-1',
    });
    expect(focusRes.ok).toBe(true);
    expect(focusRes.xp_delta).toBe(30);
    expect(focusRes.snacks_delta).toBe(1);
    expect(focusRes.pet_snacks).toBe(dash.pet_snacks + 1);

    const favRes = await motivationApi.recordEvent({
      event_type: 'poem_favorite',
      poem_id: BUILTIN_POEMS[0].id,
      favorite: true,
    });
    expect(favRes.favorite_poem_ids).toContain(BUILTIN_POEMS[0].id);

    const unfavRes = await motivationApi.recordEvent({
      event_type: 'poem_favorite',
      poem_id: BUILTIN_POEMS[0].id,
      favorite: false,
    });
    expect(unfavRes.favorite_poem_ids).not.toContain(BUILTIN_POEMS[0].id);

    const next = await motivationApi.nextPoem({ exclude_id: BUILTIN_POEMS[0].id });
    expect(next.poem.id).not.toBe(BUILTIN_POEMS[0].id);
  });

  it('recovers cleanly from corrupt or out-of-range localStorage payloads (Review Focus #1)', async () => {
    storage.setItem('naiwa.pet.v1.prefs', '{not-valid-json');
    storage.setItem('naiwa.pet.v1.state', '{also-broken');
    storage.setItem('naiwa.pet.v1.theme', 'ultraviolet');

    expect(loadCachedMotivationPrefs()).toEqual(DEFAULT_MOTIVATION_PREFERENCES);
    expect(loadDesktopTheme()).toBe('light');

    storage.setItem(
      'naiwa.pet.v1.prefs',
      JSON.stringify({
        pet_enabled: 'yes',
        pet_dock_x: Number.NaN,
        pet_dock_y: Infinity,
        pet_idle_action: 'bogus-action',
        pet_scale: 99,
      }),
    );
    const sanitizedPrefs = loadCachedMotivationPrefs();
    expect(sanitizedPrefs.pet_enabled).toBe(true);
    expect(sanitizedPrefs.pet_dock_x).toBeNull();
    expect(sanitizedPrefs.pet_dock_y).toBeNull();
    expect(sanitizedPrefs.pet_idle_action).toBe('default');
    expect(sanitizedPrefs.pet_scale).toBe(NAIWA_MAX_PET_SCALE);

    saveCachedMotivationPrefs({ ...sanitizedPrefs, pet_scale: 0.1 });
    expect(loadCachedMotivationPrefs().pet_scale).toBe(NAIWA_MIN_PET_SCALE);

    storage.setItem(
      'naiwa.pet.v1.state',
      JSON.stringify({
        total_xp: -999,
        pet_mood: -50,
        pet_snacks: -3,
        streak_days: -2,
        favorite_poem_ids: ['nonexistent-poem-id', BUILTIN_POEMS[1].id],
      }),
    );
    const dash = await motivationApi.dashboard();
    expect(dash.total_xp).toBe(0);
    expect(dash.pet_mood).toBeGreaterThanOrEqual(30);
    expect(dash.pet_snacks).toBeGreaterThanOrEqual(0);
    expect(dash.favorite_poem_ids).toEqual([BUILTIN_POEMS[1].id]);

    saveDesktopTheme('dark');
    expect(loadDesktopTheme()).toBe('dark');

    const reset = resetLocalMotivationData();
    expect(reset.prefs).toEqual(DEFAULT_MOTIVATION_PREFERENCES);
    expect(reset.dashboard.total_xp).toBe(0);
    expect(reset.dashboard.pet_snacks).toBe(3);
  });
});
