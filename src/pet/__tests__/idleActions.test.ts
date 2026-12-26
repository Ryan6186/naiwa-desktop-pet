import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  NAIWA_ROW_TIMINGS,
  NaiwaActionPopover,
  createInitialNaiwaState,
  naiwaPetReducer,
} from '../NaiwaDesktopPet';
import {
  NAIWA_IDLE_ENTRANCE_MS,
  NAIWA_ABSURD_IDLE_ACTIONS,
  NAIWA_IDLE_ACTIONS,
  NAIWA_IDLE_TOTAL_BEATS,
  NAIWA_SUPERVISOR_IDLE_ACTIONS,
  NAIWA_VALID_SPRITE_COLS,
  getPetIdleActionPreferenceLabel,
  normalizePetIdleActionPreference,
  pickRandomNaiwaIdleAction,
  resolveIdleHomeAnim,
  resolveNaiwaIdlePlayback,
} from '../naiwaIdleActions';
import { NaiwaIdleActionModule } from '../NaiwaIdleActionModule';
import { NaiwaIdleActionOverlay, sanitizeSvgInstanceId } from '../NaiwaIdleActionOverlay';
import {
  DEFAULT_MOTIVATION_PREFERENCES,
  NAIWA_IDLE_ACTION_IDS,
  type MotivationPreferences,
  type NaiwaIdleActionId,
  type StudyPetEvent,
} from '../types';

const tokensCssSrc = readFileSync(
  new URL('../../styles/naiwa.css', import.meta.url),
  'utf8',
) as string;

const POPOVER_BASE_PROPS = {
  dashboard: null,
  prefs: DEFAULT_MOTIVATION_PREFERENCES,
  busyAction: null as 'poem' | 'feed' | null,
  onNextPoem: () => undefined,
  onStartQuickFocus: () => undefined,
  onFeedSnack: () => undefined,
  onToggleStyle: () => undefined,
  onOpenHeatmap: () => undefined,
  onOpenMotivationSettings: () => undefined,
  onHidePet: () => undefined,
  onClose: () => undefined,
};

function sendBus(state: ReturnType<typeof createInitialNaiwaState>, event: StudyPetEvent) {
  return naiwaPetReducer(state, {
    type: 'BUS_EVENT',
    event,
    petStyle: 'lively',
    focusRunning: false,
    reducedMotion: false,
    now: 10_000,
  });
}

