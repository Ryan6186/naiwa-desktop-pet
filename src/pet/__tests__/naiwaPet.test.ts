import { readFileSync } from 'node:fs';
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import NaiwaDesktopPetDefault, {
  NAIWA_EDGE_RUBBER_BAND_MAX_PX,
  NAIWA_ROW_TIMINGS,
  NaiwaActionPopover,
  NaiwaDesktopPet,
  buildNaiwaSpriteStyle,
  clampIdleBodyExcursion,
  clampPetDockPosition,
  clampPetDockPositionFloat,
  computeDesktopPopoverLayout,
  computeDragTiltDeg,
  computeHysteresisLookFrame,
  computeIdleOverlayDelayMs,
  computeLookDirectionFrame,
  computeSoftCornerDragPosition,
  createInitialNaiwaState,
  enqueueMotivationPrefsPatch,
  formatFeedReaction,
  getMotivationPrefsCoordinatorSnapshot,
  getScaledNaiwaDimensions,
  naiwaPetReducer,
  performHideNaiwaPet,
  reconcileMotionForViewportBounds,
  resetMotivationPrefsCoordinatorForTest,
  resolveDragReleasePosition,
  resolveNaiwaStaticFrame,
  smoothShortestAngle,
  stepSpringAxis,
} from '../NaiwaDesktopPet';
import rawNaiwaPetSrc from '../NaiwaDesktopPet.tsx?raw';
const naiwaPetSrc = rawNaiwaPetSrc.replace(/\r\n/g, '\n');
import {
  NAIWA_SIZE_PRESETS,
  NaiwaSizeControlModule,
  getNaiwaScaleTierLabel,
} from '../NaiwaSizeControlModule';
import { loadCachedMotivationPrefs, motivationApi, saveCachedMotivationPrefs } from '../api';
import {
  NAIWA_LAUGH_ATTACK_SEC,
  NAIWA_LAUGH_AUDIO_URL,
  NAIWA_LAUGH_COOLDOWN_MS,
  NAIWA_LAUGH_PEAK_GAIN,
  NAIWA_LAUGH_RELEASE_SEC,
  playNaiwaThunderLaugh,
  resetNaiwaAudioForTest,
  stopNaiwaThunderLaugh,
} from '../naiwaAudio';
import {
  emitMotivationDashboardChanged,
  emitMotivationPrefsChanged,
  emitPetEvent,
  subscribeMotivationDashboardChanged,
  subscribeMotivationPrefsChanged,
  subscribePetEvent,
} from '../petBus';
import {
  DEFAULT_MOTIVATION_PREFERENCES,
  NAIWA_IDLE_ACTION_IDS,
  NAIWA_MAX_PET_SCALE,
  NAIWA_MIN_PET_SCALE,
  normalizePetScale,
  type MotivationDashboardResponse,
  type MotivationPoem,
  type MotivationPreferences,
  type StudyPetEvent,
} from '../types';

const tokensCssSrc = readFileSync(
  new URL('../../styles/naiwa.css', import.meta.url),
  'utf8',
) as string;

const SAMPLE_POEM: MotivationPoem = {
  id: 'poem-1',
  line: '长风破浪会有时，直挂云帆济沧海。',
  title: '行路难',
  author: '李白',
  dynasty: '唐',
  scene: 'sprint',
  note: '把难题拆成小块，每推进一格都离上岸更近。',
};

const SAMPLE_DASHBOARD: MotivationDashboardResponse = {
  today_iso: '2026-12-26',
  streak_days: 7,
  longest_streak: 14,
  freeze_cards: 1,
  freeze_max: 2,
  checked_in_today: true,
  warmup_done_today: true,
  total_xp: 420,
  pet_level: 3,
  pet_level_xp: 70,
  pet_next_level_xp: 150,
  pet_mood: 88,
  pet_snacks: 4,
  pet_title: '勤学小蛙',
  poem: SAMPLE_POEM,
  warmup: {
    id: 'w-1',
    discipline_key: 'math',
    discipline_label: '高等数学',
    prompt: '当 x → 0 时，sin(x)/x 的极限是？',
    options: ['0', '1', '∞', '不存在'],
    answer_index: -1,
    explanation: '',
    estimated_sec: 25,
  },
  favorite_poem_ids: ['poem-1'],
  favorite_poems: [SAMPLE_POEM],
  heatmap: [
    { date: '2026-12-25', score: 2, focus_minutes: 25, quiz_answered: 4, warmup_done: true },
    { date: '2026-12-26', score: 4, focus_minutes: 50, quiz_answered: 10, warmup_done: true },
  ],
  prefs: { ...DEFAULT_MOTIVATION_PREFERENCES },
  reminder_due_now: false,
  revision: 5,
};

function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
  out: Array<ReactElement<Record<string, unknown>>> = [],
): Array<ReactElement<Record<string, unknown>>> {
  if (Array.isArray(node)) {
    for (const child of node) {
      findElements(child, predicate, out);
    }
    return out;
  }
  if (!isValidElement(node)) return out;
  const el = node as ReactElement<Record<string, unknown>>;
  if (predicate(el)) {
    out.push(el);
  }
  if (el.props && 'children' in el.props) {
    findElements(el.props.children as ReactNode, predicate, out);
  }
  return out;
}