describe('naiwaIdleActions — 10 distinct idle action specifications', () => {
  it('contains exactly 10 unique actions: 5 absurd + 5 formal supervision with non-overlapping styles', () => {
    expect(NAIWA_IDLE_ACTIONS).toHaveLength(10);
    expect(NAIWA_ABSURD_IDLE_ACTIONS).toHaveLength(5);
    expect(NAIWA_SUPERVISOR_IDLE_ACTIONS).toHaveLength(5);
    expect(NAIWA_IDLE_ACTION_IDS).toHaveLength(10);

    const ids = NAIWA_IDLE_ACTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(10);
    expect(ids.sort()).toEqual([...NAIWA_IDLE_ACTION_IDS].sort());

    // Style tags and names are all unique (no two actions share a stylistic label)
    expect(new Set(NAIWA_IDLE_ACTIONS.map((s) => s.styleTag)).size).toBe(10);
    expect(new Set(NAIWA_IDLE_ACTIONS.map((s) => s.name)).size).toBe(10);

    // Formal group is explicitly about supervision; absurd group uses distinct humor labels
    for (const spec of NAIWA_SUPERVISOR_IDLE_ACTIONS) {
      expect(spec.effectGoalLabel).toBe('督学机制');
      expect(spec.effectGoalText).toContain('监督你');
      expect(spec.effectGoalText).toContain('监督别人');
    }
    for (const spec of NAIWA_ABSURD_IDLE_ACTIONS) {
      expect(spec.effectGoalLabel).toBe('离谱机制');
    }
  });

  it('provides complete trigger / effect / idle-membership explanations on all 10 actions', () => {
    for (const spec of NAIWA_IDLE_ACTIONS) {
      expect(spec.triggerText.length).toBeGreaterThanOrEqual(25);
      expect(spec.effectText.length).toBeGreaterThanOrEqual(35);
      expect(spec.idleReasonText.length).toBeGreaterThanOrEqual(35);
      expect(spec.effectGoalText.length).toBeGreaterThanOrEqual(25);
      expect(spec.idleReasonText).toMatch(/循环|槽位|空闲|待机/);
    }
  });

  it('only references non-empty spritesheet cells (never transparent/blank columns)', () => {
    const isValidCell = (row: number, col: number) =>
      (NAIWA_VALID_SPRITE_COLS[row] ?? []).includes(col);

    for (const spec of NAIWA_IDLE_ACTIONS) {
      expect(isValidCell(spec.staticFrame.row, spec.staticFrame.col)).toBe(true);
      expect(isValidCell(spec.entrance.anticipation.row, spec.entrance.anticipation.col)).toBe(true);
      expect(isValidCell(spec.entrance.air.row, spec.entrance.air.col)).toBe(true);
      expect(isValidCell(spec.entrance.land.row, spec.entrance.land.col)).toBe(true);

      let cursor = 0;
      for (const f of spec.frames) {
        expect(isValidCell(f.row, f.col)).toBe(true);
        expect(f.durationMs).toBeGreaterThan(0);
        expect(f.startMs).toBeCloseTo(cursor, 5);
        cursor += f.durationMs;
        expect(f.endMs).toBeCloseTo(cursor, 5);
      }
      expect(spec.cycleMs).toBeGreaterThanOrEqual(4400);
      expect(spec.cycleMs).toBeLessThanOrEqual(9000);
      expect(cursor).toBeCloseTo(spec.cycleMs, 5);
      expect(spec.frames.length).toBeLessThanOrEqual(NAIWA_IDLE_TOTAL_BEATS);
    }
  });

  it('performs a real jump-out entrance and closes every loop pose without jump discontinuities', () => {
    for (const spec of NAIWA_IDLE_ACTIONS) {
      // Entrance phase starts in anticipation and physically jumps upward
      const t0 = resolveNaiwaIdlePlayback(spec.id, 0);
      expect(t0.phase).toBe('entrance');

      let minOffsetY = Infinity;
      let maxRotation = -Infinity;
      let minScale = Infinity;
      let maxScale = -Infinity;
      for (let ms = 0; ms <= NAIWA_IDLE_ENTRANCE_MS + spec.cycleMs; ms += 17) {
        const pb = resolveNaiwaIdlePlayback(spec.id, ms, { entranceHeightPx: 40 });
        expect(Number.isFinite(pb.pose.offsetX)).toBe(true);
        expect(Number.isFinite(pb.pose.offsetY)).toBe(true);
        expect(Number.isFinite(pb.pose.rotateDeg)).toBe(true);
        expect(pb.pose.scaleX).toBeGreaterThan(0.4);
        expect(pb.pose.scaleY).toBeGreaterThan(0.4);
        expect(pb.pose.scaleX).toBeLessThan(1.6);
        expect(pb.pose.scaleY).toBeLessThan(1.6);
        minOffsetY = Math.min(minOffsetY, pb.pose.offsetY);
        maxRotation = Math.max(maxRotation, pb.pose.rotateDeg);
        minScale = Math.min(minScale, pb.pose.scaleX, pb.pose.scaleY);
        maxScale = Math.max(maxScale, pb.pose.scaleX, pb.pose.scaleY);
        expect(isFiniteCell(pb.row, pb.col)).toBe(true);
      }
      expect(minScale).toBeLessThan(0.95); // squash deformation exists
      expect(maxScale).toBeGreaterThan(1.03); // stretch deformation exists

      if (spec.id === 'gravity-off') {
        // Gravity-off flips 180° onto its head with compensating translation
        expect(maxRotation).toBeGreaterThanOrEqual(180);
        expect(minOffsetY).toBeLessThanOrEqual(-120);
      } else {
        // Jump-out lifts the frog visibly into the air
        expect(minOffsetY).toBeLessThanOrEqual(-34);
      }

      // Pose at loop start == pose after exactly one full cycle (mathematical loop closure)
      const loopStart = resolveNaiwaIdlePlayback(spec.id, NAIWA_IDLE_ENTRANCE_MS);
      const loopWrap = resolveNaiwaIdlePlayback(spec.id, NAIWA_IDLE_ENTRANCE_MS + spec.cycleMs);
      expect(loopWrap.phase).toBe('loop');
      expect(loopStart.pose.offsetX).toBeCloseTo(loopWrap.pose.offsetX, 5);
      expect(loopStart.pose.offsetY).toBeCloseTo(loopWrap.pose.offsetY, 5);
      expect(loopStart.pose.rotateDeg).toBeCloseTo(loopWrap.pose.rotateDeg, 5);
      expect(loopStart.pose.scaleX).toBeCloseTo(loopWrap.pose.scaleX, 5);
      expect(loopStart.pose.scaleY).toBeCloseTo(loopWrap.pose.scaleY, 5);
    }
  });

  it('produces 10 genuinely distinct motion+frame choreographies (not re-skins of one loop)', () => {
    const signatures = NAIWA_IDLE_ACTIONS.map((spec) => {
      const parts: string[] = [];
      for (let i = 0; i < 48; i += 1) {
        const ms = NAIWA_IDLE_ENTRANCE_MS + (i / 48) * spec.cycleMs;
        const pb = resolveNaiwaIdlePlayback(spec.id, ms);
        parts.push(
          `${pb.row}:${pb.col}:${pb.pose.offsetX.toFixed(1)}:${pb.pose.offsetY.toFixed(1)}:${pb.pose.rotateDeg.toFixed(1)}:${pb.pose.scaleX.toFixed(2)}`,
        );
      }
      return parts.join('|');
    });
    expect(new Set(signatures).size).toBe(10);
  });
});