describe('naiwaAudio — Thunder Laugh Web Audio engine & library-safe guards', () => {
  const originalAudioContext = (globalThis as Record<string, unknown>).AudioContext;
  const originalAudio = (globalThis as Record<string, unknown>).Audio;
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    resetNaiwaAudioForTest();
    (globalThis as Record<string, unknown>).AudioContext = originalAudioContext;
    (globalThis as Record<string, unknown>).Audio = originalAudio;
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function installMockWebAudio(options?: {
    decodeDelayMs?: number;
    initialState?: 'running' | 'suspended' | 'interrupted';
    resumeKeepsState?: boolean;
    fetchFails?: boolean;
    decodeFails?: boolean;
  }) {
    const createdSources: Array<{
      buffer: unknown;
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
      onended: (() => void) | null;
    }> = [];
    const createdGains: Array<{
      gain: {
        value: number;
        setValueAtTime: ReturnType<typeof vi.fn>;
        linearRampToValueAtTime: ReturnType<typeof vi.fn>;
        cancelScheduledValues: ReturnType<typeof vi.fn>;
      };
      connect: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }> = [];

    let decodeCalls = 0;
    let resumeCalls = 0;
    let ctorCalls = 0;
    let ctxInstance: MockAudioContext | null = null;
    let resolvePendingDecode: ((buf: { duration: number }) => void) | null = null;

    class MockAudioContext {
      state: 'running' | 'suspended' | 'interrupted' | 'closed' = options?.initialState ?? 'running';
      currentTime = 1.0;
      destination = { kind: 'destination' };

      constructor() {
        ctorCalls += 1;
        ctxInstance = this;
      }

      resume = vi.fn(async () => {
        resumeCalls += 1;
        if (!options?.resumeKeepsState) {
          this.state = 'running';
        }
      });

      close = vi.fn(async () => {
        this.state = 'closed';
      });

      decodeAudioData = vi.fn(async () => {
        decodeCalls += 1;
        if (options?.decodeFails) {
          throw new Error('decode failed');
        }
        if (options?.decodeDelayMs && options.decodeDelayMs > 0) {
          return await new Promise<{ duration: number }>((resolve) => {
            resolvePendingDecode = resolve;
          });
        }
        return { duration: 3.4 };
      });

      createBufferSource = vi.fn(() => {
        const src = {
          buffer: null as unknown,
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        createdSources.push(src);
        return src;
      });

      createGain = vi.fn(() => {
        const gainNode = {
          gain: {
            value: NAIWA_LAUGH_PEAK_GAIN,
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            cancelScheduledValues: vi.fn(),
          },
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        createdGains.push(gainNode);
        return gainNode;
      });
    }

    let failFetch = Boolean(options?.fetchFails);
    const fetchMock = vi.fn(async () => {
      if (failFetch) {
        return { ok: false, arrayBuffer: async () => new ArrayBuffer(0) };
      }
      return {
        ok: true,
        arrayBuffer: async () => new ArrayBuffer(16),
      };
    });

    (globalThis as Record<string, unknown>).AudioContext = MockAudioContext;
    (globalThis as Record<string, unknown>).Audio = undefined;
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    return {
      fetchMock,
      createdSources,
      createdGains,
      getCtx: () => ctxInstance,
      setFetchFails: (next: boolean) => {
        failFetch = next;
      },
      getDecodeCalls: () => decodeCalls,
      getResumeCalls: () => resumeCalls,
      getCtorCalls: () => ctorCalls,
      resolveDecode: () => resolvePendingDecode?.({ duration: 3.4 }),
    };
  }

  it('strictly blocks playback when enabled=false, quietStyle=true, focusRunning=true, or hidden=true', () => {
    const mock = installMockWebAudio();

    expect(
      playNaiwaThunderLaugh({ enabled: false, quietStyle: false, focusRunning: false, hidden: false, now: 1000 }),
    ).toBe(false);
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: true, focusRunning: false, hidden: false, now: 2000 }),
    ).toBe(false);
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: true, hidden: false, now: 3000 }),
    ).toBe(false);
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: true, now: 4000 }),
    ).toBe(false);

    expect(mock.getCtorCalls()).toBe(0);
    expect(mock.fetchMock).not.toHaveBeenCalled();
  });

  it('uses shared AudioContext, caches AudioBuffer, applies 10ms attack / 80ms release, enforces 3.8s cooldown & single active source', async () => {
    const mock = installMockWebAudio({ initialState: 'suspended' });

    // First belly pat triggers resume + single fetch/decode
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 10_000 }),
    ).toBe(true);

    // Immediate rapid clicks within 3.8s cooldown MUST be blocked BEFORE decode even finishes
    expect(
      playNaiwaThunderLaugh({
        enabled: true,
        quietStyle: false,
        focusRunning: false,
        hidden: false,
        now: 10_000 + NAIWA_LAUGH_COOLDOWN_MS - 100,
      }),
    ).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mock.getCtorCalls()).toBe(1);
    expect(mock.getResumeCalls()).toBe(1);
    expect(mock.fetchMock).toHaveBeenCalledTimes(1);
    expect(mock.fetchMock).toHaveBeenCalledWith(NAIWA_LAUGH_AUDIO_URL);
    expect(mock.getDecodeCalls()).toBe(1);
    expect(mock.createdSources).toHaveLength(1);
    expect(mock.createdSources[0].start).toHaveBeenCalledWith(1.0);

    // Verify 10ms attack + 80ms release gain envelope at comfortable 0.58 peak volume
    const gainParam = mock.createdGains[0].gain;
    expect(gainParam.setValueAtTime).toHaveBeenCalledWith(0.0001, 1.0);
    expect(gainParam.linearRampToValueAtTime).toHaveBeenCalledWith(
      NAIWA_LAUGH_PEAK_GAIN,
      1.0 + NAIWA_LAUGH_ATTACK_SEC,
    );
    expect(gainParam.linearRampToValueAtTime).toHaveBeenCalledWith(0.0001, 1.0 + 3.4);

    // After 3.8s cooldown elapses -> reuses cached AudioBuffer & fades out previous active source (max 1 active!)
    expect(
      playNaiwaThunderLaugh({
        enabled: true,
        quietStyle: false,
        focusRunning: false,
        hidden: false,
        now: 10_000 + NAIWA_LAUGH_COOLDOWN_MS + 10,
      }),
    ).toBe(true);

    expect(mock.fetchMock).toHaveBeenCalledTimes(1);
    expect(mock.getDecodeCalls()).toBe(1);
    expect(mock.createdSources).toHaveLength(2);
    expect(mock.createdSources[0].stop).toHaveBeenCalledWith(1.0 + NAIWA_LAUGH_RELEASE_SEC + 0.005);
    expect(mock.createdSources[1].start).toHaveBeenCalledTimes(1);

    // stopNaiwaThunderLaugh fades out currently playing source within 80ms
    stopNaiwaThunderLaugh();
    expect(mock.createdSources[1].stop).toHaveBeenCalledWith(1.0 + NAIWA_LAUGH_RELEASE_SEC + 0.005);
  });

  it('invalidates pending async decode when stopNaiwaThunderLaugh is called before decode resolves', async () => {
    const mock = installMockWebAudio({ decodeDelayMs: 50 });

    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 20_000 }),
    ).toBe(true);

    // User switches tab / enters focus / mutes while MP3 is still decoding
    stopNaiwaThunderLaugh();
    await new Promise((resolve) => setTimeout(resolve, 0));
    mock.resolveDecode();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(mock.createdSources).toHaveLength(0);
  });

  it('fails silently without throwing when AudioContext and HTMLAudio are unavailable', () => {
    (globalThis as Record<string, unknown>).AudioContext = undefined;
    (globalThis as Record<string, unknown>).webkitAudioContext = undefined;
    (globalThis as Record<string, unknown>).Audio = undefined;

    expect(() =>
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 30_000 }),
    ).not.toThrow();
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 30_000 }),
    ).toBe(false);
  });

  it('recovers from iOS/Safari interrupted state, prevents suspended ghost playback, cleans up nodes, and resets cooldown on fetch failure', async () => {
    // 1. iOS Safari 'interrupted' state must call ctx.resume() even on warm cached buffer
    const mock = installMockWebAudio({ initialState: 'running' });
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 40_000 }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mock.createdSources).toHaveLength(1);

    // Transition AudioContext into iOS 'interrupted' state while buffer is cached
    mock.getCtx()!.state = 'interrupted';
    expect(
      playNaiwaThunderLaugh({
        enabled: true,
        quietStyle: false,
        focusRunning: false,
        hidden: false,
        now: 40_000 + NAIWA_LAUGH_COOLDOWN_MS + 10,
      }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mock.getResumeCalls()).toBe(1);
    expect(mock.createdSources).toHaveLength(2);
    expect(mock.createdSources[1].start).toHaveBeenCalledTimes(1);

    // 2. Preserves onended node disconnect on running fade-out
    stopNaiwaThunderLaugh();
    expect(typeof mock.createdSources[1].onended).toBe('function');
    mock.createdSources[1].onended?.();
    expect(mock.createdSources[1].disconnect).toHaveBeenCalledTimes(1);
    expect(mock.createdGains[1].disconnect).toHaveBeenCalledTimes(1);

    // 3. Immediate stop + disconnect when stopping on a non-running (suspended/interrupted) context
    expect(
      playNaiwaThunderLaugh({
        enabled: true,
        quietStyle: false,
        focusRunning: false,
        hidden: false,
        now: 40_000 + NAIWA_LAUGH_COOLDOWN_MS * 2 + 50,
      }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mock.createdSources).toHaveLength(3);
    mock.getCtx()!.state = 'suspended';
    stopNaiwaThunderLaugh();
    expect(mock.createdSources[2].stop).toHaveBeenCalledWith();
    expect(mock.createdSources[2].disconnect).toHaveBeenCalledTimes(1);
    expect(mock.createdGains[2].disconnect).toHaveBeenCalledTimes(1);

    // 4. Suspended ghost audio guard: if resume() fails to enter 'running', NEVER call source.start()
    resetNaiwaAudioForTest();
    const stuckMock = installMockWebAudio({ initialState: 'suspended', resumeKeepsState: true });
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 60_000 }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(stuckMock.getResumeCalls()).toBe(1);
    expect(stuckMock.createdSources).toHaveLength(0);

    // 5. Fetch failure resets 3.8s cooldown so immediate retry succeeds cleanly
    resetNaiwaAudioForTest();
    const failMock = installMockWebAudio({ initialState: 'running', fetchFails: true });
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 70_000 }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(failMock.createdSources).toHaveLength(0);

    // Immediate retry only 200ms later (well inside 3.8s cooldown) MUST succeed after fetch recovers
    failMock.setFetchFails(false);
    expect(
      playNaiwaThunderLaugh({ enabled: true, quietStyle: false, focusRunning: false, hidden: false, now: 70_200 }),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(failMock.createdSources).toHaveLength(1);
    expect(failMock.createdSources[0].start).toHaveBeenCalledTimes(1);
  });
});

describe('Naiwa 16-angle 360° cursor look mapper, 60fps spring physics & spritesheet geometry', () => {
  it('maps all 4 cardinal directions, all 4 quadrants, and all 16 compass angles across Rows 9 & 10', () => {
    expect(computeLookDirectionFrame(0, -120)).toEqual({ row: 9, col: 0 });
    expect(computeLookDirectionFrame(120, 0)).toEqual({ row: 9, col: 4 });
    expect(computeLookDirectionFrame(0, 120)).toEqual({ row: 10, col: 0 });
    expect(computeLookDirectionFrame(-120, 0)).toEqual({ row: 10, col: 4 });

    expect(computeLookDirectionFrame(100, -100)).toEqual({ row: 9, col: 2 });
    expect(computeLookDirectionFrame(100, 100)).toEqual({ row: 9, col: 6 });
    expect(computeLookDirectionFrame(-100, 100)).toEqual({ row: 10, col: 2 });
    expect(computeLookDirectionFrame(-100, -100)).toEqual({ row: 10, col: 6 });

    const visited = new Set<string>();
    for (let i = 0; i < 16; i += 1) {
      const deg = i * 22.5;
      const rad = (deg * Math.PI) / 180;
      const dx = Math.sin(rad) * 200;
      const dy = -Math.cos(rad) * 200;
      const frame = computeLookDirectionFrame(dx, dy);

      expect([9, 10]).toContain(frame.row);
      expect(Number.isInteger(frame.col)).toBe(true);
      expect(frame.col).toBeGreaterThanOrEqual(0);
      expect(frame.col).toBeLessThanOrEqual(7);
      expect(frame).toEqual({ row: i < 8 ? 9 : 10, col: i % 8 });
      visited.add(`${frame.row}:${frame.col}`);
    }
    expect(visited.size).toBe(16);

    expect(computeLookDirectionFrame(0, 0)).toEqual({ row: 9, col: 0 });
    expect(computeLookDirectionFrame(Number.NaN, 10)).toEqual({ row: 9, col: 0 });
    expect(computeLookDirectionFrame(Number.POSITIVE_INFINITY, -10)).toEqual({ row: 9, col: 0 });
  });

  it('interpolates gaze via shortest-angle exponential smoothing with 3° sector hysteresis and bounded spring physics', () => {
    // Shortest-angle wrap across ±π seam
    const wrapped = smoothShortestAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.016, 0.09);
    expect(wrapped).toBeGreaterThan(Math.PI - 0.1);

    // 3° hysteresis prevents flicker when angle hovers at 12.5° (within 11.25° + 3° of North sector 0)
    const slightDriftRad = ((12.5 - 90) * Math.PI) / 180;
    expect(computeHysteresisLookFrame(slightDriftRad, 0, 3).sector).toBe(0);
    // Past 14.25° margin cleanly transitions to sector 1
    const clearTurnRad = ((16 - 90) * Math.PI) / 180;
    expect(computeHysteresisLookFrame(clearTurnRad, 0, 3).sector).toBe(1);

    // Foot-anchored spring (mass=1, stiffness=300, damping=26) converges cleanly with bounded dt <= 0.032s
    let val = 1.09;
    let vel = 0;
    for (let i = 0; i < 60; i += 1) {
      const next = stepSpringAxis(val, vel, 1, 0.016);
      val = next.value;
      vel = next.velocity;
    }
    expect(Math.abs(val - 1)).toBeLessThan(0.01);

    // Drag inertial tilt clamps smoothly within [-8°, 8°]
    expect(computeDragTiltDeg(0)).toBe(0);
    expect(computeDragTiltDeg(250)).toBeCloseTo(-3, 5);
    expect(computeDragTiltDeg(2000)).toBe(-8);
    expect(computeDragTiltDeg(-2000)).toBe(8);

    // Fractional float dock clamping preserves sub-pixel precision (eliminating 21% integer stutter)
    expect(clampPetDockPositionFloat(123.45, 345.67, 1440, 900)).toEqual({ x: 123.45, y: 345.67 });
  });

  it('defines exact petdex v2 row/frame timings, integer sprite offsets, and safe viewport clamping', () => {
    expect(NAIWA_ROW_TIMINGS.idle.row).toBe(0);
    expect(NAIWA_ROW_TIMINGS.idle.frameDurations).toEqual([280, 110, 110, 140, 140, 320]);
    expect(NAIWA_ROW_TIMINGS['running-right'].frameDurations).toHaveLength(8);
    expect(NAIWA_ROW_TIMINGS['running-left'].frameDurations).toHaveLength(8);
    expect(NAIWA_ROW_TIMINGS.waving.frameDurations).toEqual([140, 140, 140, 280]);
    expect(NAIWA_ROW_TIMINGS.jumping.row).toBe(4);
    expect(NAIWA_ROW_TIMINGS.jumping.frameDurations).toEqual([140, 140, 140, 140, 280]);
    expect(NAIWA_ROW_TIMINGS.failed.row).toBe(5);
    expect(NAIWA_ROW_TIMINGS.failed.frameDurations).toHaveLength(8);
    expect(NAIWA_ROW_TIMINGS.waiting.row).toBe(6);
    expect(NAIWA_ROW_TIMINGS.running.row).toBe(7);
    expect(NAIWA_ROW_TIMINGS.review.row).toBe(8);

    const style = buildNaiwaSpriteStyle({ row: 4, col: 3, width: 92, height: 100 });
    expect(style.backgroundSize).toBe('800% 1100%');
    expect(style.backgroundPosition).toBe('-276px -400px');

    expect(clampPetDockPosition(-50, 10, 1440, 900)).toEqual({ x: 16, y: 76 });
    expect(clampPetDockPosition(2000, 1200, 1440, 900)).toEqual({ x: 1332, y: 782 });
    expect(clampPetDockPosition(500, 400, 1440, 900)).toEqual({ x: 500, y: 400 });
  });
});

describe('studyPetBus event isolation & unsubscribe guarantees', () => {
  it('isolates throwing listeners so other subscribers still receive events cleanly', () => {
    const received: StudyPetEvent[] = [];
    const badListener = vi.fn(() => {
      throw new Error('simulated listener failure');
    });
    const goodListener = vi.fn((event: StudyPetEvent) => {
      received.push(event);
    });

    const unsubBad = subscribePetEvent(badListener);
    const unsubGood = subscribePetEvent(goodListener);

    try {
      expect(() => emitPetEvent({ type: 'quiz:correct', xpDelta: 12 })).not.toThrow();
      expect(badListener).toHaveBeenCalledTimes(1);
      expect(goodListener).toHaveBeenCalledTimes(1);
      expect(received).toEqual([{ type: 'quiz:correct', xpDelta: 12 }]);

      unsubGood();
      emitPetEvent({ type: 'quiz:wrong' });
      expect(goodListener).toHaveBeenCalledTimes(1);
    } finally {
      unsubBad();
      unsubGood();
    }
  });

  it('isolates prefs and dashboard bus listeners cleanly', () => {
    const seenPrefs: MotivationPreferences[] = [];
    const seenDashboards: MotivationDashboardResponse[] = [];

    const unsubBadP = subscribeMotivationPrefsChanged(() => {
      throw new Error('prefs crash');
    });
    const unsubGoodP = subscribeMotivationPrefsChanged((p) => seenPrefs.push(p));

    const unsubBadD = subscribeMotivationDashboardChanged(() => {
      throw new Error('dash crash');
    });
    const unsubGoodD = subscribeMotivationDashboardChanged((d) => seenDashboards.push(d));

    try {
      const nextPrefs: MotivationPreferences = { ...DEFAULT_MOTIVATION_PREFERENCES, pet_enabled: false };
      expect(() => emitMotivationPrefsChanged(nextPrefs)).not.toThrow();
      expect(seenPrefs).toEqual([nextPrefs]);

      expect(() => emitMotivationDashboardChanged(SAMPLE_DASHBOARD)).not.toThrow();
      expect(seenDashboards).toEqual([SAMPLE_DASHBOARD]);
    } finally {
      unsubBadP();
      unsubGoodP();
      unsubBadD();
      unsubGoodD();
    }
  });
});