function isFiniteCell(row: number, col: number): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(col) &&
    (NAIWA_VALID_SPRITE_COLS[row] ?? []).includes(col)
  );
}

describe('naiwaPetReducer — idle-slot semantics (why these are idle actions)', () => {
  it('SELECT_IDLE_ACTION enters persistent idle-performance with animHoldMs=null and zero economy side effects', () => {
    const initial = createInitialNaiwaState(false);
    expect(initial.animState).toBe('idle');
    expect(initial.idleActionId).toBeNull();

    for (const id of NAIWA_IDLE_ACTION_IDS) {
      const next = naiwaPetReducer(initial, {
        type: 'SELECT_IDLE_ACTION',
        preference: id,
        focusRunning: false,
      });
      expect(next.animState).toBe('idle-performance');
      expect(next.animHoldMs).toBeNull(); // persistent idle slot, NOT a timed one-shot reaction
      expect(next.idlePreference).toBe(id);
      expect(next.idleActionId).toBe(id);
      expect(next.idleActionToken).toBe(initial.idleActionToken + 1);
      expect(next.animToken).toBeGreaterThan(initial.animToken);
      // Never fabricate XP, snacks, mood or pat counts
      expect(next.xpBadge).toBe(initial.xpBadge);
      expect(next.patCount).toBe(initial.patCount);
      expect(next.bubble?.text?.length).toBeGreaterThan(3);
    }
  });

  it('jump-out entrance is preserved on repeated selection while interrupters settle back to it', () => {
    let state = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'SELECT_IDLE_ACTION',
      preference: 'noodle-master',
      focusRunning: false,
    });

    // Re-selecting same action bumps idleActionToken so entrance hop replays
    const reselected = naiwaPetReducer(state, {
      type: 'SELECT_IDLE_ACTION',
      preference: 'noodle-master',
      focusRunning: false,
    });
    expect(reselected.idleActionToken).toBe(state.idleActionToken + 1);
    state = reselected;

    // Belly pat interrupts -> settles back to chosen idle performance
    state = naiwaPetReducer(state, { type: 'BELLY_PAT', focusRunning: false });
    expect(state.animState).toBe('jumping');
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle-performance');
    expect(state.idleActionId).toBe('noodle-master');

    // Poem & quiz feedback also return to chosen idle performance via SETTLE_ANIM
    state = sendBus(state, {
      type: 'pet:poem',
      poem: {
        id: 'p1',
        line: '学而时习之',
        title: '论语',
        author: '孔子',
        dynasty: '春秋',
        scene: 'persist',
        note: '',
      },
    });
    expect(state.animState).toBe('waving');
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle-performance');

    state = sendBus(state, { type: 'quiz:wrong' });
    expect(state.animState).toBe('failed');
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle-performance');
  });

  it('yields to focus review like native idle and returns afterwards; supports light patrol interleaving', () => {
    let state = naiwaPetReducer(createInitialNaiwaState(false, 'pomodoro-sentinel'), {
      type: 'SYNC_FOCUS',
      focusRunning: true,
    });
    expect(state.animState).toBe('review');

    state = naiwaPetReducer(state, { type: 'SYNC_FOCUS', focusRunning: false });
    expect(state.animState).toBe('idle-performance');
    expect(state.idleActionId).toBe('pomodoro-sentinel');

    // Light patrol can start from idle-performance and cleanly settle back
    state = naiwaPetReducer(state, { type: 'START_PATROL', direction: 'running-right' });
    expect(state.animState).toBe('running-right');
    expect(NAIWA_ROW_TIMINGS['running-right'].row).toBe(1);
    state = naiwaPetReducer(state, { type: 'SETTLE_ANIM', focusRunning: false });
    expect(state.animState).toBe('idle-performance');

    // Gaze tracking does NOT hijack an explicit idle performance
    const beforeLook = state;
    state = naiwaPetReducer(state, { type: 'SET_LOOK', frame: { row: 9, col: 3 } });
    expect(state).toBe(beforeLook);
  });

  it('handles default preset, random non-repeating rotation guards, and external sync/rollback', () => {
    let state = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'SELECT_IDLE_ACTION',
      preference: 'random',
      focusRunning: false,
      rng: () => 0,
    });
    expect(state.idlePreference).toBe('random');
    expect(state.idleActionId).toBe(NAIWA_IDLE_ACTION_IDS[0]);

    // Random cycle never repeats the exact same action back-to-back
    for (let k = 0; k < 25; k += 1) {
      const prevId = state.idleActionId;
      state = naiwaPetReducer(state, {
        type: 'CYCLE_RANDOM_IDLE',
        focusRunning: false,
        rng: ((seed: number) => () => seed)(k / 25 + 0.01),
      });
      expect(state.idleActionId).not.toBe(prevId);
      expect(state.animState).toBe('idle-performance');
    }

    // Random cycle is suppressed while busy (waving) or in focus
    const busy = sendBus(state, { type: 'reminder:due', message: '该打卡啦' });
    const afterBusyCycle = naiwaPetReducer(busy, { type: 'CYCLE_RANDOM_IDLE', focusRunning: false });
    expect(afterBusyCycle.idleActionToken).toBe(busy.idleActionToken);

    // External rollback changes preference without triggering entrance jump token
    const rollback = naiwaPetReducer(state, {
      type: 'SYNC_IDLE_PREF',
      preference: 'default',
      focusRunning: false,
    });
    expect(rollback.idleActionId).toBeNull();
    expect(rollback.animState).toBe('idle');
    expect(rollback.idleActionToken).toBe(state.idleActionToken);
    // Idempotent sync returns same state reference
    expect(
      naiwaPetReducer(rollback, { type: 'SYNC_IDLE_PREF', preference: 'default', focusRunning: false }),
    ).toBe(rollback);

    expect(normalizePetIdleActionPreference('not-real')).toBe('default');
    expect(normalizePetIdleActionPreference('gravity-off')).toBe('gravity-off');
    expect(getPetIdleActionPreferenceLabel('default')).toBe('经典待机');
    expect(getPetIdleActionPreferenceLabel('random')).toBe('随机轮播');
    expect(getPetIdleActionPreferenceLabel('soul-drift')).toBe('灵魂出窍');
    expect(resolveIdleHomeAnim(true, 'soul-drift')).toBe('review');
    expect(resolveIdleHomeAnim(false, 'soul-drift')).toBe('idle-performance');
  });

  it('preference picker excludes current action for every rng input in [0, 1)', () => {
    for (const id of NAIWA_IDLE_ACTION_IDS) {
      for (let i = 0; i < 20; i += 1) {
        expect(pickRandomNaiwaIdleAction(id, () => i / 20)).not.toBe(id);
      }
    }
  });
});

describe('Idle action UI — three-dot menu module, explanations & prop overlay', () => {
  it('renders 「待机动作」 as a module parallel to 「来句古诗」 and 「投喂零食」 in the popover', () => {
    const html = renderToStaticMarkup(createElement(NaiwaActionPopover, POPOVER_BASE_PROPS));
    expect(html).toContain('来句古诗');
    expect(html).toContain('投喂零食');
    expect(html).toContain('data-naiwa-action="idle-actions"');
    expect(html).toContain('待机动作');

    const poemIdx = html.indexOf('data-naiwa-action="poem"');
    const feedIdx = html.indexOf('data-naiwa-action="feed"');
    const idleIdx = html.indexOf('data-naiwa-action="idle-actions"');
    expect(poemIdx).toBeGreaterThanOrEqual(0);
    expect(feedIdx).toBeGreaterThan(poemIdx);
    expect(idleIdx).toBeGreaterThan(feedIdx);
  });

  it('expanded module lists all 5 absurd + 5 supervisor actions, presets, and full explanation labels', () => {
    const pref: MotivationPreferences = {
      ...DEFAULT_MOTIVATION_PREFERENCES,
      pet_idle_action: 'rubric-review',
    };
    const html = renderToStaticMarkup(
      createElement(NaiwaIdleActionModule, {
        preference: pref.pet_idle_action,
        activeIdleActionId: 'rubric-review',
        onSelectIdleAction: () => undefined,
        defaultExpanded: true,
      }),
    );
    expect(html).toContain('data-naiwa-idle-group="absurd"');
    expect(html).toContain('data-naiwa-idle-group="supervisor"');
    expect(html).toContain('data-naiwa-idle-preset="default"');
    expect(html).toContain('data-naiwa-idle-preset="random"');
    expect(html).toContain('经典默认');
    expect(html).toContain('随机轮播');

    for (const id of NAIWA_IDLE_ACTION_IDS) {
      const occurrences = html.split(`data-naiwa-idle-action="${id}"`).length - 1;
      expect(occurrences).toBe(1);
      expect(html).toContain(`data-naiwa-idle-info="${id}"`);
    }
    expect(html).toContain('触发方式：');
    expect(html).toContain('表现效果：');
    expect(html).toContain('为何属于待机：');
    expect(html).toContain('督学机制：');

    // Current selected action detail renders red-pen grading rationale
    expect(html).toContain('data-naiwa-idle-detail="rubric-review"');
    expect(html).toContain('按交付物验收');
  });

  it('passes prefs.pet_idle_action cleanly and renders all 10 prop overlays with side mirroring', () => {
    const html = renderToStaticMarkup(
      createElement(NaiwaActionPopover, {
        ...POPOVER_BASE_PROPS,
        prefs: { ...DEFAULT_MOTIVATION_PREFERENCES, pet_idle_action: 'thunder-belly-laugh' },
        activeIdleActionId: 'thunder-belly-laugh',
      }),
    );
    expect(html).toContain('雷霆肚笑'); // summary label on collapsed module header

    for (const id of NAIWA_IDLE_ACTION_IDS as readonly NaiwaIdleActionId[]) {
      const fxHtml = renderToStaticMarkup(
        createElement(NaiwaIdleActionOverlay, { actionId: id, alignRight: true }),
      );
      expect(fxHtml).toContain(`data-naiwa-idle-fx="${id}"`);
      expect(fxHtml).toContain('data-diorama="warm-frosted-v2"');
      expect(fxHtml).toContain('ds-naiwa-idle-fx-stage');
      expect(fxHtml).toContain('data-align="right"');
      expect(fxHtml).toContain('--naiwa-fx-cycle:');
      expect(fxHtml).toContain('aria-hidden="true"');
      // Every single one of the 10 actions renders a layered SVG with multi-stop gradient shading
      expect(fxHtml, `action ${id} must render upgraded SVG miniature`).toContain('<svg');
      expect(
        fxHtml.includes('<linearGradient') || fxHtml.includes('<radialGradient'),
        `action ${id} must use multi-stop gradient shading`,
      ).toBe(true);
    }

    // Overlay scales proportionally with --naiwa-scale & adapts cleanly across Light / Sepia / Dark
    expect(tokensCssSrc).toContain('transform: scale(var(--naiwa-scale, 1));');
    expect(tokensCssSrc).toContain('[data-theme="sepia"] .ds-naiwa-idle-fx');
    expect(tokensCssSrc).toContain('[data-theme="dark"] .ds-naiwa-idle-fx');
    expect(tokensCssSrc).toContain('@keyframes ds-fx-scan-sweep-left');
    expect(tokensCssSrc).toContain('@keyframes ds-fx-pointer-point-left');
  });

  it('ensures silky loop boundary continuity (t=cycleMs-16ms approaches t=0 smoothly with zero snap)', () => {
    for (const spec of NAIWA_IDLE_ACTIONS) {
      const start = resolveNaiwaIdlePlayback(spec.id, NAIWA_IDLE_ENTRANCE_MS);
      const justBeforeWrap = resolveNaiwaIdlePlayback(
        spec.id,
        NAIWA_IDLE_ENTRANCE_MS + spec.cycleMs - 16,
      );
      expect(Math.abs(justBeforeWrap.pose.offsetX - start.pose.offsetX)).toBeLessThan(1.5);
      expect(Math.abs(justBeforeWrap.pose.offsetY - start.pose.offsetY)).toBeLessThan(1.5);
      expect(Math.abs(justBeforeWrap.pose.rotateDeg - start.pose.rotateDeg)).toBeLessThan(2.0);
      expect(Math.abs(justBeforeWrap.pose.scaleX - start.pose.scaleX)).toBeLessThan(0.03);
      expect(Math.abs(justBeforeWrap.pose.scaleY - start.pose.scaleY)).toBeLessThan(0.03);
    }
  });

  it('P1-01: random picker invokes rng, reaches all 10 actions deterministically, excludes consecutive repeats & handles non-finite samples', () => {
    // Direct reachability across all 10 slots when excludeId is null
    const pickedAll = new Set<NaiwaIdleActionId>();
    let rngCalls = 0;
    for (let i = 0; i < NAIWA_IDLE_ACTION_IDS.length; i += 1) {
      const sample = (i + 0.5) / NAIWA_IDLE_ACTION_IDS.length;
      const chosen = pickRandomNaiwaIdleAction(null, () => {
        rngCalls += 1;
        return sample;
      });
      pickedAll.add(chosen);
    }
    expect(rngCalls).toBe(10);
    expect(pickedAll.size).toBe(10);
    expect([...pickedAll].sort()).toEqual([...NAIWA_IDLE_ACTION_IDS].sort());

    // Reachability through 60 reducer CYCLE_RANDOM_IDLE cycles using a deterministic LCG RNG
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    let state = naiwaPetReducer(createInitialNaiwaState(false), {
      type: 'SELECT_IDLE_ACTION',
      preference: 'random',
      focusRunning: false,
      rng: nextRand,
    });
    const seenInReducer = new Set<NaiwaIdleActionId>();
    if (state.idleActionId) seenInReducer.add(state.idleActionId);
    for (let step = 0; step < 60; step += 1) {
      const prev = state.idleActionId;
      state = naiwaPetReducer(state, {
        type: 'CYCLE_RANDOM_IDLE',
        focusRunning: false,
        rng: nextRand,
      });
      expect(state.idleActionId).not.toBeNull();
      expect(state.idleActionId).not.toBe(prev);
      if (state.idleActionId) seenInReducer.add(state.idleActionId);
    }
    expect(seenInReducer.size).toBe(10);

    // Non-finite RNG values safely clamp to index 0 without throwing or returning undefined
    expect(pickRandomNaiwaIdleAction(null, () => Number.NaN)).toBe(NAIWA_IDLE_ACTION_IDS[0]);
    expect(pickRandomNaiwaIdleAction(null, () => Number.POSITIVE_INFINITY)).toBe(
      NAIWA_IDLE_ACTION_IDS[0],
    );
    expect(pickRandomNaiwaIdleAction('melt-puddle', () => Number.NEGATIVE_INFINITY)).toBe(
      NAIWA_IDLE_ACTION_IDS[1],
    );
  });

  it('P2-07: prefixes every SVG gradient ID and matching url(#...) reference per component instance with zero collisions', () => {
    expect(sanitizeSvgInstanceId(':r1a:')).toBe('r1a');
    expect(sanitizeSvgInstanceId('::')).toBe('inst');

    for (const id of NAIWA_IDLE_ACTION_IDS) {
      const dualHtml = renderToStaticMarkup(
        createElement(
          'div',
          null,
          createElement(NaiwaIdleActionOverlay, { actionId: id, alignRight: true }),
          createElement(NaiwaIdleActionOverlay, { actionId: id, alignRight: false }),
        ),
      );
      const declaredIds = [...dualHtml.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
      const referencedIds = [...dualHtml.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]);

      expect(declaredIds.length, `action ${id} should declare SVG IDs across 2 instances`).toBeGreaterThanOrEqual(2);
      expect(new Set(declaredIds).size, `action ${id} has colliding SVG IDs across 2 instances`).toBe(
        declaredIds.length,
      );
      for (const decl of declaredIds) {
        expect(decl).toMatch(/^[a-zA-Z0-9_-]+$/);
      }
      const declaredSet = new Set(declaredIds);
      for (const ref of referencedIds) {
        expect(declaredSet.has(ref), `action ${id} has unresolved url(#${ref})`).toBe(true);
      }
    }
  });

  it('P2-06: synchronizes overlay CSS delay prop (0ms on persisted mount, 620ms on fresh entrance)', () => {
    const persistedHtml = renderToStaticMarkup(
      createElement(NaiwaIdleActionOverlay, {
        actionId: 'melt-puddle',
        alignRight: true,
        delayMs: 0,
      }),
    );
    expect(persistedHtml).toContain('data-fx-delay-ms="0"');
    expect(persistedHtml).toContain('--naiwa-fx-delay:0ms');
    expect(persistedHtml).toContain('--naiwa-prop-delay:0ms');

    const entranceHtml = renderToStaticMarkup(
      createElement(NaiwaIdleActionOverlay, {
        actionId: 'melt-puddle',
        alignRight: true,
      }),
    );
    expect(entranceHtml).toContain(`data-fx-delay-ms="${NAIWA_IDLE_ENTRANCE_MS}"`);
    expect(entranceHtml).toContain(`--naiwa-fx-delay:${NAIWA_IDLE_ENTRANCE_MS}ms`);
  });

  it('P2-08: maintains continuous pose across anticipation -> flight -> landing -> loop boundaries (including patrol-inspect offsetX)', () => {
    for (const spec of NAIWA_IDLE_ACTIONS) {
      const boundaries = [95, 495, NAIWA_IDLE_ENTRANCE_MS];
      for (const boundary of boundaries) {
        const before = resolveNaiwaIdlePlayback(spec.id, boundary - 0.1, { entranceHeightPx: 40 });
        const at = resolveNaiwaIdlePlayback(spec.id, boundary, { entranceHeightPx: 40 });
        expect(
          Math.abs(before.pose.offsetX - at.pose.offsetX),
          `${spec.id} offsetX discontinuity at ${boundary}ms`,
        ).toBeLessThan(0.5);
        expect(
          Math.abs(before.pose.offsetY - at.pose.offsetY),
          `${spec.id} offsetY discontinuity at ${boundary}ms`,
        ).toBeLessThan(0.5);
        expect(
          Math.abs(before.pose.rotateDeg - at.pose.rotateDeg),
          `${spec.id} rotateDeg discontinuity at ${boundary}ms`,
        ).toBeLessThan(1.0);
        expect(
          Math.abs(before.pose.scaleX - at.pose.scaleX),
          `${spec.id} scaleX discontinuity at ${boundary}ms`,
        ).toBeLessThan(0.01);
        expect(
          Math.abs(before.pose.scaleY - at.pose.scaleY),
          `${spec.id} scaleY discontinuity at ${boundary}ms`,
        ).toBeLessThan(0.01);
      }
    }

    // Specifically verify patrol-inspect leaps smoothly from offsetX=0 to offsetX=26 before loop begins
    const patrolStart = resolveNaiwaIdlePlayback('patrol-inspect', 0);
    const patrolMidFlight = resolveNaiwaIdlePlayback('patrol-inspect', 295);
    const patrolLand = resolveNaiwaIdlePlayback('patrol-inspect', 495);
    const patrolLoop0 = resolveNaiwaIdlePlayback('patrol-inspect', NAIWA_IDLE_ENTRANCE_MS);
    expect(patrolStart.pose.offsetX).toBe(0);
    expect(patrolMidFlight.pose.offsetX).toBeGreaterThan(10);
    expect(patrolMidFlight.pose.offsetX).toBeLessThan(16);
    expect(patrolLand.pose.offsetX).toBeCloseTo(26, 4);
    expect(patrolLoop0.pose.offsetX).toBeCloseTo(26, 4);
  });

  it('P2-10: SELECT_IDLE_ACTION never overrides an active focus session (stays in review and resumes performance after focus ends)', () => {
    let state = createInitialNaiwaState(true);
    expect(state.animState).toBe('review');

    state = naiwaPetReducer(state, {
      type: 'SELECT_IDLE_ACTION',
      preference: 'gravity-off',
      focusRunning: true,
    });
    expect(state.animState).toBe('review');
    expect(state.idlePreference).toBe('gravity-off');
    expect(state.idleActionId).toBe('gravity-off');

    state = naiwaPetReducer(state, {
      type: 'SELECT_IDLE_ACTION',
      preference: 'random',
      focusRunning: true,
      rng: () => 0.5,
    });
    expect(state.animState).toBe('review');
    expect(state.idlePreference).toBe('random');
    expect(state.idleActionId).not.toBeNull();

    // Ending focus resumes the chosen idle performance automatically
    const afterFocus = naiwaPetReducer(state, { type: 'SYNC_FOCUS', focusRunning: false });
    expect(afterFocus.animState).toBe('idle-performance');
    expect(afterFocus.idleActionId).toBe(state.idleActionId);
  });
});