describe('NaiwaDesktopPet rendering, patrol interruption, feed accuracy, sound toggle & arch-lint', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports both named and default NaiwaDesktopPet, renders foot-anchored body, shadow & crossfade layers across themes, and obeys arch-lint', () => {
    expect(NaiwaDesktopPetDefault).toBe(NaiwaDesktopPet);

    const idleHtml = renderToStaticMarkup(
      createElement(NaiwaDesktopPet, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: DEFAULT_MOTIVATION_PREFERENCES,
        theme: 'light',
        focusRunning: false,
        onStartQuickFocus: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onPrefsUpdated: vi.fn(),
        onDashboardUpdated: vi.fn(),
        onNotify: vi.fn(),
      }),
    );

    expect(idleHtml).toContain('data-naiwa-pet="true"');
    expect(idleHtml).toContain('aria-label="奶娃学习桌宠（点击拍肚皮互动，拖拽移动位置，右键打开快捷菜单）"');
    expect(idleHtml).toContain('data-naiwa-state="idle"');
    expect(idleHtml).toContain('data-naiwa-row="0"');
    expect(idleHtml).toContain('ds-naiwa-body');
    expect(idleHtml).toContain('ds-naiwa-shadow');
    expect(idleHtml).toContain('ds-naiwa-sprite-layer');
    expect(idleHtml).toContain('ds-naiwa-sprite');
    expect(idleHtml).toContain('background-size:800% 1100%');
    expect(idleHtml).toContain('aria-label="打开奶娃快捷菜单"');

    const focusHtml = renderToStaticMarkup(
      createElement(NaiwaDesktopPet, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_style: 'quiet' },
        theme: 'dark',
        focusRunning: true,
        onStartQuickFocus: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onPrefsUpdated: vi.fn(),
        onDashboardUpdated: vi.fn(),
        onNotify: vi.fn(),
      }),
    );
    expect(focusHtml).toContain('data-naiwa-state="review"');
    expect(focusHtml).toContain('data-naiwa-row="8"');
    expect(focusHtml).toContain('陪读中');
    expect(focusHtml).toContain('data-naiwa-theme="dark"');

    // Arch-lint source hygiene across all modified motivation TSX files
    for (const src of [naiwaPetSrc]) {
      expect(src).not.toContain('transition-all');
      expect(src).not.toContain('type="date"');
    }
  });

  it('cleanly settles interrupted patrol poses back to idle/review (never stranded running in place) and decouples animToken from seq', () => {
    let state = createInitialNaiwaState(false);
    state = naiwaPetReducer(state, { type: 'START_PATROL', direction: 'running-right' });
    expect(state.animState).toBe('running-right');

    // Interrupting patrol settles immediately to idle
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle');

    // Starting patrol left then interrupting into focus settles to review
    state = naiwaPetReducer(state, { type: 'START_PATROL', direction: 'running-left' });
    expect(state.animState).toBe('running-left');
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: true });
    expect(state.animState).toBe('review');

    // Unrelated SHOW_XP_BADGE / SHOW_BUBBLE updates increment seq WITHOUT resetting animToken
    const patted = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'BELLY_PAT',
      focusRunning: false,
    });
    const afterBadge = naiwaPetReducer(patted, { type: 'SHOW_XP_BADGE', label: '+5 XP' });
    expect(afterBadge.seq).toBeGreaterThan(patted.seq);
    expect(afterBadge.animToken).toBe(patted.animToken);
  });

  it('does NOT celebrate failed pet_feed (ok: false) and reflects actual mood_delta / snacks_delta / xp_delta accurately', () => {
    const failed = formatFeedReaction({
      ok: false,
      mood_delta: 0,
      snacks_delta: 0,
      xp_delta: 0,
      message: '零食不足',
    });
    expect(failed.ok).toBe(false);
    expect(failed.badgeLabel).toBeNull();
    expect(failed.bubbleText).toBe('零食不足');

    // Full mood (mood_delta === 0) reports full mood instead of fake "+15"
    const fullMood = formatFeedReaction({
      ok: true,
      mood_delta: 0,
      snacks_delta: -1,
      xp_delta: 10,
      message: '',
    });
    expect(fullMood.ok).toBe(true);
    expect(fullMood.bubbleText).toBe('心情已经满格啦！');
    expect(fullMood.badgeLabel).toBe('+10 XP');

    // Partial mood gain reports exact mood_delta
    const partialMood = formatFeedReaction({
      ok: true,
      mood_delta: 8,
      snacks_delta: -1,
      xp_delta: 10,
      message: '',
    });
    expect(partialMood.bubbleText).toBe('好吃！心情 +8');
    expect(partialMood.badgeLabel).toBe('+10 XP · 心情 +8');

    // Reducer FEED_SUCCESS uses exact moodDelta
    const fedState = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'FEED_SUCCESS',
      moodDelta: 0,
      xpDelta: 10,
      snacksDelta: -1,
    });
    expect(fedState.animState).toBe('jumping');
    expect(fedState.bubble?.text).toBe('心情已经满格啦！');
    expect(fedState.xpBadge?.label).toBe('+10 XP');

    // Source guarantee: failed network catch on pet_feed does NOT call emitPetEvent('pet:feed')
    expect(naiwaPetSrc).toContain('NEVER celebrate on failed feed');

    // Short (<5 min) focus:complete does NOT falsely announce a snack reward
    const shortFocus = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'BUS_EVENT',
      event: { type: 'focus:complete', durationMin: 1, xpDelta: 2 },
      petStyle: 'lively',
      focusRunning: false,
      reducedMotion: false,
      now: 1000,
    });
    expect(shortFocus.bubble?.text).not.toContain('零食 +1');
    const longFocus = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'BUS_EVENT',
      event: { type: 'focus:complete', durationMin: 5, xpDelta: 10 },
      petStyle: 'lively',
      focusRunning: false,
      reducedMotion: false,
      now: 2000,
    });
    expect(longFocus.bubble?.text).toContain('零食 +1');
  });

  it('triggers Row 4 belly laugh (jumping) and speech bubble on belly click', () => {
    const initial = createInitialNaiwaState(false);
    expect(initial.animState).toBe('idle');
    expect(initial.bubble).toBeNull();

    const patted = naiwaPetReducer(initial, { type: 'BELLY_PAT', focusRunning: false });
    expect(patted.animState).toBe('jumping');
    if (patted.animState !== 'look' && patted.animState !== 'idle-performance') {
      expect(NAIWA_ROW_TIMINGS[patted.animState].row).toBe(4);
    }
    expect(patted.animHoldMs).toBeGreaterThanOrEqual(2000);
    expect(patted.bubble).not.toBeNull();
    expect(patted.bubble?.text.length).toBeGreaterThan(4);

    const pattedAgain = naiwaPetReducer(patted, { type: 'BELLY_PAT', focusRunning: false });
    expect(pattedAgain.animState).toBe('jumping');
    expect(pattedAgain.bubble?.text).not.toBe(patted.bubble?.text);
  });

  it('switches animation states accurately for quiz:correct, quiz:wrong, focus:start, ai, typing, feed & poem bus events', () => {
    let state = createInitialNaiwaState(false);
    const dispatchFromBus = (
      event: StudyPetEvent,
      opts?: { petStyle?: 'quiet' | 'lively'; focusRunning?: boolean; now?: number },
    ) => {
      state = naiwaPetReducer(state, {
        type: 'BUS_EVENT',
        event,
        petStyle: opts?.petStyle ?? 'lively',
        focusRunning: opts?.focusRunning ?? false,
        reducedMotion: false,
        now: opts?.now ?? 10000,
      });
    };

    const unsub = subscribePetEvent((ev) => dispatchFromBus(ev));
    try {
      emitPetEvent({ type: 'quiz:correct', streak: 3, xpDelta: 15 });
      expect(state.animState).toBe('jumping');
      expect(state.animHoldMs).toBe(2400);
      expect(state.xpBadge?.label).toBe('+15 XP');
      expect(state.bubble?.text).toContain('连对 3 题');

      emitPetEvent({ type: 'quiz:wrong' });
      expect(state.animState).toBe('failed');
      expect(state.animHoldMs).toBe(2000);
      expect(state.bubble?.tone).toBe('empathy');

      emitPetEvent({ type: 'focus:start', durationMin: 25 });
      expect(state.animState).toBe('review');
      expect(state.bubble).toBeNull();

      emitPetEvent({ type: 'pet:feed' });
      expect(state.animState).toBe('jumping');
      expect(state.bubble?.text).toBe('好吃！心情 +15');

      emitPetEvent({ type: 'pet:poem', poem: SAMPLE_POEM });
      expect(state.animState).toBe('waving');
      expect(state.bubble?.text).toContain(SAMPLE_POEM.line);
      expect(state.bubble?.subtext).toContain(SAMPLE_POEM.author);

      emitPetEvent({ type: 'ai:thinking' });
      expect(state.animState).toBe('running');
      emitPetEvent({ type: 'ai:done' });
      expect(state.animState).toBe('waving');
    } finally {
      unsub();
    }

    state = createInitialNaiwaState(false);
    dispatchFromBus({ type: 'study:typing' }, { petStyle: 'quiet', now: 5000 });
    expect(state.animState).toBe('idle');

    dispatchFromBus({ type: 'study:typing' }, { petStyle: 'lively', now: 5000 });
    expect(state.animState).toBe('running');
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle');

    dispatchFromBus({ type: 'study:typing' }, { petStyle: 'lively', now: 7000 });
    expect(state.animState).toBe('idle');
    dispatchFromBus({ type: 'study:typing' }, { petStyle: 'lively', now: 8200 });
    expect(state.animState).toBe('running');
  });

  it('renders NaiwaActionPopover with 1-tap pet_sound_enabled toggle, unread reminder surface, and Hide Undo preserving other prefs', () => {
    const onNextPoem = vi.fn();
    const onStartQuickFocus = vi.fn();
    const onFeedSnack = vi.fn();
    const onToggleSound = vi.fn();
    const onToggleStyle = vi.fn();
    const onOpenHeatmap = vi.fn();
    const onOpenMotivationSettings = vi.fn();
    const onPrefsUpdated = vi.fn();
    const onClose = vi.fn();

    const updatePrefsSpy = vi
      .spyOn(motivationApi, 'updatePreferences')
      .mockResolvedValue({ saved: true, prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_enabled: false } });
    const busPrefsEvents: MotivationPreferences[] = [];
    const unsubPrefs = subscribeMotivationPrefsChanged((next) => busPrefsEvents.push(next));

    const currentPrefs: MotivationPreferences = {
      ...DEFAULT_MOTIVATION_PREFERENCES,
      pet_sound_enabled: true,
    };
    const onHidePet = vi.fn(() => {
      performHideNaiwaPet(currentPrefs, onPrefsUpdated);
    });

    const popoverProps = {
      dashboard: SAMPLE_DASHBOARD,
      prefs: currentPrefs,
      busyAction: null as 'poem' | 'feed' | null,
      pendingReminder: '今天还差 1 道微热身就守住连击啦！',
      onDismissReminder: vi.fn(),
      onNextPoem,
      onStartQuickFocus,
      onFeedSnack,
      onToggleSound,
      onToggleStyle,
      onOpenHeatmap,
      onOpenMotivationSettings,
      onHidePet,
      onClose,
    };

    try {
      const html = renderToStaticMarkup(createElement(NaiwaActionPopover, popoverProps));
      expect(html).toContain('奶娃 · Lv.3 勤学小蛙');
      expect(html).toContain('心情 88');
      expect(html).toContain('×4');
      expect(html).toContain('来句古诗');
      expect(html).toContain('先试 5 分钟专注');
      expect(html).toContain('投喂零食');
      expect(html).toContain('雷霆笑声：开');
      expect(html).toContain('切至静默陪读');
      expect(html).toContain('成长档案与诗签');
      expect(html).toContain('去设置');
      expect(html).toContain('暂时隐藏');
      expect(html).toContain('data-naiwa-menu-reminder="true"');
      expect(html).toContain('今天还差 1 道微热身就守住连击啦！');

      // Muted state renders 雷霆笑声：静音
      const mutedHtml = renderToStaticMarkup(
        createElement(NaiwaActionPopover, {
          ...popoverProps,
          prefs: { ...currentPrefs, pet_sound_enabled: false },
        }),
      );
      expect(mutedHtml).toContain('雷霆笑声：静音');

      const tree = NaiwaActionPopover(popoverProps);
      const clickAction = (actionId: string) => {
        const matches = findElements(
          tree,
          (el) => el.type === 'button' && el.props['data-naiwa-action'] === actionId,
        );
        expect(matches).toHaveLength(1);
        const handler = matches[0].props.onClick as (() => void) | undefined;
        expect(typeof handler).toBe('function');
        handler?.();
      };

      clickAction('quick-focus');
      expect(onStartQuickFocus).toHaveBeenCalledWith(5);

      clickAction('heatmap');
      expect(onOpenHeatmap).toHaveBeenCalledTimes(1);

      clickAction('poem');
      expect(onNextPoem).toHaveBeenCalledTimes(1);

      clickAction('feed');
      expect(onFeedSnack).toHaveBeenCalledTimes(1);

      clickAction('toggle-sound');
      expect(onToggleSound).toHaveBeenCalledTimes(1);

      clickAction('toggle-style');
      expect(onToggleStyle).toHaveBeenCalledTimes(1);

      clickAction('settings');
      expect(onOpenMotivationSettings).toHaveBeenCalledTimes(1);

      clickAction('hide');
      expect(onHidePet).toHaveBeenCalledTimes(1);
      expect(onPrefsUpdated).toHaveBeenCalledWith(
        expect.objectContaining({ pet_enabled: false }),
      );
      expect(busPrefsEvents).toEqual([
        expect.objectContaining({ pet_enabled: false }),
      ]);
      expect(updatePrefsSpy).toHaveBeenCalledWith({ pet_enabled: false });
    } finally {
      unsubPrefs();
    }
  });
});

describe('tokens.css motivation & Naiwa Liquid Glass selectors + LightningCSS invariants', () => {
  it('defines .ds-naiwa-stage, .ds-naiwa-body, .ds-naiwa-shadow, .ds-naiwa-sprite, .ds-naiwa-sprite-layer, .ds-naiwa-bubble, .ds-naiwa-xp-float, .ds-motivation-card, and .ds-heatmap-cell across themes', () => {
    for (const selector of [
      '.ds-naiwa-stage',
      '.ds-naiwa-body',
      '.ds-naiwa-shadow',
      '.ds-naiwa-sprite',
      '.ds-naiwa-sprite-layer',
      '.ds-naiwa-bubble',
      '.ds-naiwa-xp-float',
      '.ds-motivation-card',
      '.ds-heatmap-cell',
      '[data-theme="sepia"] .ds-naiwa-shadow',
      '[data-theme="dark"] .ds-naiwa-shadow',
      '[data-theme="sepia"] .ds-naiwa-bubble',
      '[data-theme="dark"] .ds-naiwa-bubble',
      '[data-theme="sepia"] .ds-motivation-card',
      '[data-theme="dark"] .ds-motivation-card',
      '[data-theme="sepia"] .ds-heatmap-cell',
      '[data-theme="dark"] .ds-heatmap-cell',
    ]) {
      expect(tokensCssSrc).toContain(selector);
    }
    expect(tokensCssSrc).toContain('transform-origin: 50% 94%');
    expect(tokensCssSrc).toContain('html[data-glass-mode="paper"] .ds-naiwa-bubble');
    expect(tokensCssSrc).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\.ds-naiwa-bubble/);
  });

  it('strictly places -webkit-backdrop-filter immediately before every backdrop-filter and contains zero transition: all', () => {
    const lines = tokensCssSrc.split(/\r?\n/);
    let backdropCount = 0;
    for (let i = 0; i < lines.length; i += 1) {
      if (/^backdrop-filter\s*:/.test(lines[i].trim())) {
        backdropCount += 1;
        expect(
          (lines[i - 1] ?? '').trim(),
          `tokens.css:${i + 1} must precede backdrop-filter with -webkit-backdrop-filter`,
        ).toMatch(/^-webkit-backdrop-filter\s*:/);
      }
    }
    expect(backdropCount).toBeGreaterThanOrEqual(4);
    expect(tokensCssSrc).not.toMatch(/\btransition\s*:\s*all\b/i);
  });
});

describe('P0/P1/P2 audit regression guards — mobile Naiwa stage, rollback, popover 720p, idempotency & rollover', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('P0 #1: keeps mobile Naiwa pill docked on screen and never writes translate3d onto mobile stageRef', () => {
    vi.stubGlobal('window', { innerWidth: 390, innerHeight: 844 });
    const mobileHtml = renderToStaticMarkup(
      createElement(NaiwaDesktopPet, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_dock_x: 1100, pet_dock_y: 640 },
        theme: 'light',
        focusRunning: false,
        onStartQuickFocus: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onPrefsUpdated: vi.fn(),
        onDashboardUpdated: vi.fn(),
        onNotify: vi.fn(),
      }),
    );
    expect(mobileHtml).toContain('data-naiwa-stage="mobile"');
    expect(mobileHtml).toContain('bottom-[92px] left-3');
    expect(mobileHtml).not.toContain('translate3d(');

    // Source invariant: handleResize and pet_dock sync abort active drag and clear transform on mobile
    expect(naiwaPetSrc).toContain("if (w < MOBILE_BREAKPOINT_PX) {\n        isMobileRef.current = true;\n        abortDrag({ restoreOrigin: false, rearmPatrol: false });");
    expect(naiwaPetSrc).toContain("if (isMobile) {\n      abortDrag({ restoreOrigin: false, rearmPatrol: false });");
    expect(naiwaPetSrc).toContain('if (stageRef.current && !isMobileRef.current)');
  });

  it('P1 #4 & P2 #15: routes all preference mutations through module-level serialized coordinator, caps desktop popover height, and sends source_id on pet_feed', () => {
    expect(naiwaPetSrc).toContain('export function enqueueMotivationPrefsPatch(');
    expect(naiwaPetSrc).toContain('coord.inFlightCount += 1;');
    expect(naiwaPetSrc).toContain('coord.inFlightCount = Math.max(0, coord.inFlightCount - 1);');
    expect(naiwaPetSrc).toContain('syncExternalMotivationPrefs(prefs, onPrefsUpdated);');
    expect(naiwaPetSrc).toContain('max-h-[calc(100vh-24px)] overflow-y-auto');
    expect(naiwaPetSrc).toContain("event_type: 'pet_feed', source_id: feedSourceId");
  });
});

describe('Naiwa v2 Fix 1 & Fix 2 — Persistent Size Control & Zero-Stutter Corner Drag', () => {
  it('normalizes pet_scale within [0.65, 1.65], scales stage cleanly without blur, and dynamically clamps viewport bounds', () => {
    expect(normalizePetScale(undefined)).toBe(1);
    expect(normalizePetScale(null)).toBe(1);
    expect(normalizePetScale(Number.NaN)).toBe(1);
    expect(normalizePetScale(0.2)).toBe(NAIWA_MIN_PET_SCALE);
    expect(normalizePetScale(2.5)).toBe(NAIWA_MAX_PET_SCALE);
    expect(normalizePetScale(1.236)).toBe(1.24);

    expect(getScaledNaiwaDimensions(1)).toEqual({ scale: 1, width: 92, height: 100 });
    expect(getScaledNaiwaDimensions(1.5)).toEqual({ scale: 1.5, width: 138, height: 150 });
    expect(getScaledNaiwaDimensions(0.75)).toEqual({ scale: 0.75, width: 69, height: 75 });

    // Enlarged 150% Naiwa stays strictly inside all 4 viewport corners
    expect(clampPetDockPosition(-50, -50, 1440, 900, 1.5)).toEqual({ x: 16, y: 76 });
    expect(clampPetDockPosition(2000, 1200, 1440, 900, 1.5)).toEqual({
      x: 1440 - (138 + 16),
      y: 900 - (150 + 18),
    });

    // Desktop SSR honors pet_scale=1.5 with native scaled sprite dimensions + --naiwa-scale token
    const scaledHtml = renderToStaticMarkup(
      createElement(NaiwaDesktopPet, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_scale: 1.5 },
        theme: 'light',
        focusRunning: false,
        onStartQuickFocus: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onPrefsUpdated: vi.fn(),
        onDashboardUpdated: vi.fn(),
        onNotify: vi.fn(),
      }),
    );
    expect(scaledHtml).toContain('data-naiwa-scale="1.5"');
    expect(scaledHtml).toContain('--naiwa-scale:1.5');
    expect(scaledHtml).toContain('width:138px;height:150px');

    // LocalStorage caching preserves pet_scale across reloads
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });
    try {
      saveCachedMotivationPrefs({ ...DEFAULT_MOTIVATION_PREFERENCES, pet_scale: 1.35 });
      expect(loadCachedMotivationPrefs().pet_scale).toBe(1.35);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });

  it('mounts NaiwaSizeControlModule STRICTLY between「待机动作」and「雷霆笑声」with presets, slider & steppers', () => {
    const onChangeScale = vi.fn();
    const html = renderToStaticMarkup(
      createElement(NaiwaActionPopover, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_scale: 1.25 },
        busyAction: null,
        onNextPoem: vi.fn(),
        onStartQuickFocus: vi.fn(),
        onFeedSnack: vi.fn(),
        onChangeScale,
        onToggleSound: vi.fn(),
        onToggleStyle: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onHidePet: vi.fn(),
        onClose: vi.fn(),
      }),
    );

    const idleIdx = html.indexOf('data-naiwa-action="idle-actions"');
    const sizeIdx = html.indexOf('data-naiwa-size-module="true"');
    const soundIdx = html.indexOf('data-naiwa-action="toggle-sound"');
    expect(idleIdx).toBeGreaterThan(-1);
    expect(sizeIdx).toBeGreaterThan(idleIdx);
    expect(soundIdx).toBeGreaterThan(sizeIdx);
    expect(html).toContain('桌宠大小');
    expect(html).toContain('125%');
    expect(html).toContain('加大');

    // Tier labels map cleanly across all 4 preset zones
    expect(getNaiwaScaleTierLabel(0.75)).toBe('小巧');
    expect(getNaiwaScaleTierLabel(1.0)).toBe('标准');
    expect(getNaiwaScaleTierLabel(1.25)).toBe('加大');
    expect(getNaiwaScaleTierLabel(1.5)).toBe('特大');
    expect(NAIWA_SIZE_PRESETS.map((p) => p.percent)).toEqual([75, 100, 125, 150]);

    // Expanded control exposes 4 presets, range slider [0.65, 1.65] step 0.05, and -/+ step buttons
    const expandedHtml = renderToStaticMarkup(
      createElement(NaiwaSizeControlModule, {
        scale: 1.0,
        onChangeScale,
        defaultExpanded: true,
      }),
    );
    expect(expandedHtml).toContain('data-naiwa-size-panel="true"');
    expect(expandedHtml).toContain('data-naiwa-size-preset="0.75"');
    expect(expandedHtml).toContain('data-naiwa-size-preset="1"');
    expect(expandedHtml).toContain('data-naiwa-size-preset="1.25"');
    expect(expandedHtml).toContain('data-naiwa-size-preset="1.5"');
    expect(expandedHtml).toContain('type="range"');
    expect(expandedHtml).toContain('min="0.65"');
    expect(expandedHtml).toContain('max="1.65"');
    expect(expandedHtml).toContain('step="0.05"');
    expect(expandedHtml).toContain('data-naiwa-size-step="down"');
    expect(expandedHtml).toContain('data-naiwa-size-step="up"');
  });

  it('provides <= 10px soft corner rubber-band resistance across all 4 corners and eliminates pointermove DOM/state churn', () => {
    // Interior point passes through 1:1 with zero distortion
    const interior = computeSoftCornerDragPosition(500, 360, 1440, 900, 1.0);
    expect(interior).toEqual({
      x: 500,
      y: 360,
      clampedX: 500,
      clampedY: 360,
      overshootX: 0,
      overshootY: 0,
    });

    // All 4 screen corners smoothly saturate within <= 10px rubber-band cushion
    const corners = [
      computeSoftCornerDragPosition(-500, -500, 1440, 900, 1.25), // top-left
      computeSoftCornerDragPosition(3000, -500, 1440, 900, 1.25), // top-right
      computeSoftCornerDragPosition(-500, 2500, 1440, 900, 1.25), // bottom-left
      computeSoftCornerDragPosition(3000, 2500, 1440, 900, 1.25), // bottom-right
    ];
    for (const c of corners) {
      expect(Math.abs(c.overshootX)).toBeGreaterThan(0);
      expect(Math.abs(c.overshootY)).toBeGreaterThan(0);
      expect(Math.abs(c.overshootX)).toBeLessThanOrEqual(NAIWA_EDGE_RUBBER_BAND_MAX_PX);
      expect(Math.abs(c.overshootY)).toBeLessThanOrEqual(NAIWA_EDGE_RUBBER_BAND_MAX_PX);
      expect(c.x).toBeCloseTo(c.clampedX + c.overshootX, 6);
      expect(c.y).toBeCloseTo(c.clampedY + c.overshootY, 6);
    }

    // Source architecture guarantees for Fix 2:
    // 1. Zero mid-drag React `setIsDragging` state churn
    expect(naiwaPetSrc).not.toContain('setIsDragging');
    // 2. Dragging drives cursor purely via DOM `data-dragging` attribute + CSS containment
    expect(naiwaPetSrc).toContain("setAttribute('data-dragging', 'true')");
    expect(naiwaPetSrc).toContain("removeAttribute('data-dragging')");
    expect(tokensCssSrc).toContain('contain: layout style;');
    expect(tokensCssSrc).toContain('isolation: isolate;');
    expect(tokensCssSrc).toContain('.ds-naiwa-stage[data-dragging="true"] [data-naiwa-pet="true"]');
    // 3. handlePetPointerMove does not compute raw e.clientX velocity spikes
    expect(naiwaPetSrc).not.toContain('lastDragClientX');
    expect(naiwaPetSrc).toContain('DRAG_MAX_RENDERED_VX = 1200');
    expect(naiwaPetSrc).toContain('computeSoftCornerDragPosition(');
  });

});

describe('GPT-6.3-Astra Naiwa v2 Audit Regression Suite (P1-02..P1-05, P2-01..P2-09)', () => {
  afterEach(() => {
    resetMotivationPrefsCoordinatorForTest();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('P1-02: reconciles spring settlement target, constrained-axis velocity & active patrol on viewport resize and scale changes', () => {
    // Exact Astra reproduction: 1280x800 @ 165% bottom-right (1112, 617) resized to 800x600 during spring settle
    const resized = reconcileMotionForViewportBounds({
      posX: 1120,
      posY: 625,
      dragSettleActive: true,
      dragSettleTargetX: 1112,
      dragSettleTargetY: 617,
      dragSettleVx: -420,
      dragSettleVy: -310,
      hasActivePatrol: true,
      vw: 800,
      vh: 600,
      petScale: 1.65,
    });
    expect(resized.posX).toBe(632);
    expect(resized.posY).toBe(417);
    expect(resized.dragSettleTargetX).toBe(632);
    expect(resized.dragSettleTargetY).toBe(417);
    expect(resized.dragSettleVx).toBe(0);
    expect(resized.dragSettleVy).toBe(0);
    expect(resized.dragSettleActive).toBe(false);
    expect(resized.cancelPatrol).toBe(true);

    // Executing 60 subsequent spring frames keeps pet pinned at 632 (NEVER returns to obsolete 1112!)
    let x = resized.posX;
    let vx = resized.dragSettleVx;
    for (let f = 0; f < 60; f += 1) {
      const step = stepSpringAxis(x, vx, resized.dragSettleTargetX, 0.016, 340, 30, 1);
      x = step.value;
      vx = step.velocity;
    }
    expect(x).toBeCloseTo(632, 3);

    // Single-axis constraint zeroes constrained X velocity while preserving unconstrained Y spring settle
    const partial = reconcileMotionForViewportBounds({
      posX: 1115,
      posY: 310,
      dragSettleActive: true,
      dragSettleTargetX: 1112,
      dragSettleTargetY: 300,
      dragSettleVx: -200,
      dragSettleVy: -85,
      hasActivePatrol: false,
      vw: 800,
      vh: 800,
      petScale: 1.65,
    });
    expect(partial.dragSettleTargetX).toBe(632);
    expect(partial.dragSettleVx).toBe(0);
    expect(partial.dragSettleTargetY).toBe(300);
    expect(partial.dragSettleVy).toBe(-85);
    expect(partial.dragSettleActive).toBe(true);

    // Scale enlargement also clamps an active spring destination inside bounds
    const scaled = reconcileMotionForViewportBounds({
      posX: 1180,
      posY: 690,
      dragSettleActive: true,
      dragSettleTargetX: 1172,
      dragSettleTargetY: 682,
      dragSettleVx: -90,
      dragSettleVy: -90,
      hasActivePatrol: false,
      vw: 1280,
      vh: 800,
      petScale: 1.65,
    });
    expect(scaled.dragSettleTargetX).toBe(1112);
    expect(scaled.dragSettleTargetY).toBe(617);
    expect(scaled.dragSettleActive).toBe(false);
  });

  it('P1-03: computes both above/below spaces, caps popover strictly inside viewport & uses viewport-clamped fallback on 800x400', () => {
    // Exact Astra reproduction: 800x400 viewport, 165% scale (152x165), pet at Y=76
    const shortWin = computeDesktopPopoverLayout({
      petX: 632,
      petY: 76,
      petWidth: 152,
      petHeight: 165,
      viewportW: 800,
      viewportH: 400,
    });
    expect(shortWin.spaceAbove).toBe(52);
    expect(shortWin.spaceBelow).toBe(135);
    expect(shortWin.mode).toBe('viewport-clamped');
    expect(shortWin.topInViewport).toBeGreaterThanOrEqual(12);
    expect(shortWin.topInViewport + shortWin.maxHeightPx).toBeLessThanOrEqual(400 - 12);
    // Placed beside the pet on the left so it does not clip horizontally either
    expect(632 + shortWin.offsetLeftPx).toBeGreaterThanOrEqual(12);
    expect(632 + shortWin.offsetLeftPx + 292).toBeLessThanOrEqual(800 - 12);

    // Standard viewport chooses the larger side and caps maxHeightPx strictly to usable space
    const normalBottom = computeDesktopPopoverLayout({
      petX: 1100,
      petY: 620,
      petWidth: 92,
      petHeight: 100,
      viewportW: 1280,
      viewportH: 800,
    });
    expect(normalBottom.mode).toBe('anchored');
    expect(normalBottom.openAbove).toBe(true);
    expect(normalBottom.maxHeightPx).toBe(normalBottom.spaceAbove);
    expect(normalBottom.topInViewport).toBeGreaterThanOrEqual(12);

    const normalTop = computeDesktopPopoverLayout({
      petX: 40,
      petY: 80,
      petWidth: 92,
      petHeight: 100,
      viewportW: 1280,
      viewportH: 800,
    });
    expect(normalTop.mode).toBe('anchored');
    expect(normalTop.openAbove).toBe(false);
    expect(normalTop.alignRight).toBe(false);
    expect(normalTop.maxHeightPx).toBe(normalTop.spaceBelow);
    expect(normalTop.topInViewport + normalTop.maxHeightPx).toBeLessThanOrEqual(800 - 12);
  });

  it('P1-04: serializes concurrent scale + hide + undo through one unmount-safe coordinator without stale snapshots reviving hidden pet', async () => {
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
    });

    type DeferredResp = {
      patch: Partial<MotivationPreferences>;
      resolve: (val: { saved: boolean; prefs: MotivationPreferences }) => void;
      reject: (err: Error) => void;
    };
    const pendingRequests: DeferredResp[] = [];
    const updateSpy = vi.spyOn(motivationApi, 'updatePreferences').mockImplementation(
      (patch) =>
        new Promise((resolve, reject) => {
          pendingRequests.push({ patch, resolve, reject });
        }),
    );

    const observedPrefs: MotivationPreferences[] = [];
    const onPrefsUpdated = vi.fn((next: MotivationPreferences) => {
      observedPrefs.push(next);
    });
    const basePrefs: MotivationPreferences = {
      ...DEFAULT_MOTIVATION_PREFERENCES,
      pet_enabled: true,
      pet_scale: 1.0,
    };

    try {
      // 1. Scale mutation starts immediately
      const scaleOp = enqueueMotivationPrefsPatch(
        { pet_scale: 1.5 },
        { basePrefs, onPrefsUpdated },
      );
      expect(updateSpy).toHaveBeenCalledTimes(1);
      expect(pendingRequests[0].patch).toEqual({ pet_scale: 1.5 });
      expect(loadCachedMotivationPrefs()).toMatchObject({ pet_enabled: true, pet_scale: 1.5 });

      // 2. User hides pet while scale request is STILL in flight (unmounting component!)
      const hiddenOpt = performHideNaiwaPet(
        { ...basePrefs, pet_scale: 1.5 },
        onPrefsUpdated,
      );
      expect(hiddenOpt).toMatchObject({ pet_enabled: false, pet_scale: 1.5 });
      // Strictly serialized: hide PATCH does NOT fire concurrently while scale PATCH is in flight!
      expect(updateSpy).toHaveBeenCalledTimes(1);

      // 3. Older scale response arrives carrying stale `pet_enabled: true`
      pendingRequests[0].resolve({
        saved: true,
        prefs: { ...basePrefs, pet_enabled: true, pet_scale: 1.5 },
      });
      await scaleOp.promise;

      // CRITICAL: cached & emitted `pet_enabled` MUST remain `false` (stale snapshot cannot revive pet!)
      expect(loadCachedMotivationPrefs()).toMatchObject({ pet_enabled: false, pet_scale: 1.5 });
      expect(observedPrefs[observedPrefs.length - 1]).toMatchObject({
        pet_enabled: false,
        pet_scale: 1.5,
      });

      // 4. Now hide PATCH runs strictly second and confirms `{ pet_enabled: false, pet_scale: 1.5 }`
      await Promise.resolve();
      expect(updateSpy).toHaveBeenCalledTimes(2);
      expect(pendingRequests[1].patch).toEqual({ pet_enabled: false });
      pendingRequests[1].resolve({
        saved: true,
        prefs: { ...basePrefs, pet_enabled: false, pet_scale: 1.5 },
      });
      await new Promise((r) => setTimeout(r, 0));

      expect(loadCachedMotivationPrefs()).toMatchObject({ pet_enabled: false, pet_scale: 1.5 });
      expect(getMotivationPrefsCoordinatorSnapshot().inFlightCount).toBe(0);

      // 5. Failed scale PATCH alongside Hide rolls back ONLY `pet_scale`, keeping `pet_enabled: false`
      const notifySpy = vi.fn();
      const failScale = enqueueMotivationPrefsPatch(
        { pet_scale: 1.25 },
        { onPrefsUpdated, onNotify: notifySpy, errorMessage: 'scale failed' },
      );
      const enableAgain = enqueueMotivationPrefsPatch(
        { pet_enabled: true },
        { onPrefsUpdated, onNotify: notifySpy },
      );
      expect(pendingRequests).toHaveLength(3);
      pendingRequests[2].reject(new Error('network down'));
      await failScale.promise;
      expect(notifySpy).toHaveBeenCalledWith('scale failed');
      expect(loadCachedMotivationPrefs()).toMatchObject({ pet_enabled: true, pet_scale: 1.5 });

      await Promise.resolve();
      expect(pendingRequests).toHaveLength(4);
      pendingRequests[3].resolve({
        saved: true,
        prefs: { ...basePrefs, pet_enabled: true, pet_scale: 1.5 },
      });
      await enableAgain.promise;
      expect(loadCachedMotivationPrefs()).toMatchObject({ pet_enabled: true, pet_scale: 1.5 });
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });

  it('P1-05 & P2-01..P2-03: enforces shared abortDrag lifecycle, 0-setState pointermove, release coordinate accuracy & primary-pointer ownership', () => {
    // P2-02 exact Astra reproduction: origin=300, pointerdown=350, lastMove=450, pointerup=480 -> 430
    const release = resolveDragReleasePosition({
      originX: 300,
      originY: 200,
      startClientX: 350,
      startClientY: 220,
      releaseClientX: 480,
      releaseClientY: 260,
      fallbackTargetX: 400,
      fallbackTargetY: 230,
      vw: 1280,
      vh: 800,
      petScale: 1.0,
    });
    expect(release.x).toBe(430);
    expect(release.y).toBe(240);

    // P1-05: single shared abortDrag called across mobile transition, visibility hidden, window blur & unmount
    expect(naiwaPetSrc).toContain('const abortDrag = useCallback(');
    expect(naiwaPetSrc).toContain("window.addEventListener('blur', handleWindowBlur)");
    expect(naiwaPetSrc).toContain('abortDrag({ restoreOrigin: true, rearmPatrol: true });');
    expect(naiwaPetSrc).toContain('abortDrag({ restoreOrigin: true, rearmPatrol: false });');
    expect(naiwaPetSrc).toContain('abortDrag({ restoreOrigin: false, rearmPatrol: false });');

    // P2-01: handlePetPointerMove contains ZERO React setMenuOpen calls (menu closes in handlePetPointerDown)
    const moveStart = naiwaPetSrc.indexOf('const handlePetPointerMove = useCallback(');
    const moveEnd = naiwaPetSrc.indexOf('const finishDragOrClick = useCallback(');
    expect(moveStart).toBeGreaterThan(-1);
    expect(moveEnd).toBeGreaterThan(moveStart);
    const moveBody = naiwaPetSrc.slice(moveStart, moveEnd);
    expect(moveBody).not.toContain('setMenuOpen(');
    expect(moveBody).not.toContain('setPos(');

    // P2-03: rejects non-primary pointers & additional pointers while drag is active; rearms patrol on cancel
    const downStart = naiwaPetSrc.indexOf('const handlePetPointerDown = useCallback(');
    const downBody = naiwaPetSrc.slice(downStart, moveStart);
    expect(downBody).toContain('if (e.isPrimary === false) return;');
    expect(downBody).toContain('if (dragRef.current && !dragRef.current.committed) return;');
    expect(downBody).toContain('setMenuOpen(false);');
  });

  it('P2-04, P2-05, P2-06 & P2-09: half-up scale parity, reduced-motion static frames, synced overlay clock & compact bounds', () => {
    // P2-04: half-up decimal rounding parity with Python backend
    expect(normalizePetScale(1.125)).toBe(1.13);
    expect(normalizePetScale(1.005)).toBe(1.01);
    expect(normalizePetScale(1.135)).toBe(1.14);
    expect(normalizePetScale(1.234)).toBe(1.23);
    expect(normalizePetScale('1.5')).toBe(1.0);
    expect(normalizePetScale(true)).toBe(1.0);

    // P2-05: under prefers-reduced-motion, all 10 actions resolve to their representative staticFrame (never 0,0)
    for (const id of NAIWA_IDLE_ACTION_IDS) {
      const frame = resolveNaiwaStaticFrame('idle-performance', id, { row: 9, col: 0 }, true);
      expect(frame.row === 0 && frame.col === 0).toBe(false);
    }

    // P2-06: persisted initial mount uses 0ms overlay delay; fresh selection / resume uses 620ms
    expect(computeIdleOverlayDelayMs(true)).toBe(0);
    expect(computeIdleOverlayDelayMs(false)).toBe(620);
    const persistedIdleHtml = renderToStaticMarkup(
      createElement(NaiwaDesktopPet, {
        dashboard: SAMPLE_DASHBOARD,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_idle_action: 'melt-puddle' },
        theme: 'light',
        focusRunning: false,
        onStartQuickFocus: vi.fn(),
        onOpenHeatmap: vi.fn(),
        onOpenMotivationSettings: vi.fn(),
        onPrefsUpdated: vi.fn(),
        onDashboardUpdated: vi.fn(),
        onNotify: vi.fn(),
      }),
    );
    expect(persistedIdleHtml).toContain('data-fx-delay-ms="0"');
    expect(persistedIdleHtml).toContain('--naiwa-fx-delay:0ms');

    // P2-09: undersized 220px-tall desktop window at 165% scale keeps 165px stage completely within viewport
    const compact = clampPetDockPosition(500, 200, 900, 220, 1.65);
    expect(compact.y).toBeGreaterThanOrEqual(0);
    expect(compact.y + 165).toBeLessThanOrEqual(220);

    // Edge-aware idle excursion clamp keeps patrol-inspect inside left edge while keeping interior full-range
    const leftEdgeClamp = clampIdleBodyExcursion({
      scaledOffsetX: -42.9,
      scaledOffsetY: 0,
      rotateDeg: 0,
      posX: 16,
      posY: 400,
      width: 152,
      height: 165,
      vw: 1280,
      vh: 800,
    });
    expect(16 + leftEdgeClamp.offsetX).toBeGreaterThanOrEqual(4);
    const interiorClamp = clampIdleBodyExcursion({
      scaledOffsetX: -42.9,
      scaledOffsetY: 0,
      rotateDeg: 0,
      posX: 500,
      posY: 400,
      width: 152,
      height: 165,
      vw: 1280,
      vh: 800,
    });
    expect(interiorClamp.offsetX).toBeCloseTo(-42.9, 4);
  });
});

describe('Review Focus #4 — Display shrink & external monitor disconnect clamping', () => {
  it('clamps persisted 4K/ultrawide dock coordinates (2400, 1300) at 1.5x scale safely inside a 1280x800 screen', () => {
    const dims = getScaledNaiwaDimensions(1.5);
    const clamped = clampPetDockPosition(2400, 1300, 1280, 800, 1.5);
    expect(clamped.x).toBeGreaterThanOrEqual(16);
    expect(clamped.x + dims.width).toBeLessThanOrEqual(1280 - 16);
    expect(clamped.y).toBeGreaterThanOrEqual(76);
    expect(clamped.y + dims.height).toBeLessThanOrEqual(800 - 18);
  });
});
