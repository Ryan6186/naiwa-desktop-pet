import {
  Bell,
  BookOpen,
  Clock,
  Cookie,
  Eye,
  EyeOff,
  Moon,
  MoreHorizontal,
  Settings2,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import {
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react';
import { notifyGlassToast } from '../components/SonnerGlassToaster';
import { getDesktopBridge, isElectronDesktop } from '../lib/desktopBridge';
import { playQuietCraftFeedback } from '../lib/studyCraft';
import { newUuid7 } from '../lib/uuid';
import { loadCachedMotivationPrefs, motivationApi, saveCachedMotivationPrefs } from './api';
import { NaiwaIdleActionModule } from './NaiwaIdleActionModule';
import { NaiwaIdleActionOverlay } from './NaiwaIdleActionOverlay';
import { NaiwaSizeControlModule } from './NaiwaSizeControlModule';
import { playNaiwaThunderLaugh, stopNaiwaThunderLaugh } from './naiwaAudio';
import {
  NAIWA_IDLE_ENTRANCE_MS,
  getNaiwaIdleActionSpec,
  normalizePetIdleActionPreference,
  pickRandomNaiwaIdleAction,
  resolveIdleActionIdForPreference,
  resolveIdleHomeAnim,
  resolveNaiwaIdlePlayback,
} from './naiwaIdleActions';
import {
  emitMotivationDashboardChanged,
  emitMotivationPrefsChanged,
  emitPetEvent,
  subscribePetEvent,
} from './petBus';
import {
  NAIWA_DEFAULT_PET_SCALE,
  normalizePetScale,
  type MotivationDashboardResponse,
  type MotivationEventResponse,
  type MotivationPoem,
  type MotivationPreferences,
  type NaiwaAnimState,
  type NaiwaDesktopPetProps,
  type NaiwaIdleActionId,
  type PetIdleActionPreference,
  type PetStyleMode,
  type StudyPetEvent,
} from './types';

export const NAIWA_SPRITE_URL = '/assets/pet/naifrog-sheet.webp';
export const NAIWA_SPRITE_COLS = 8;
export const NAIWA_SPRITE_ROWS = 11;
export const NAIWA_CELL_W = 144;
export const NAIWA_CELL_H = 156;
export const NAIWA_DISPLAY_W = 92;
export const NAIWA_DISPLAY_H = 100;
export const NAIWA_EDGE_RUBBER_BAND_MAX_PX = 10;

const MOBILE_BREAKPOINT_PX = 640;
const DRAG_THRESHOLD_PX = 6;
const DRAG_TRACK_TAU_SEC = 0.016;
const DRAG_MAX_RENDERED_VX = 1200;
const SCALE_PERSIST_DEBOUNCE_MS = 220;
const LOOK_DEADZONE_PX = 42;
const LOOK_MAX_RANGE_PX = 560;
const LOOK_SETTLE_MS = 2200;
const LOOK_SMOOTH_TAU_SEC = 0.09;
const LOOK_HYSTERESIS_DEG = 3;
const TYPING_THROTTLE_MS = 3000;
const PAT_API_DEBOUNCE_MS = 4000;
const CROSSFADE_DURATION_MS = 85;
const SPRING_STIFFNESS = 300;
const SPRING_DAMPING = 26;
const SPRING_MASS = 1;
const MAX_PHYSICS_DT_SEC = 0.032;
const BREATH_PERIOD_SEC = 2.8;
const PATROL_GAIT_CYCLE_PX = 66;

export interface NaiwaRowTimingSpec {
  row: number;
  frameDurations: readonly number[];
  staticFrameCol: number;
}

/**
 * Exact `crafter-station/petdex` v2 row/frame timing table calibrated to
 * `timerring/codex-pet-naiwa` 11-row × 8-col RGBA spritesheet (`1152×1716`, `144×156` cell).
 */
export const NAIWA_ROW_TIMINGS: Record<
  Exclude<NaiwaAnimState, 'look' | 'idle-performance'>,
  NaiwaRowTimingSpec
> = {
  idle: {
    row: 0,
    frameDurations: [280, 110, 110, 140, 140, 320],
    staticFrameCol: 0,
  },
  'running-right': {
    row: 1,
    frameDurations: [120, 120, 120, 120, 120, 120, 120, 220],
    staticFrameCol: 0,
  },
  'running-left': {
    row: 2,
    frameDurations: [120, 120, 120, 120, 120, 120, 120, 220],
    staticFrameCol: 0,
  },
  waving: {
    row: 3,
    frameDurations: [140, 140, 140, 280],
    staticFrameCol: 1,
  },
  jumping: {
    row: 4,
    frameDurations: [140, 140, 140, 140, 280],
    staticFrameCol: 2,
  },
  failed: {
    row: 5,
    frameDurations: [140, 140, 140, 140, 140, 140, 140, 240],
    staticFrameCol: 4,
  },
  waiting: {
    row: 6,
    frameDurations: [150, 150, 150, 150, 150, 260],
    staticFrameCol: 1,
  },
  running: {
    row: 7,
    frameDurations: [120, 120, 120, 120, 120, 220],
    staticFrameCol: 1,
  },
  review: {
    row: 8,
    frameDurations: [150, 150, 150, 150, 150, 280],
    staticFrameCol: 1,
  },
};

const BELLY_PAT_QUOTES: readonly string[] = [
  '哈哈好痒！学完这一小节就起身放松 3 分钟吧～',
  '嘿嘿被拍到肚皮啦～先推进眼前一小步，别焦虑！',
  '肚皮充能成功！今天记下的知识点都会稳稳在线。',
  '哈哈！慢慢来比较快，节奏稳住就是最强状态～',
  '哈哈哈哈！累了就抬头远眺 20 秒，护眼也很重要！',
  '被摸肚子啦！要不要来个 5 分钟无痛微专注？',
];

const QUIZ_CELEBRATE_QUOTES: readonly string[] = [
  '漂亮！这题稳稳拿下！',
  '思路太清晰啦，奶娃给你捧腹鼓掌！',
  '又攻克一道，手感正热！',
];

const FALLBACK_POEMS: readonly MotivationPoem[] = [
  {
    id: 'local-1',
    line: '不积跬步，无以至千里。',
    title: '劝学',
    author: '荀子',
    dynasty: '战国',
    scene: 'persist',
    note: '每天推进一小步，期末复盘就能看见跃迁。',
  },
  {
    id: 'local-2',
    line: '问渠那得清如许？为有源头活水来。',
    title: '观书有感',
    author: '朱熹',
    dynasty: '宋',
    scene: 'calm',
    note: '保持好奇与输入，思路自然清澈流动。',
  },
  {
    id: 'local-3',
    line: '千磨万击还坚劲，任尔东西南北风。',
    title: '竹石',
    author: '郑燮',
    dynasty: '清',
    scene: 'resilience',
    note: '错题不是挫败，而是稳固根基的磨刀石。',
  },
];

/**
 * Pure 360° 16-angle compass mapper for Rows 9 & 10 of `naifrog-sheet.webp`.
 * Row 9 cols 0..7 span North (0°) clockwise to SSE (157.5°);
 * Row 10 cols 0..7 span South (180°) clockwise to NNW (337.5°).
 */
export function computeLookDirectionFrame(dx: number, dy: number): { row: 9 | 10; col: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
    return { row: 9, col: 0 };
  }
  const rad = Math.atan2(dy, dx);
  const degFromNorth = (((rad * 180) / Math.PI) + 90 + 360) % 360;
  const sector = Math.round(degFromNorth / 22.5) % 16;
  const row: 9 | 10 = sector < 8 ? 9 : 10;
  const col = sector % 8;
  return { row, col };
}

/** Shortest-angle exponential smoothing (`tau = 0.09s` default) for silky gaze tracking. */
export function smoothShortestAngle(
  currentRad: number,
  targetRad: number,
  dtSec: number,
  tauSec = LOOK_SMOOTH_TAU_SEC,
): number {
  if (!Number.isFinite(currentRad) || !Number.isFinite(targetRad)) return 0;
  const safeDt = Math.max(0, Math.min(MAX_PHYSICS_DT_SEC, dtSec));
  const safeTau = Math.max(0.001, tauSec);
  const alpha = 1 - Math.exp(-safeDt / safeTau);
  const delta = Math.atan2(
    Math.sin(targetRad - currentRad),
    Math.cos(targetRad - currentRad),
  );
  return currentRad + delta * alpha;
}

/**
 * Maps a continuous angle (`atan2(dy, dx)`) to one of 16 compass sectors with
 * symmetric `hysteresisDeg` (`3°` default) boundary margin to prevent sector flicker.
 */
export function computeHysteresisLookFrame(
  angleRad: number,
  prevSector: number | null,
  hysteresisDeg = LOOK_HYSTERESIS_DEG,
): { row: 9 | 10; col: number; sector: number } {
  if (!Number.isFinite(angleRad)) {
    return { row: 9, col: 0, sector: 0 };
  }
  const degFromNorth = (((angleRad * 180) / Math.PI) + 90 + 360) % 360;
  let sector = Math.round(degFromNorth / 22.5) % 16;

  if (prevSector !== null && prevSector >= 0 && prevSector < 16 && sector !== prevSector) {
    const prevCenter = prevSector * 22.5;
    let diff = Math.abs(degFromNorth - prevCenter);
    if (diff > 180) diff = 360 - diff;
    if (diff <= 11.25 + hysteresisDeg) {
      sector = prevSector;
    }
  }

  const row: 9 | 10 = sector < 8 ? 9 : 10;
  const col = sector % 8;
  return { row, col, sector };
}

/** Bounded semi-implicit Euler spring step (mass=1, stiffness=300, damping=26, dt<=0.032s). */
export function stepSpringAxis(
  value: number,
  velocity: number,
  target: number,
  dtSec: number,
  stiffness = SPRING_STIFFNESS,
  damping = SPRING_DAMPING,
  mass = SPRING_MASS,
): { value: number; velocity: number } {
  const safeDt = Math.max(0, Math.min(MAX_PHYSICS_DT_SEC, dtSec));
  if (safeDt === 0) return { value, velocity };
  const force = -stiffness * (value - target) - damping * velocity;
  const acc = force / Math.max(0.01, mass);
  const nextVel = velocity + acc * safeDt;
  const nextVal = value + nextVel * safeDt;
  if (Math.abs(nextVal - target) < 0.0005 && Math.abs(nextVel) < 0.0005) {
    return { value: target, velocity: 0 };
  }
  return { value: nextVal, velocity: nextVel };
}

/** Velocity-derived inertial drag tilt: `clamp(-0.012 * vx, -8°, 8°)`. */
export function computeDragTiltDeg(vxPxPerSec: number): number {
  if (!Number.isFinite(vxPxPerSec) || vxPxPerSec === 0) return 0;
  return Math.max(-8, Math.min(8, -0.012 * vxPxPerSec));
}

/** Resolve crisp integer sprite stage dimensions for any persisted `pet_scale` (`0.65..1.65`). */
export function getScaledNaiwaDimensions(petScale = NAIWA_DEFAULT_PET_SCALE): {
  scale: number;
  width: number;
  height: number;
} {
  const scale = normalizePetScale(petScale);
  return {
    scale,
    width: Math.round(NAIWA_DISPLAY_W * scale),
    height: Math.round(NAIWA_DISPLAY_H * scale),
  };
}

/** Resolve safe desktop dock bounds with compact fallback on undersized desktop viewports. */
export function resolvePetDockBounds(
  vw: number,
  vh: number,
  petScale = NAIWA_DEFAULT_PET_SCALE,
): {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  height: number;
} {
  const safeVw = Number.isFinite(vw) && vw > 0 ? vw : 1280;
  const safeVh = Number.isFinite(vh) && vh > 0 ? vh : 800;
  const { width, height } = getScaledNaiwaDimensions(petScale);

  const compactX = safeVw < width + 32;
  const minX = compactX ? Math.max(0, Math.floor((safeVw - width) / 2)) : 16;
  const maxX = compactX
    ? Math.max(minX, safeVw - width - minX)
    : Math.max(minX, safeVw - (width + 16));

  const compactY = safeVh < height + 76 + 18;
  const minY = compactY
    ? Math.max(0, Math.min(8, Math.floor(Math.max(0, safeVh - height) / 2)))
    : 76;
  const bottomPad = compactY ? minY : 18;
  const maxY = Math.max(minY, safeVh - (height + bottomPad));

  return { minX, maxX, minY, maxY, width, height };
}

/** Clamp Naiwa's fractional viewport coordinates cleanly inside safe desktop bounds (no rounding). */
export function clampPetDockPositionFloat(
  x: number,
  y: number,
  vw: number,
  vh: number,
  petScale = NAIWA_DEFAULT_PET_SCALE,
): { x: number; y: number } {
  const { minX, maxX, minY, maxY } = resolvePetDockBounds(vw, vh, petScale);
  const safeX = Number.isFinite(x) ? x : maxX;
  const safeY = Number.isFinite(y) ? y : maxY;
  return {
    x: Math.min(maxX, Math.max(minX, safeX)),
    y: Math.min(maxY, Math.max(minY, safeY)),
  };
}

/** Clamp Naiwa's top-left viewport coordinates cleanly inside safe desktop bounds (integer dock save). */
export function clampPetDockPosition(
  x: number,
  y: number,
  vw: number,
  vh: number,
  petScale = NAIWA_DEFAULT_PET_SCALE,
): { x: number; y: number } {
  const clamped = clampPetDockPositionFloat(x, y, vw, vh, petScale);
  return {
    x: Math.round(clamped.x),
    y: Math.round(clamped.y),
  };
}

export interface SoftCornerDragResult {
  x: number;
  y: number;
  clampedX: number;
  clampedY: number;
  overshootX: number;
  overshootY: number;
}

/**
 * Pure Apple-style asymptotic rubber-band cushion (`<= 10px`) across all 4 viewport edges & corners.
 * Passes interior coordinates through 1:1 and smoothly saturates past viewport walls without hard clipping.
 */
export function computeSoftCornerDragPosition(
  rawX: number,
  rawY: number,
  vw: number,
  vh: number,
  petScale = NAIWA_DEFAULT_PET_SCALE,
  maxOvershootPx = NAIWA_EDGE_RUBBER_BAND_MAX_PX,
): SoftCornerDragResult {
  const { minX, maxX, minY, maxY } = resolvePetDockBounds(vw, vh, petScale);
  const safeX = Number.isFinite(rawX) ? rawX : maxX;
  const safeY = Number.isFinite(rawY) ? rawY : maxY;
  const cap = Number.isFinite(maxOvershootPx)
    ? Math.max(0, Math.min(NAIWA_EDGE_RUBBER_BAND_MAX_PX, maxOvershootPx))
    : NAIWA_EDGE_RUBBER_BAND_MAX_PX;

  const rubberAxis = (val: number, min: number, max: number) => {
    if (val < min) {
      const over = min - val;
      const damp = cap > 0 ? (cap * over) / (over + cap * 3.5) : 0;
      return { pos: min - damp, clamped: min, overshoot: -damp };
    }
    if (val > max) {
      const over = val - max;
      const damp = cap > 0 ? (cap * over) / (over + cap * 3.5) : 0;
      return { pos: max + damp, clamped: max, overshoot: damp };
    }
    return { pos: val, clamped: val, overshoot: 0 };
  };

  const rx = rubberAxis(safeX, minX, maxX);
  const ry = rubberAxis(safeY, minY, maxY);
  return {
    x: rx.pos,
    y: ry.pos,
    clampedX: rx.clamped,
    clampedY: ry.clamped,
    overshootX: rx.overshoot,
    overshootY: ry.overshoot,
  };
}

/** Resolve final clamped dock position from the pointerup release event + original pointer offset. */
export function resolveDragReleasePosition(params: {
  originX: number;
  originY: number;
  startClientX: number;
  startClientY: number;
  releaseClientX?: number;
  releaseClientY?: number;
  fallbackTargetX: number;
  fallbackTargetY: number;
  vw: number;
  vh: number;
  petScale?: number;
}): { x: number; y: number; rawX: number; rawY: number } {
  const rawX =
    typeof params.releaseClientX === 'number' && Number.isFinite(params.releaseClientX)
      ? params.originX + (params.releaseClientX - params.startClientX)
      : params.fallbackTargetX;
  const rawY =
    typeof params.releaseClientY === 'number' && Number.isFinite(params.releaseClientY)
      ? params.originY + (params.releaseClientY - params.startClientY)
      : params.fallbackTargetY;
  const clamped = clampPetDockPosition(
    rawX,
    rawY,
    params.vw,
    params.vh,
    params.petScale ?? NAIWA_DEFAULT_PET_SCALE,
  );
  return { ...clamped, rawX, rawY };
}

export interface ReconcileViewportMotionInput {
  posX: number;
  posY: number;
  dragSettleActive: boolean;
  dragSettleTargetX: number;
  dragSettleTargetY: number;
  dragSettleVx: number;
  dragSettleVy: number;
  hasActivePatrol: boolean;
  vw: number;
  vh: number;
  petScale: number;
}

export interface ReconcileViewportMotionResult {
  posX: number;
  posY: number;
  clampedXAxis: boolean;
  clampedYAxis: boolean;
  dragSettleActive: boolean;
  dragSettleTargetX: number;
  dragSettleTargetY: number;
  dragSettleVx: number;
  dragSettleVy: number;
  cancelPatrol: boolean;
}

/**
 * Reconcile current position, active spring settlement destination & velocities, and patrol
 * against updated viewport dimensions or pet scale so Naiwa can NEVER drift off-screen.
 */
export function reconcileMotionForViewportBounds(
  input: ReconcileViewportMotionInput,
): ReconcileViewportMotionResult {
  const clampedPos = clampPetDockPositionFloat(
    input.posX,
    input.posY,
    input.vw,
    input.vh,
    input.petScale,
  );
  const clampedXAxis = Math.abs(clampedPos.x - input.posX) > 0.01;
  const clampedYAxis = Math.abs(clampedPos.y - input.posY) > 0.01;

  let dragSettleActive = input.dragSettleActive;
  let dragSettleTargetX = input.dragSettleTargetX;
  let dragSettleTargetY = input.dragSettleTargetY;
  let dragSettleVx = input.dragSettleVx;
  let dragSettleVy = input.dragSettleVy;
  let posX = clampedPos.x;
  let posY = clampedPos.y;

  if (dragSettleActive) {
    const clampedTarget = clampPetDockPosition(
      input.dragSettleTargetX,
      input.dragSettleTargetY,
      input.vw,
      input.vh,
      input.petScale,
    );
    const targetClampedX = Math.abs(clampedTarget.x - input.dragSettleTargetX) > 0.01;
    const targetClampedY = Math.abs(clampedTarget.y - input.dragSettleTargetY) > 0.01;
    dragSettleTargetX = clampedTarget.x;
    dragSettleTargetY = clampedTarget.y;

    if (clampedXAxis || targetClampedX) {
      dragSettleVx = 0;
    }
    if (clampedYAxis || targetClampedY) {
      dragSettleVy = 0;
    }

    const settledX = Math.abs(posX - dragSettleTargetX) < 0.25 && Math.abs(dragSettleVx) < 1;
    const settledY = Math.abs(posY - dragSettleTargetY) < 0.25 && Math.abs(dragSettleVy) < 1;
    if (settledX && settledY) {
      dragSettleActive = false;
      dragSettleVx = 0;
      dragSettleVy = 0;
      posX = dragSettleTargetX;
      posY = dragSettleTargetY;
    }
  } else {
    dragSettleTargetX = Math.round(posX);
    dragSettleTargetY = Math.round(posY);
    dragSettleVx = 0;
    dragSettleVy = 0;
  }

  return {
    posX,
    posY,
    clampedXAxis,
    clampedYAxis,
    dragSettleActive,
    dragSettleTargetX,
    dragSettleTargetY,
    dragSettleVx,
    dragSettleVy,
    cancelPatrol: input.hasActivePatrol,
  };
}

/** Clamp action-specific idle body excursions gently near viewport walls without distorting interior playback. */
export function clampIdleBodyExcursion(params: {
  scaledOffsetX: number;
  scaledOffsetY: number;
  rotateDeg: number;
  posX: number;
  posY: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}): { offsetX: number; offsetY: number } {
  const edgePad = 4;
  const minX = Math.min(0, -(params.posX - edgePad));
  const maxX = Math.max(0, params.vw - (params.posX + params.width) - edgePad);
  const offsetX = Math.max(minX, Math.min(maxX, params.scaledOffsetX));

  // Smooth continuous projection around the 94% foot anchor (0° -> 0, 90° -> 0.44h, 180° -> 0.88h)
  // so crossing ±90° during gravity-off never creates a discontinuous vertical jump.
  const rad = (params.rotateDeg * Math.PI) / 180;
  const invertedShiftY = 0.44 * (1 - Math.cos(rad)) * params.height;
  const minY = Math.min(0, -(params.posY + invertedShiftY - edgePad));
  const maxY = Math.max(0, params.vh - (params.posY + params.height) - edgePad);
  const offsetY = Math.max(minY, Math.min(maxY, params.scaledOffsetY));

  return { offsetX, offsetY };
}

export interface DesktopPopoverLayout {
  mode: 'anchored' | 'viewport-clamped';
  openAbove: boolean;
  alignRight: boolean;
  spaceAbove: number;
  spaceBelow: number;
  maxHeightPx: number;
  /** Viewport-relative top coordinate of the popover box (for bounds verification). */
  topInViewport: number;
  /** Offset relative to desktop `.ds-naiwa-stage` top-left (used in viewport-clamped fallback). */
  offsetLeftPx: number;
  offsetTopPx: number;
}

const POPOVER_VIEWPORT_PAD_PX = 12;
const POPOVER_ANCHOR_GAP_PX = 12;
const POPOVER_MIN_USABLE_HEIGHT_PX = 220;
const POPOVER_MAX_HEIGHT_PX = 680;
const POPOVER_DEFAULT_WIDTH_PX = 292;

/**
 * Pure desktop popover & bubble placement solver:
 * - Compares actual usable space above & below the scaled pet and picks the larger side.
 * - Caps `maxHeightPx` strictly to actual available space (NEVER forcing 220px past viewport bounds).
 * - Switches to a viewport-clamped fallback beside the pet when neither side fits >= 220px.
 */
export function computeDesktopPopoverLayout(params: {
  petX: number;
  petY: number;
  petWidth: number;
  petHeight: number;
  viewportW: number;
  viewportH: number;
}): DesktopPopoverLayout {
  const safeVw = Number.isFinite(params.viewportW) && params.viewportW > 0 ? params.viewportW : 1280;
  const safeVh = Number.isFinite(params.viewportH) && params.viewportH > 0 ? params.viewportH : 800;
  const safeX = Number.isFinite(params.petX) ? params.petX : safeVw - params.petWidth - 16;
  const safeY = Number.isFinite(params.petY) ? params.petY : safeVh - params.petHeight - 18;

  const pad = Math.min(POPOVER_VIEWPORT_PAD_PX, Math.max(0, Math.floor(safeVh / 6)));
  const gap = POPOVER_ANCHOR_GAP_PX;
  const spaceAbove = Math.max(0, Math.floor(safeY - gap - pad));
  const spaceBelow = Math.max(0, Math.floor(safeVh - (safeY + params.petHeight) - gap - pad));
  const openAbove = spaceAbove >= spaceBelow;
  const alignRight = safeX + params.petWidth / 2 > safeVw * 0.5;
  const bestAnchoredSpace = openAbove ? spaceAbove : spaceBelow;

  if (bestAnchoredSpace >= POPOVER_MIN_USABLE_HEIGHT_PX) {
    const maxHeightPx = Math.min(POPOVER_MAX_HEIGHT_PX, bestAnchoredSpace);
    const topInViewport = openAbove
      ? Math.max(pad, safeY - gap - maxHeightPx)
      : safeY + params.petHeight + gap;
    return {
      mode: 'anchored',
      openAbove,
      alignRight,
      spaceAbove,
      spaceBelow,
      maxHeightPx,
      topInViewport,
      offsetLeftPx: 0,
      offsetTopPx: 0,
    };
  }

  // Neither side accommodates >= 220px -> clamp strictly inside the viewport height & place beside pet
  const maxHeightPx = Math.max(0, Math.min(POPOVER_MAX_HEIGHT_PX, Math.floor(safeVh - pad * 2)));
  const topInViewport = pad;
  const popoverWidth = Math.min(
    POPOVER_DEFAULT_WIDTH_PX,
    Math.max(180, safeVw - POPOVER_VIEWPORT_PAD_PX * 2),
  );
  const spaceLeft = safeX - gap - POPOVER_VIEWPORT_PAD_PX;
  const spaceRight = safeVw - (safeX + params.petWidth) - gap - POPOVER_VIEWPORT_PAD_PX;

  let leftInViewport: number;
  if (alignRight && spaceLeft >= popoverWidth) {
    leftInViewport = safeX - gap - popoverWidth;
  } else if (!alignRight && spaceRight >= popoverWidth) {
    leftInViewport = safeX + params.petWidth + gap;
  } else if (spaceLeft >= spaceRight) {
    leftInViewport = safeX - gap - popoverWidth;
  } else {
    leftInViewport = safeX + params.petWidth + gap;
  }
  const maxLeft = Math.max(
    POPOVER_VIEWPORT_PAD_PX,
    safeVw - POPOVER_VIEWPORT_PAD_PX - popoverWidth,
  );
  leftInViewport = Math.min(maxLeft, Math.max(POPOVER_VIEWPORT_PAD_PX, leftInViewport));

  return {
    mode: 'viewport-clamped',
    openAbove,
    alignRight,
    spaceAbove,
    spaceBelow,
    maxHeightPx,
    topInViewport,
    offsetLeftPx: Math.round(leftInViewport - safeX),
    offsetTopPx: Math.round(topInViewport - safeY),
  };
}

/** Resolve exact spritesheet frame for SSR, initial paint, and prefers-reduced-motion static poses. */
export function resolveNaiwaStaticFrame(
  animState: NaiwaAnimState,
  idleActionId: NaiwaIdleActionId | null,
  lookFrame: { row: 9 | 10; col: number },
  reducedMotion: boolean,
  fallbackCol = 0,
): { row: number; col: number } {
  if (animState === 'look') {
    return reducedMotion ? { row: 0, col: 0 } : { row: lookFrame.row, col: lookFrame.col };
  }
  if (animState === 'idle-performance' && idleActionId) {
    const idleSpec = getNaiwaIdleActionSpec(idleActionId);
    return reducedMotion
      ? { row: idleSpec.staticFrame.row, col: idleSpec.staticFrame.col }
      : { row: idleSpec.frames[0].row, col: idleSpec.frames[0].col };
  }
  const spec = NAIWA_ROW_TIMINGS[animState === 'idle-performance' ? 'idle' : animState];
  return {
    row: spec.row,
    col: reducedMotion
      ? spec.staticFrameCol
      : fallbackCol % spec.frameDurations.length,
  };
}

/** Resolve synchronized CSS overlay delay: 0ms on persisted initial mount, 620ms when playing jump-out entrance. */
export function computeIdleOverlayDelayMs(isInitialPersistedMount: boolean): number {
  return isInitialPersistedMount ? 0 : NAIWA_IDLE_ENTRANCE_MS;
}

export interface FormattedFeedReaction {
  ok: boolean;
  bubbleText: string;
  badgeLabel: string | null;
  moodDelta: number;
  snacksDelta: number;
  xpDelta: number;
}

/** Authoritative feed reaction builder honoring `ok`, `mood_delta`, `snacks_delta`, and `xp_delta`. */
export function formatFeedReaction(
  resp: Pick<
    MotivationEventResponse,
    'ok' | 'mood_delta' | 'snacks_delta' | 'xp_delta' | 'message'
  >,
): FormattedFeedReaction {
  if (!resp.ok) {
    return {
      ok: false,
      bubbleText: resp.message || '零食吃光啦，完成 1 次专注或热身即可补充！',
      badgeLabel: null,
      moodDelta: 0,
      snacksDelta: 0,
      xpDelta: 0,
    };
  }
  const moodDelta = Math.max(0, Math.round(resp.mood_delta || 0));
  const xpDelta = Math.max(0, Math.round(resp.xp_delta || 0));
  const snacksDelta = Math.round(resp.snacks_delta || 0);
  const moodPhrase = moodDelta > 0 ? `心情 +${moodDelta}` : '心情已经满格啦！';
  const bubbleText = moodDelta > 0 ? `好吃！${moodPhrase}` : moodPhrase;

  let badgeLabel: string | null = null;
  if (xpDelta > 0 && moodDelta > 0) {
    badgeLabel = `+${xpDelta} XP · 心情 +${moodDelta}`;
  } else if (moodDelta > 0) {
    badgeLabel = `心情 +${moodDelta}`;
  } else if (xpDelta > 0) {
    badgeLabel = `+${xpDelta} XP`;
  }

  return {
    ok: true,
    bubbleText,
    badgeLabel,
    moodDelta,
    snacksDelta,
    xpDelta,
  };
}

export interface NaiwaBubbleState {
  id: number;
  text: string;
  subtext?: string;
  tone: 'default' | 'celebrate' | 'empathy' | 'poem' | 'reminder';
}

export interface NaiwaXpBadgeState {
  id: number;
  label: string;
}

export interface NaiwaPetState {
  animState: NaiwaAnimState;
  lookFrame: { row: 9 | 10; col: number };
  bubble: NaiwaBubbleState | null;
  xpBadge: NaiwaXpBadgeState | null;
  patCount: number;
  lastTypingAt: number;
  animHoldMs: number | null;
  animToken: number;
  bubbleHoldMs: number | null;
  seq: number;
  idlePreference: PetIdleActionPreference;
  idleActionId: NaiwaIdleActionId | null;
  idleActionToken: number;
}

export type NaiwaPetAction =
  | {
      type: 'BUS_EVENT';
      event: StudyPetEvent;
      petStyle: PetStyleMode;
      focusRunning: boolean;
      reducedMotion: boolean;
      now: number;
    }
  | { type: 'BELLY_PAT'; focusRunning: boolean; customQuote?: string }
  | { type: 'FEED_SUCCESS'; moodDelta: number; xpDelta: number; snacksDelta: number; message?: string }
  | { type: 'SET_LOOK'; frame: { row: 9 | 10; col: number } }
  | { type: 'START_PATROL'; direction: 'running-right' | 'running-left' }
  | { type: 'SETTLE_ANIM'; focusRunning: boolean }
  | { type: 'SYNC_FOCUS'; focusRunning: boolean }
  | { type: 'DISMISS_BUBBLE' }
  | { type: 'CLEAR_XP_BADGE'; id: number }
  | { type: 'SHOW_XP_BADGE'; label: string }
  | { type: 'SHOW_POEM'; poem: MotivationPoem }
  | {
      type: 'SELECT_IDLE_ACTION';
      preference: PetIdleActionPreference;
      focusRunning: boolean;
      rng?: () => number;
    }
  | {
      type: 'SYNC_IDLE_PREF';
      preference: PetIdleActionPreference;
      focusRunning: boolean;
      rng?: () => number;
    }
  | { type: 'CYCLE_RANDOM_IDLE'; focusRunning: boolean; rng?: () => number }
  | {
      type: 'SHOW_BUBBLE';
      text: string;
      subtext?: string;
      tone?: NaiwaBubbleState['tone'];
      durationMs?: number;
    };

export function createInitialNaiwaState(
  focusRunning: boolean,
  idlePreference: PetIdleActionPreference = 'default',
): NaiwaPetState {
  const normalizedPref = normalizePetIdleActionPreference(idlePreference);
  const idleActionId = resolveIdleActionIdForPreference(normalizedPref, null);
  return {
    animState: focusRunning ? 'review' : idleActionId ? 'idle-performance' : 'idle',
    lookFrame: { row: 9, col: 0 },
    bubble: null,
    xpBadge: null,
    patCount: 0,
    lastTypingAt: 0,
    animHoldMs: null,
    animToken: 0,
    bubbleHoldMs: null,
    seq: 0,
    idlePreference: normalizedPref,
    idleActionId,
    idleActionToken: 0,
  };
}

/**
 * Pure finite-state reducer powering `NaiwaDesktopPet` reactions to
 * `studyPetBus`, belly clicks, focus sessions, feed events, and gentle patrol.
 */
export function naiwaPetReducer(state: NaiwaPetState, action: NaiwaPetAction): NaiwaPetState {
  switch (action.type) {
    case 'SYNC_FOCUS': {
      if (action.focusRunning) {
        if (state.animState === 'review' && state.bubble === null && state.animHoldMs === null) {
          return state;
        }
        return {
          ...state,
          animState: 'review',
          animHoldMs: null,
          animToken: state.animToken + 1,
          bubble: null,
          bubbleHoldMs: null,
        };
      }
      if (state.animState === 'review') {
        return {
          ...state,
          animState: resolveIdleHomeAnim(false, state.idleActionId),
          animHoldMs: null,
          animToken: state.animToken + 1,
        };
      }
      return state;
    }

    case 'BELLY_PAT': {
      const nextSeq = state.seq + 1;
      const nextPat = state.patCount + 1;
      const quote =
        action.customQuote ?? BELLY_PAT_QUOTES[(nextPat - 1) % BELLY_PAT_QUOTES.length];
      return {
        ...state,
        animState: 'jumping',
        animHoldMs: 2200,
        animToken: state.animToken + 1,
        patCount: nextPat,
        bubble: {
          id: nextSeq,
          text: quote,
          tone: 'celebrate',
        },
        bubbleHoldMs: 4200,
        seq: nextSeq,
      };
    }

    case 'FEED_SUCCESS': {
      const nextSeq = state.seq + 1;
      const formatted = formatFeedReaction({
        ok: true,
        mood_delta: action.moodDelta,
        xp_delta: action.xpDelta,
        snacks_delta: action.snacksDelta,
        message: action.message ?? '',
      });
      return {
        ...state,
        animState: 'jumping',
        animHoldMs: 2400,
        animToken: state.animToken + 1,
        xpBadge: formatted.badgeLabel ? { id: nextSeq, label: formatted.badgeLabel } : state.xpBadge,
        bubble: {
          id: nextSeq,
          text: formatted.bubbleText,
          tone: 'celebrate',
        },
        bubbleHoldMs: 3400,
        seq: nextSeq,
      };
    }

    case 'SET_LOOK': {
      if (
        state.animState === 'look' &&
        state.lookFrame.row === action.frame.row &&
        state.lookFrame.col === action.frame.col
      ) {
        return state;
      }
      if (state.animState !== 'idle' && state.animState !== 'look') {
        return state;
      }
      return {
        ...state,
        animState: 'look',
        lookFrame: action.frame,
        animHoldMs: null,
      };
    }

    case 'START_PATROL': {
      if (
        state.animState !== 'idle' &&
        state.animState !== 'look' &&
        state.animState !== 'idle-performance'
      ) {
        return state;
      }
      return {
        ...state,
        animState: action.direction,
        animHoldMs: null,
      };
    }

    case 'SETTLE_ANIM': {
      const baseState: NaiwaAnimState = resolveIdleHomeAnim(
        action.focusRunning,
        state.idleActionId,
      );
      if (state.animState === baseState && state.animHoldMs === null) {
        return state;
      }
      return {
        ...state,
        animState: baseState,
        animHoldMs: null,
        animToken: state.animToken + 1,
      };
    }

    case 'SELECT_IDLE_ACTION': {
      // Idle-slot semantics: persistent loop (animHoldMs = null), zero XP/mood/snack side effects.
      // Respects active focus session via shared `resolveIdleHomeAnim` so focus `review` pose stays intact.
      const pref = normalizePetIdleActionPreference(action.preference);
      const idleActionId = resolveIdleActionIdForPreference(
        pref,
        state.idleActionId,
        action.rng,
      );
      const nextSeq = state.seq + 1;
      const spec = idleActionId ? getNaiwaIdleActionSpec(idleActionId) : null;
      const nextAnimState = resolveIdleHomeAnim(action.focusRunning, idleActionId);
      return {
        ...state,
        idlePreference: pref,
        idleActionId,
        idleActionToken: state.idleActionToken + 1,
        animState: nextAnimState,
        animHoldMs: null,
        animToken: state.animToken + 1,
        bubble: {
          id: nextSeq,
          text: spec ? `${spec.name} · ${spec.styleTag}` : '已切回经典呼吸待机',
          subtext: spec
            ? action.focusRunning
              ? '已保存待机偏好 · 专注结束后自动开始表演'
              : pref === 'random'
                ? '跳出即演 · 已开启随机待机轮播（空闲每 22 秒换一个）'
                : '跳出即演 · 已设为当前常驻待机动作'
            : '原生呼吸、视线追随与轻巡逻已恢复',
          tone: 'default',
        },
        bubbleHoldMs: spec ? 3400 : 2600,
        seq: nextSeq,
      };
    }

    case 'SYNC_IDLE_PREF': {
      const pref = normalizePetIdleActionPreference(action.preference);
      if (state.idlePreference === pref) return state;
      const idleActionId = resolveIdleActionIdForPreference(
        pref,
        state.idleActionId,
        action.rng,
      );
      const homeAnim = resolveIdleHomeAnim(action.focusRunning, idleActionId);
      const canSwitchNow =
        state.animState === 'idle' ||
        state.animState === 'look' ||
        state.animState === 'idle-performance' ||
        state.animState === 'review' ||
        state.animState === 'running-right' ||
        state.animState === 'running-left';
      return {
        ...state,
        idlePreference: pref,
        idleActionId,
        animState: canSwitchNow ? homeAnim : state.animState,
        animHoldMs: canSwitchNow ? null : state.animHoldMs,
        animToken: canSwitchNow ? state.animToken + 1 : state.animToken,
      };
    }

    case 'CYCLE_RANDOM_IDLE': {
      if (
        state.idlePreference !== 'random' ||
        action.focusRunning ||
        state.animState !== 'idle-performance'
      ) {
        return state;
      }
      return {
        ...state,
        idleActionId: pickRandomNaiwaIdleAction(state.idleActionId, action.rng),
        idleActionToken: state.idleActionToken + 1,
        animToken: state.animToken + 1,
      };
    }

    case 'DISMISS_BUBBLE': {
      if (state.bubble === null) return state;
      return {
        ...state,
        bubble: null,
        bubbleHoldMs: null,
      };
    }

    case 'SHOW_XP_BADGE': {
      const nextSeq = state.seq + 1;
      return {
        ...state,
        xpBadge: { id: nextSeq, label: action.label },
        seq: nextSeq,
      };
    }

    case 'CLEAR_XP_BADGE': {
      if (!state.xpBadge || state.xpBadge.id !== action.id) return state;
      return {
        ...state,
        xpBadge: null,
      };
    }

    case 'SHOW_POEM': {
      const nextSeq = state.seq + 1;
      return {
        ...state,
        animState: 'waving',
        animHoldMs: 2200,
        animToken: state.animToken + 1,
        bubble: {
          id: nextSeq,
          text: `「${action.poem.line}」`,
          subtext: `《${action.poem.title.replace(/^《+|》+$/g, '')}》· ${action.poem.dynasty}·${action.poem.author}`,
          tone: 'poem',
        },
        bubbleHoldMs: 6500,
        seq: nextSeq,
      };
    }

    case 'SHOW_BUBBLE': {
      const nextSeq = state.seq + 1;
      return {
        ...state,
        bubble: {
          id: nextSeq,
          text: action.text,
          subtext: action.subtext,
          tone: action.tone ?? 'default',
        },
        bubbleHoldMs: action.durationMs ?? 4000,
        seq: nextSeq,
      };
    }

    case 'BUS_EVENT': {
      const { event, petStyle, focusRunning, reducedMotion, now } = action;
      const nextSeq = state.seq + 1;

      switch (event.type) {
        case 'quiz:correct': {
          const xp = event.xpDelta ?? 10;
          const streak = event.streak ?? 0;
          const text =
            streak >= 3
              ? `连对 ${streak} 题！手感火热，继续稳推！`
              : QUIZ_CELEBRATE_QUOTES[nextSeq % QUIZ_CELEBRATE_QUOTES.length];
          return {
            ...state,
            animState: 'jumping',
            animHoldMs: 2400,
            animToken: state.animToken + 1,
            xpBadge: xp > 0 ? { id: nextSeq, label: `+${xp} XP` } : state.xpBadge,
            bubble: { id: nextSeq, text, tone: 'celebrate' },
            bubbleHoldMs: 3600,
            seq: nextSeq,
          };
        }

        case 'warmup:correct': {
          const xp = event.xpDelta ?? 15;
          return {
            ...state,
            animState: 'jumping',
            animHoldMs: 2400,
            animToken: state.animToken + 1,
            xpBadge: xp > 0 ? { id: nextSeq, label: `+${xp} XP` } : state.xpBadge,
            bubble: {
              id: nextSeq,
              text: '今日微热身通关！连击已点亮～',
              tone: 'celebrate',
            },
            bubbleHoldMs: 3800,
            seq: nextSeq,
          };
        }

        case 'focus:complete': {
          const xp = typeof event.xpDelta === 'number' ? event.xpDelta : 25;
          const mins = typeof event.durationMin === 'number' ? event.durationMin : 0;
          const text =
            mins >= 5
              ? `完成 ${mins} 分钟专注！奖励奶娃零食 +1～`
              : mins > 0
                ? `完成 ${mins} 分钟专注！积少成多，继续保持节奏～`
                : '专注完成！今天的你稳稳拿分！';
          return {
            ...state,
            animState: 'jumping',
            animHoldMs: 2400,
            animToken: state.animToken + 1,
            xpBadge: xp > 0 ? { id: nextSeq, label: `+${xp} XP` } : state.xpBadge,
            bubble: { id: nextSeq, text, tone: 'celebrate' },
            bubbleHoldMs: 4200,
            seq: nextSeq,
          };
        }

        case 'quiz:wrong': {
          return {
            ...state,
            animState: 'failed',
            animHoldMs: 2000,
            animToken: state.animToken + 1,
            bubble: {
              id: nextSeq,
              text: event.encouragement || '没关系，现在错一题就是考场少踩一个坑～',
              tone: 'empathy',
            },
            bubbleHoldMs: 3600,
            seq: nextSeq,
          };
        }

        case 'warmup:wrong': {
          return {
            ...state,
            animState: 'failed',
            animHoldMs: 2000,
            animToken: state.animToken + 1,
            bubble: {
              id: nextSeq,
              text: '热身踩坑不亏！扫一眼解析就能彻底记住～',
              tone: 'empathy',
            },
            bubbleHoldMs: 3600,
            seq: nextSeq,
          };
        }

        case 'focus:start': {
          return {
            ...state,
            animState: 'review',
            animHoldMs: null,
            animToken: state.animToken + 1,
            bubble: null,
            bubbleHoldMs: null,
            seq: nextSeq,
          };
        }

        case 'focus:pause': {
          return {
            ...state,
            animState: resolveIdleHomeAnim(false, state.idleActionId),
            animHoldMs: null,
            animToken: state.animToken + 1,
            seq: nextSeq,
          };
        }

        case 'ai:thinking': {
          return {
            ...state,
            animState: 'running',
            animHoldMs: 25000,
            animToken: state.animToken + 1,
            seq: nextSeq,
          };
        }

        case 'ai:done': {
          if (focusRunning) {
            return {
              ...state,
              animState: 'review',
              animHoldMs: null,
              animToken: state.animToken + 1,
              seq: nextSeq,
            };
          }
          return {
            ...state,
            animState: 'waving',
            animHoldMs: 1500,
            animToken: state.animToken + 1,
            seq: nextSeq,
          };
        }

        case 'study:typing': {
          if (petStyle !== 'lively' || focusRunning || reducedMotion) {
            return state;
          }
          if (now - state.lastTypingAt < TYPING_THROTTLE_MS) {
            return state;
          }
          if (
            state.animState !== 'idle' &&
            state.animState !== 'look' &&
            state.animState !== 'waiting'
          ) {
            return state;
          }
          return {
            ...state,
            animState: 'running',
            animHoldMs: 900,
            animToken: state.animToken + 1,
            lastTypingAt: now,
            seq: nextSeq,
          };
        }

        case 'reminder:due': {
          return {
            ...state,
            animState: 'waving',
            animHoldMs: 3000,
            animToken: state.animToken + 1,
            bubble: {
              id: nextSeq,
              text: event.message || '今天还差 1 道微热身就守住连击啦～',
              tone: 'reminder',
            },
            bubbleHoldMs: 7000,
            seq: nextSeq,
          };
        }

        case 'page:welcome': {
          if (focusRunning) return state;
          return {
            ...state,
            animState: 'waving',
            animHoldMs: 2200,
            animToken: state.animToken + 1,
            bubble: {
              id: nextSeq,
              text: event.message || event.poemLine || '欢迎回来！先来 30 秒微热身轻松开局吧～',
              tone: 'default',
            },
            bubbleHoldMs: 4500,
            seq: nextSeq,
          };
        }

        case 'pet:feed': {
          const moodReachedMax = typeof event.mood === 'number' && event.mood >= 100;
          const bubbleText = moodReachedMax ? '好吃！心情已经满格啦！' : '好吃！心情 +15';
          const badgeLabel = moodReachedMax ? '心情满格' : '心情 +15';
          return {
            ...state,
            animState: 'jumping',
            animHoldMs: 2400,
            animToken: state.animToken + 1,
            xpBadge: { id: nextSeq, label: badgeLabel },
            bubble: {
              id: nextSeq,
              text: bubbleText,
              tone: 'celebrate',
            },
            bubbleHoldMs: 3400,
            seq: nextSeq,
          };
        }

        case 'pet:poem': {
          return {
            ...state,
            animState: 'waving',
            animHoldMs: 2200,
            animToken: state.animToken + 1,
            bubble: {
              id: nextSeq,
              text: `「${event.poem.line}」`,
              subtext: `《${event.poem.title.replace(/^《+|》+$/g, '')}》· ${event.poem.dynasty}·${event.poem.author}`,
              tone: 'poem',
            },
            bubbleHoldMs: 6500,
            seq: nextSeq,
          };
        }
      }
    }
  }
}

function mergeDashboardWithEvent(
  dashboard: MotivationDashboardResponse | null,
  resp: MotivationEventResponse,
): MotivationDashboardResponse | null {
  if (!dashboard) return null;
  if (
    typeof resp.revision === 'number' &&
    typeof dashboard.revision === 'number' &&
    resp.revision < dashboard.revision
  ) {
    return dashboard;
  }
  let nextHeatmap = dashboard.heatmap;
  if (resp.today_heatmap_day) {
    const authCell = resp.today_heatmap_day;
    let replaced = false;
    nextHeatmap = dashboard.heatmap.map((cell) => {
      if (cell.date !== authCell.date) return cell;
      replaced = true;
      return { ...authCell };
    });
    if (!replaced && authCell.date === dashboard.today_iso) {
      nextHeatmap = [...nextHeatmap, authCell];
    }
  }
  return {
    ...dashboard,
    streak_days: resp.streak_days,
    longest_streak: resp.longest_streak,
    freeze_cards: resp.freeze_cards,
    checked_in_today: resp.checked_in_today,
    warmup_done_today: resp.warmup_done_today,
    total_xp: resp.total_xp,
    pet_level: resp.pet_level,
    pet_level_xp: resp.pet_level_xp,
    pet_next_level_xp: resp.pet_next_level_xp,
    pet_mood: resp.pet_mood,
    pet_snacks: resp.pet_snacks,
    pet_title: resp.pet_title,
    favorite_poem_ids: resp.favorite_poem_ids,
    heatmap: nextHeatmap,
    revision: typeof resp.revision === 'number' ? resp.revision : dashboard.revision,
  };
}

export interface NaiwaSpriteStyleInput {
  row: number;
  col: number;
  width: number;
  height: number;
}

/** Exact integer pixel spritesheet offset (0 inter-cell bleed on 8×11 `1152×1716` sheet). */
export function buildNaiwaSpriteStyle({
  row,
  col,
  width,
  height,
}: NaiwaSpriteStyleInput): CSSProperties {
  const safeRow = Math.max(0, Math.min(NAIWA_SPRITE_ROWS - 1, Math.floor(row)));
  const safeCol = Math.max(0, Math.min(NAIWA_SPRITE_COLS - 1, Math.floor(col)));
  return {
    width: `${width}px`,
    height: `${height}px`,
    backgroundSize: '800% 1100%',
    backgroundPosition: `${-safeCol * width}px ${-safeRow * height}px`,
  };
}

export interface NaiwaActionPopoverProps {
  dashboard: MotivationDashboardResponse | null;
  prefs: MotivationPreferences;
  busyAction: 'poem' | 'feed' | null;
  embedded?: boolean;
  pendingReminder?: string | null;
  activeIdleActionId?: NaiwaIdleActionId | null;
  liveScale?: number;
  maxHeightPx?: number;
  onDismissReminder?: () => void;
  onNextPoem: () => void;
  onStartQuickFocus: (minutes: number) => void;
  onFeedSnack: () => void;
  onSelectIdleAction?: (preference: PetIdleActionPreference) => void;
  onChangeScale?: (nextScale: number, commitMode?: 'live' | 'immediate') => void;
  onCommitScale?: (finalScale: number) => void;
  onToggleSound?: () => void;
  onToggleStyle: () => void;
  onOpenHeatmap: () => void;
  onOpenMotivationSettings: () => void;
  onHidePet: () => void;
  onClose: () => void;
}

const ALL_MOTIVATION_PREF_KEYS: readonly (keyof MotivationPreferences)[] = [
  'pet_enabled',
  'pet_sound_enabled',
  'daily_banner_enabled',
  'daily_reminder_enabled',
  'reminder_time',
  'pet_style',
  'pet_dock_x',
  'pet_dock_y',
  'pet_idle_action',
  'pet_scale',
];

function normalizePrefsSnapshot(prefs: MotivationPreferences): MotivationPreferences {
  return {
    ...prefs,
    pet_idle_action: normalizePetIdleActionPreference(prefs.pet_idle_action),
    pet_scale: normalizePetScale(prefs.pet_scale),
  };
}

function setPrefField(
  target: MotivationPreferences,
  key: keyof MotivationPreferences,
  value: unknown,
): void {
  (target as unknown as Record<string, unknown>)[key] = value;
}

interface MotivationPrefsCoordinatorState {
  activeTail: Promise<void> | null;
  seq: number;
  inFlightCount: number;
  current: MotivationPreferences | null;
  confirmed: MotivationPreferences | null;
  fieldSeq: Partial<Record<keyof MotivationPreferences, number>>;
  confirmedFieldSeq: Partial<Record<keyof MotivationPreferences, number>>;
  latestOnPrefsUpdated: ((next: MotivationPreferences) => void) | null;
}

const motivationPrefsCoordinator: MotivationPrefsCoordinatorState = {
  activeTail: null,
  seq: 0,
  inFlightCount: 0,
  current: null,
  confirmed: null,
  fieldSeq: {},
  confirmedFieldSeq: {},
  latestOnPrefsUpdated: null,
};

/** Sync external/server preference baseline into the module coordinator ONLY when idle. */
export function syncExternalMotivationPrefs(
  externalPrefs: MotivationPreferences,
  onPrefsUpdated?: (next: MotivationPreferences) => void,
): void {
  if (onPrefsUpdated) {
    motivationPrefsCoordinator.latestOnPrefsUpdated = onPrefsUpdated;
  }
  if (motivationPrefsCoordinator.inFlightCount === 0) {
    const normalized = normalizePrefsSnapshot(externalPrefs);
    motivationPrefsCoordinator.confirmed = normalized;
    motivationPrefsCoordinator.current = normalized;
  }
}

/** Test/diagnostics helper returning the module coordinator's live state. */
export function getMotivationPrefsCoordinatorSnapshot(): {
  current: MotivationPreferences | null;
  confirmed: MotivationPreferences | null;
  inFlightCount: number;
  seq: number;
} {
  return {
    current: motivationPrefsCoordinator.current ? { ...motivationPrefsCoordinator.current } : null,
    confirmed: motivationPrefsCoordinator.confirmed
      ? { ...motivationPrefsCoordinator.confirmed }
      : null,
    inFlightCount: motivationPrefsCoordinator.inFlightCount,
    seq: motivationPrefsCoordinator.seq,
  };
}

/** Reset module-level preference coordinator cleanly between isolated unit tests. */
export function resetMotivationPrefsCoordinatorForTest(): void {
  motivationPrefsCoordinator.activeTail = null;
  motivationPrefsCoordinator.seq = 0;
  motivationPrefsCoordinator.inFlightCount = 0;
  motivationPrefsCoordinator.current = null;
  motivationPrefsCoordinator.confirmed = null;
  motivationPrefsCoordinator.fieldSeq = {};
  motivationPrefsCoordinator.confirmedFieldSeq = {};
  motivationPrefsCoordinator.latestOnPrefsUpdated = null;
}

export interface EnqueuePrefsPatchOptions {
  basePrefs?: MotivationPreferences;
  onPrefsUpdated?: (next: MotivationPreferences) => void;
  onNotify?: (msg: string) => void;
  errorMessage?: string;
}

/**
 * Module-level serialized preference mutation coordinator surviving component unmount.
 * Unifies scale, dock, style, sound, idle action, hide, and undo onto ONE FIFO queue with
 * per-field mutation sequence numbers so an older response can NEVER overwrite newer confirmed
 * or optimistic fields (e.g. an older scale response reviving a hidden pet).
 */
export function enqueueMotivationPrefsPatch(
  patch: Partial<MotivationPreferences>,
  options: EnqueuePrefsPatchOptions = {},
): { optimistic: MotivationPreferences; promise: Promise<void> } {
  const coord = motivationPrefsCoordinator;
  if (options.onPrefsUpdated) {
    coord.latestOnPrefsUpdated = options.onPrefsUpdated;
  }

  const baseSource =
    coord.inFlightCount > 0 && coord.current
      ? coord.current
      : options.basePrefs
        ? normalizePrefsSnapshot(options.basePrefs)
        : coord.current ?? loadCachedMotivationPrefs();

  if (coord.inFlightCount === 0) {
    coord.confirmed = { ...baseSource };
    coord.current = { ...baseSource };
  } else {
    if (!coord.current) coord.current = { ...baseSource };
    if (!coord.confirmed) coord.confirmed = { ...baseSource };
  }

  const prevSnapshot: MotivationPreferences = { ...coord.current };
  const normalizedPatch: Partial<MotivationPreferences> = { ...patch };
  if ('pet_idle_action' in normalizedPatch) {
    normalizedPatch.pet_idle_action = normalizePetIdleActionPreference(
      normalizedPatch.pet_idle_action,
    );
  }
  if ('pet_scale' in normalizedPatch) {
    normalizedPatch.pet_scale = normalizePetScale(normalizedPatch.pet_scale);
  }

  const optimistic = normalizePrefsSnapshot({ ...prevSnapshot, ...normalizedPatch });
  const mySeq = ++coord.seq;
  const patchKeys = Object.keys(normalizedPatch) as Array<keyof MotivationPreferences>;
  const patchKeySet = new Set(patchKeys);
  for (const key of patchKeys) {
    coord.fieldSeq[key] = mySeq;
  }

  coord.inFlightCount += 1;
  coord.current = optimistic;
  saveCachedMotivationPrefs(optimistic);
  const sink = options.onPrefsUpdated ?? coord.latestOnPrefsUpdated;
  sink?.(optimistic);
  emitMotivationPrefsChanged(optimistic);

  const execute = async () => {
    try {
      const res = await motivationApi.updatePreferences(normalizedPatch);
      if (res?.prefs) {
        const rawServer = res.prefs;
        const normalizedServer = normalizePrefsSnapshot({
          ...optimistic,
          ...rawServer,
          pet_idle_action: normalizePetIdleActionPreference(
            rawServer.pet_idle_action ?? optimistic.pet_idle_action,
          ),
          pet_scale: normalizePetScale(rawServer.pet_scale ?? optimistic.pet_scale),
        });
        const nextConfirmed: MotivationPreferences = {
          ...(coord.confirmed ?? prevSnapshot),
        };
        const nextCurrent: MotivationPreferences = {
          ...(coord.current ?? optimistic),
        };

        for (const key of ALL_MOTIVATION_PREF_KEYS) {
          if (!(key in rawServer)) continue;
          const serverVal = normalizedServer[key];
          const latestLocalSeq = coord.fieldSeq[key] ?? 0;
          const latestConfirmedSeq = coord.confirmedFieldSeq[key] ?? 0;

          if (patchKeySet.has(key)) {
            if (latestConfirmedSeq <= mySeq) {
              setPrefField(nextConfirmed, key, serverVal);
              coord.confirmedFieldSeq[key] = mySeq;
            }
            if (latestLocalSeq === mySeq) {
              setPrefField(nextCurrent, key, serverVal);
            }
          } else if (latestLocalSeq <= mySeq && latestConfirmedSeq <= mySeq) {
            setPrefField(nextConfirmed, key, serverVal);
            coord.confirmedFieldSeq[key] = mySeq;
            setPrefField(nextCurrent, key, serverVal);
          }
        }

        coord.confirmed = normalizePrefsSnapshot(nextConfirmed);
        coord.current = normalizePrefsSnapshot(nextCurrent);
        saveCachedMotivationPrefs(coord.current);
        const activeSink = options.onPrefsUpdated ?? coord.latestOnPrefsUpdated;
        activeSink?.(coord.current);
        emitMotivationPrefsChanged(coord.current);
      }
    } catch {
      const nextCurrent: MotivationPreferences = {
        ...(coord.current ?? prevSnapshot),
      };
      const confirmedSource = coord.confirmed ?? prevSnapshot;
      let restoredAny = false;
      for (const key of patchKeys) {
        if (coord.fieldSeq[key] === mySeq) {
          const confirmedVal = confirmedSource[key];
          setPrefField(
            nextCurrent,
            key,
            confirmedVal !== undefined ? confirmedVal : prevSnapshot[key],
          );
          coord.fieldSeq[key] = coord.confirmedFieldSeq[key] ?? 0;
          restoredAny = true;
        }
      }
      if (restoredAny) {
        coord.current = normalizePrefsSnapshot(nextCurrent);
        saveCachedMotivationPrefs(coord.current);
        const activeSink = options.onPrefsUpdated ?? coord.latestOnPrefsUpdated;
        activeSink?.(coord.current);
        emitMotivationPrefsChanged(coord.current);
        if (options.errorMessage) {
          options.onNotify?.(options.errorMessage);
        }
      }
    } finally {
      coord.inFlightCount = Math.max(0, coord.inFlightCount - 1);
    }
  };

  // Start immediately when queue is idle so single requests issue synchronously;
  // strictly chain behind activeTail whenever another preference PATCH is already in flight.
  const runPromise =
    coord.activeTail === null ? execute() : coord.activeTail.then(() => execute());
  const tail = runPromise.finally(() => {
    if (coord.activeTail === tail) {
      coord.activeTail = null;
    }
  });
  coord.activeTail = tail;

  return { optimistic, promise: tail };
}

/**
 * Shared production helper invoked when the user clicks "暂时隐藏" in Naiwa's menu.
 * Routes both Hide and its Liquid Glass Undo action through the module-level serialized
 * preference coordinator so hiding (which unmounts NaiwaDesktopPet) can never race with
 * an older in-flight scale or preference response.
 */
export function performHideNaiwaPet(
  currentPrefs: MotivationPreferences,
  onPrefsUpdated: (next: MotivationPreferences) => void,
  onNotify?: (msg: string) => void,
): MotivationPreferences {
  stopNaiwaThunderLaugh();
  const { optimistic: disabledPrefs } = enqueueMotivationPrefsPatch(
    { pet_enabled: false },
    {
      basePrefs: currentPrefs,
      onPrefsUpdated,
      onNotify,
      errorMessage: '隐藏桌宠同步失败，已恢复原状态',
    },
  );

  const hideToastMsg = isElectronDesktop()
    ? '奶娃已隐藏至系统托盘，随时点击托盘图标恢复'
    : '奶娃已暂时隐藏，可随时重新开启';

  notifyGlassToast(hideToastMsg, 'info', {
    duration: 5200,
    action: {
      label: '撤销',
      onClick: () => {
        enqueueMotivationPrefsPatch(
          { pet_enabled: true },
          {
            onPrefsUpdated,
            onNotify,
            errorMessage: '恢复桌宠同步失败，请稍后重试',
          },
        );
      },
    },
  });

  return disabledPrefs;
}

/**
 * Compact Apple Liquid Glass quick-action popover for Naiwa.
 * Exported cleanly so both desktop popover, mobile mini-sheet, and unit tests share one surface.
 */
export function NaiwaActionPopover({
  dashboard,
  prefs,
  busyAction,
  embedded = false,
  pendingReminder = null,
  activeIdleActionId = null,
  liveScale,
  maxHeightPx,
  onDismissReminder,
  onNextPoem,
  onStartQuickFocus,
  onFeedSnack,
  onSelectIdleAction,
  onChangeScale,
  onCommitScale,
  onToggleSound,
  onToggleStyle,
  onOpenHeatmap,
  onOpenMotivationSettings,
  onHidePet,
  onClose,
}: NaiwaActionPopoverProps) {
  const level = dashboard?.pet_level ?? 1;
  const title = dashboard?.pet_title ?? '书桌萌蛙';
  const mood = Math.max(0, Math.min(100, dashboard?.pet_mood ?? 82));
  const snacks = dashboard?.pet_snacks ?? 2;
  const isLively = prefs.pet_style === 'lively';
  const soundEnabled = Boolean(prefs.pet_sound_enabled);
  const currentScale = normalizePetScale(liveScale ?? prefs.pet_scale);

  return (
    <div
      role="dialog"
      aria-label="奶娃快捷操作菜单"
      data-naiwa-popover="true"
      style={maxHeightPx !== undefined ? { maxHeight: `${maxHeightPx}px` } : undefined}
      className={
        embedded
          ? 'pointer-events-auto flex w-full flex-col text-[13px]'
          : `ds-naiwa-bubble pointer-events-auto flex w-[292px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-[20px] p-3 text-[13px] ${
              maxHeightPx === undefined ? 'max-h-[min(76vh,600px)]' : ''
            }`
      }
    >
      {/* Header: Level, Title, Mood bar & Snacks badge */}
      <div className="mb-2.5 flex shrink-0 items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-semibold text-[var(--color-foreground)]">
              奶娃 · Lv.{level} {title}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-2">
            <div
              aria-label={`当前心情 ${mood}%`}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/8 dark:bg-white/12"
            >
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-300 dark:bg-emerald-400"
                style={{ width: `${mood}%` }}
              />
            </div>
            <span className="ds-tabular shrink-0 text-[11px] font-medium text-[var(--color-muted-foreground)]">
              心情 {mood}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <span
            data-naiwa-snacks-badge="true"
            className="ds-tabular inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/16 dark:text-amber-200"
          >
            <Cookie className="h-3 w-3" aria-hidden="true" />
            ×{snacks}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭奶娃菜单"
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Unread reminder banner surfaced inside open menu so reminders are never silently dropped */}
      {pendingReminder && (
        <div
          role="status"
          data-naiwa-menu-reminder="true"
          className="mb-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11.5px] leading-snug text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/12 dark:text-amber-100"
        >
          <Bell className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <span className="min-w-0 flex-1">{pendingReminder}</span>
          {onDismissReminder && (
            <button
              type="button"
              aria-label="知道了，关闭提醒"
              onClick={onDismissReminder}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-amber-800/80 transition-colors hover:bg-amber-500/15 dark:text-amber-200"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Primary quick actions (all >= 38px tap target) */}
      <div
        className={
          embedded
            ? 'flex flex-col gap-1'
            : 'flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto'
        }
      >
        <button
          type="button"
          data-naiwa-action="poem"
          disabled={busyAction === 'poem'}
          onClick={onNextPoem}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] disabled:opacity-60"
        >
          <BookOpen className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span className="flex-1 truncate">来句古诗</span>
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            {busyAction === 'poem' ? '翻找中…' : '换一首'}
          </span>
        </button>

        <button
          type="button"
          data-naiwa-action="quick-focus"
          onClick={() => onStartQuickFocus(5)}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
        >
          <Clock className="h-4 w-4 shrink-0 text-[var(--color-primary)] dark:text-sky-400" aria-hidden="true" />
          <span className="flex-1 truncate">先试 5 分钟专注</span>
          <span className="text-[11px] text-[var(--color-muted-foreground)]">微启动</span>
        </button>

        <button
          type="button"
          data-naiwa-action="feed"
          disabled={busyAction === 'feed'}
          onClick={onFeedSnack}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] disabled:opacity-60"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          <span className="flex-1 truncate">投喂零食</span>
          <span className="ds-tabular text-[11px] text-[var(--color-muted-foreground)]">
            {busyAction === 'feed' ? '投喂中…' : mood >= 100 ? '已满格' : '心情 +15'}
          </span>
        </button>

        {/* 「待机动作」module — parallel to poem (来句古诗) & snack (投喂零食) modules */}
        <NaiwaIdleActionModule
          preference={normalizePetIdleActionPreference(prefs.pet_idle_action)}
          activeIdleActionId={activeIdleActionId}
          onSelectIdleAction={(pref) => onSelectIdleAction?.(pref)}
        />

        {/* 「桌宠大小」module — strictly between「待机动作」and「雷霆笑声」 */}
        <NaiwaSizeControlModule
          scale={currentScale}
          onChangeScale={(nextScale, commitMode) => onChangeScale?.(nextScale, commitMode)}
          onCommitScale={onCommitScale}
        />

        <button
          type="button"
          data-naiwa-action="toggle-sound"
          aria-pressed={soundEnabled}
          aria-label={soundEnabled ? '雷霆笑声：开，点击静音' : '雷霆笑声：静音，点击开启'}
          onClick={() => onToggleSound?.()}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
        >
          {soundEnabled ? (
            <Volume2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
          )}
          <span className="flex-1 truncate">
            {soundEnabled ? '雷霆笑声：开' : '雷霆笑声：静音'}
          </span>
          <span className="text-[11px] text-[var(--color-muted-foreground)]">
            {soundEnabled ? '一键静音' : '图书馆安全'}
          </span>
        </button>

        <button
          type="button"
          data-naiwa-action="toggle-style"
          onClick={onToggleStyle}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
        >
          {isLively ? (
            <Moon className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" aria-hidden="true" />
          )}
          <span className="flex-1 truncate">
            {isLively ? '切至静默陪读' : '切至活力互动'}
          </span>
        </button>

        <button
          type="button"
          data-naiwa-action="heatmap"
          onClick={onOpenHeatmap}
          className="flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--color-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
        >
          <Trophy className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
          <span className="flex-1 truncate">成长档案与诗签</span>
        </button>
      </div>

      {/* Footer split row: Settings / Temporarily hide */}
      <div className="mt-2 flex shrink-0 items-center gap-1.5 border-t border-[var(--ds-hairline)] pt-2">
        <button
          type="button"
          data-naiwa-action="settings"
          onClick={onOpenMotivationSettings}
          className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-[12px] font-medium text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
        >
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          去设置
        </button>
        <button
          type="button"
          data-naiwa-action="hide"
          onClick={onHidePet}
          className="flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl px-2 py-1 text-[12px] font-medium text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
        >
          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
          暂时隐藏
        </button>
      </div>
    </div>
  );
}

interface ActivePatrolMotion {
  gen: number;
  startX: number;
  startY: number;
  deltaX: number;
  durationMs: number;
  startedAt: number;
  direction: 'running-right' | 'running-left';
}

interface ContinuousMotionState {
  scaleX: number;
  scaleXVel: number;
  scaleY: number;
  scaleYVel: number;
  offsetY: number;
  offsetYVel: number;
  tiltDeg: number;
  tiltVel: number;
  hovered: boolean;
  dragging: boolean;
  dragTargetX: number;
  dragTargetY: number;
  dragSettleActive: boolean;
  dragSettleTargetX: number;
  dragSettleTargetY: number;
  dragSettleVx: number;
  dragSettleVy: number;
  dragVx: number;
  bellySquashRemaining: number;
  laughWiggleElapsed: number;
  breathElapsed: number;
  spriteAnimState: NaiwaAnimState;
  spriteCol: number;
  spriteColElapsedMs: number;
  crossfadeRemainingMs: number;
  lastPaintedRow: number;
  lastPaintedCol: number;
  lastPaintedW: number;
  lastPaintedH: number;
  gazeAngleRad: number | null;
  gazeSector: number | null;
  pointerClientX: number;
  pointerClientY: number;
  pointerLastMovedMs: number;
  hasPointer: boolean;
  patrol: ActivePatrolMotion | null;
  lastFrameTs: number | null;
  lastRenderedAnimToken: number;
  idlePerfElapsedMs: number;
  idlePerfOriginTs: number | null;
  idlePerfPausedAtElapsedMs: number | null;
  hasStartedIdlePerfOnce: boolean;
  lastIdleActionToken: number;
  lastIdleActionId: NaiwaIdleActionId | null;
  lastIdleAnimToken: number;
  idleEntranceHeight: number;
  idlePose: {
    offsetX: number;
    offsetY: number;
    rotateDeg: number;
    scaleX: number;
    scaleY: number;
  };
  wasIdlePerformance: boolean;
}

const NEUTRAL_IDLE_BODY_POSE = {
  offsetX: 0,
  offsetY: 0,
  rotateDeg: 0,
  scaleX: 1,
  scaleY: 1,
};

/**
 * Apple-calibrated 「奶娃 (Naifrog)」 2D Real-Time Interactive Desktop Pet.
 * Powered by a single unified visibility-aware 60fps spring physics & crossfade engine,
 * MIT `timerring/codex-pet-naiwa` 11×8 RGBA spritesheet, `mosterpath/pet-nailong` Thunder Laugh,
 * and `crafter-station/petdex` v2 FSM.
 */
export function NaiwaDesktopPet({
  dashboard,
  prefs,
  theme,
  focusRunning,
  onStartQuickFocus,
  onOpenHeatmap,
  onOpenMotivationSettings,
  onPrefsUpdated,
  onDashboardUpdated,
  onNotify,
  onDraggingChange,
}: NaiwaDesktopPetProps) {
  const reducedMotion = Boolean(useReducedMotion());

  const [state, dispatch] = useReducer(
    naiwaPetReducer,
    {
      focusRunning,
      idlePreference: normalizePetIdleActionPreference(prefs.pet_idle_action),
    },
    (init) => createInitialNaiwaState(init.focusRunning, init.idlePreference),
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [busyAction, setBusyAction] = useState<'poem' | 'feed' | null>(null);
  const [liveScale, setLiveScale] = useState<number>(() => normalizePetScale(prefs.pet_scale));
  const [isDocumentVisible, setIsDocumentVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden',
  );

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => {
    if (typeof window === 'undefined') return { w: 1280, h: 800 };
    return { w: window.innerWidth, h: window.innerHeight };
  });

  const isMobile = viewport.w < MOBILE_BREAKPOINT_PX;
  const activeDims = getScaledNaiwaDimensions(liveScale);

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const vh = typeof window === 'undefined' ? 800 : window.innerHeight;
    const initScale = normalizePetScale(prefs.pet_scale);
    const dims = getScaledNaiwaDimensions(initScale);
    const initX = prefs.pet_dock_x ?? vw - (dims.width + 24);
    const initY = prefs.pet_dock_y ?? vh - (dims.height + 68);
    return clampPetDockPosition(initX, initY, vw, vh, initScale);
  });

  // Live DOM refs for 0-React-rerender 60fps animation pipeline
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<HTMLDivElement | null>(null);
  const currentSpriteRef = useRef<HTMLSpanElement | null>(null);
  const prevSpriteRef = useRef<HTMLSpanElement | null>(null);
  const petButtonRef = useRef<HTMLButtonElement | null>(null);
  const mobileAvatarSpriteRef = useRef<HTMLSpanElement | null>(null);
  const mobileSheetSpriteRef = useRef<HTMLSpanElement | null>(null);
  const mobileSheetRef = useRef<HTMLDivElement | null>(null);

  // Authoritative mutable refs kept in sync without re-subscribing rAF
  const posFloatRef = useRef<{ x: number; y: number }>({ x: pos.x, y: pos.y });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const isMobileRef = useRef(isMobile);
  isMobileRef.current = isMobile;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const scaleRef = useRef<number>(activeDims.scale);
  scaleRef.current = activeDims.scale;
  const scaledDimsRef = useRef(activeDims);
  scaledDimsRef.current = activeDims;
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const dashboardRef = useRef(dashboard);
  dashboardRef.current = dashboard;
  const stateRef = useRef(state);
  stateRef.current = state;
  const focusRunningRef = useRef(focusRunning);
  focusRunningRef.current = focusRunning;
  const menuOpenRef = useRef(menuOpen);
  menuOpenRef.current = menuOpen;
  const onDraggingChangeRef = useRef(onDraggingChange);
  onDraggingChangeRef.current = onDraggingChange;
  const pendingDockSyncRef = useRef(false);

  const dragRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
    committed: boolean;
  } | null>(null);

  const suppressNextClickRef = useRef(false);
  const lastPatApiRef = useRef(0);
  const localPoemIdxRef = useRef(0);
  const lastPetPoemIdRef = useRef<string | undefined>(undefined);
  const patrolGenRef = useRef(0);
  const patrolTimerRef = useRef<number | null>(null);
  const armPatrolTimerRef = useRef<() => void>(() => undefined);
  const scalePersistTimerRef = useRef<number | null>(null);
  const reducedDragRafRef = useRef<number | null>(null);
  const pendingFeedSourceRef = useRef<{ id: string; snacks: number; ts: number } | null>(null);

  const initialPaintedFrame = resolveNaiwaStaticFrame(
    state.animState,
    state.idleActionId,
    state.lookFrame,
    reducedMotion,
    0,
  );
  const startsInPersistedIdlePerf =
    state.animState === 'idle-performance' && state.idleActionId !== null;

  const motionRef = useRef<ContinuousMotionState>({
    scaleX: 1,
    scaleXVel: 0,
    scaleY: 1,
    scaleYVel: 0,
    offsetY: 0,
    offsetYVel: 0,
    tiltDeg: 0,
    tiltVel: 0,
    hovered: false,
    dragging: false,
    dragTargetX: pos.x,
    dragTargetY: pos.y,
    dragSettleActive: false,
    dragSettleTargetX: pos.x,
    dragSettleTargetY: pos.y,
    dragSettleVx: 0,
    dragSettleVy: 0,
    dragVx: 0,
    bellySquashRemaining: 0,
    laughWiggleElapsed: -1,
    breathElapsed: 0,
    spriteAnimState: state.animState,
    spriteCol: 0,
    spriteColElapsedMs: 0,
    crossfadeRemainingMs: 0,
    lastPaintedRow: initialPaintedFrame.row,
    lastPaintedCol: initialPaintedFrame.col,
    lastPaintedW: activeDims.width,
    lastPaintedH: activeDims.height,
    gazeAngleRad: null,
    gazeSector: null,
    pointerClientX: 0,
    pointerClientY: 0,
    pointerLastMovedMs: 0,
    hasPointer: false,
    patrol: null,
    lastFrameTs: null,
    lastRenderedAnimToken: state.animToken,
    idlePerfElapsedMs: startsInPersistedIdlePerf ? NAIWA_IDLE_ENTRANCE_MS : 0,
    idlePerfOriginTs: null,
    idlePerfPausedAtElapsedMs: null,
    hasStartedIdlePerfOnce: false,
    lastIdleActionToken: state.idleActionToken,
    lastIdleActionId: state.idleActionId,
    lastIdleAnimToken: state.animToken,
    idleEntranceHeight: 40,
    idlePose: { ...NEUTRAL_IDLE_BODY_POSE },
    wasIdlePerformance: startsInPersistedIdlePerf,
  });

  // Serialized, module-level preference PATCH helper surviving component unmount
  const commitPrefsPatch = useCallback(
    (patch: Partial<MotivationPreferences>, errorMessage?: string) => {
      const { optimistic } = enqueueMotivationPrefsPatch(patch, {
        basePrefs: prefsRef.current,
        onPrefsUpdated,
        onNotify,
        errorMessage,
      });
      prefsRef.current = optimistic;
    },
    [onNotify, onPrefsUpdated],
  );

  // Trigger joyful belly-pat spring squash-and-rebound + laugh wiggle impulse
  const triggerBellyMotionImpulse = useCallback((withLaughWiggle: boolean) => {
    const m = motionRef.current;
    m.bellySquashRemaining = 0.075; // crisp 75ms squash to (1.09, 0.90) -> spring rebound
    if (withLaughWiggle) {
      m.laughWiggleElapsed = 0;
    }
  }, []);

  /**
   * Reconcile pending server/rollback dock position once drag, spring settlement, and patrol finish.
   * When rolled back to null dock coordinates, restore canonical bottom-right home bounds cleanly.
   */
  const reconcilePendingDockSync = useCallback(() => {
    if (!pendingDockSyncRef.current) return;
    const m = motionRef.current;
    if (isMobileRef.current || m.dragging || m.dragSettleActive || m.patrol) return;
    pendingDockSyncRef.current = false;
    const curPrefs = prefsRef.current;
    const dims = getScaledNaiwaDimensions(scaleRef.current);
    const targetX =
      curPrefs.pet_dock_x !== null
        ? curPrefs.pet_dock_x
        : viewportRef.current.w - dims.width - 28;
    const targetY =
      curPrefs.pet_dock_y !== null
        ? curPrefs.pet_dock_y
        : viewportRef.current.h - dims.height - 28;
    const clamped = clampPetDockPosition(
      targetX,
      targetY,
      viewportRef.current.w,
      viewportRef.current.h,
      scaleRef.current,
    );
    posFloatRef.current = clamped;
    setPos(clamped);
    if (stageRef.current && !isMobileRef.current) {
      stageRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
    }
  }, []);

  /**
   * Centralized patrol interruption with generation invalidation.
   * Guarantees Naiwa NEVER gets stranded in `running-right` or `running-left` after
   * menu open, tab hide, focus mode, drag, resize, scale change, or bus events.
   */
  const interruptPatrol = useCallback(
    (options?: { settlePose?: boolean; rearm?: boolean }) => {
      const settlePose = options?.settlePose ?? true;
      patrolGenRef.current += 1;
      if (patrolTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(patrolTimerRef.current);
        patrolTimerRef.current = null;
      }
      const hadActivePatrol = motionRef.current.patrol !== null;
      motionRef.current.patrol = null;

      if (hadActivePatrol && !isMobileRef.current) {
        const clamped = clampPetDockPosition(
          posFloatRef.current.x,
          posFloatRef.current.y,
          viewportRef.current.w,
          viewportRef.current.h,
          scaleRef.current,
        );
        posFloatRef.current = clamped;
        setPos(clamped);
        if (stageRef.current && !isMobileRef.current) {
          stageRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
        }
      }

      const curAnim = stateRef.current.animState;
      if (settlePose && (curAnim === 'running-right' || curAnim === 'running-left')) {
        dispatch({ type: 'SETTLE_ANIM', focusRunning: focusRunningRef.current });
      }

      if (hadActivePatrol) {
        reconcilePendingDockSync();
      }

      if (options?.rearm) {
        armPatrolTimerRef.current();
      }
    },
    [reconcilePendingDockSync],
  );

  /**
   * Single shared drag termination routine invoked on desktop->mobile transitions,
   * visibilitychange(hidden), window blur, and component unmount.
   * Releases pointer capture, cancels pending reduced-motion rAF, resets all drag &
   * settlement motion state, clears `data-dragging`, and reconciles final position cleanly.
   */
  const abortDrag = useCallback(
    (options?: { restoreOrigin?: boolean; rearmPatrol?: boolean }) => {
      const restoreOrigin = options?.restoreOrigin ?? true;
      const rearmPatrol = options?.rearmPatrol ?? false;

      if (reducedDragRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(reducedDragRafRef.current);
        reducedDragRafRef.current = null;
      }

      const activeDrag = dragRef.current;
      const m = motionRef.current;
      const wasActive =
        activeDrag !== null ||
        m.dragging ||
        m.dragSettleActive ||
        (stageRef.current?.hasAttribute('data-dragging') ?? false);

      if (activeDrag) {
        activeDrag.committed = true;
        dragRef.current = null;
        try {
          if (petButtonRef.current?.hasPointerCapture(activeDrag.pointerId)) {
            petButtonRef.current.releasePointerCapture(activeDrag.pointerId);
          }
        } catch {
          // Ignore in synthetic environments or detached elements
        }
      }

      const hadSettlement = m.dragSettleActive;
      const settleTargetX = m.dragSettleTargetX;
      const settleTargetY = m.dragSettleTargetY;

      m.dragging = false;
      m.dragSettleActive = false;
      m.dragSettleVx = 0;
      m.dragSettleVy = 0;
      m.dragVx = 0;
      m.gazeAngleRad = null;
      m.gazeSector = null;
      suppressNextClickRef.current = false;
      onDraggingChangeRef.current?.(false);
      stageRef.current?.removeAttribute('data-dragging');

      if (wasActive && !isMobileRef.current && restoreOrigin) {
        if (activeDrag?.moved) {
          const restored = clampPetDockPosition(
            activeDrag.originX,
            activeDrag.originY,
            viewportRef.current.w,
            viewportRef.current.h,
            scaleRef.current,
          );
          posFloatRef.current = restored;
          m.dragTargetX = restored.x;
          m.dragTargetY = restored.y;
          m.dragSettleTargetX = restored.x;
          m.dragSettleTargetY = restored.y;
          setPos(restored);
          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${restored.x}px, ${restored.y}px, 0)`;
          }
        } else if (hadSettlement) {
          const settled = clampPetDockPosition(
            settleTargetX,
            settleTargetY,
            viewportRef.current.w,
            viewportRef.current.h,
            scaleRef.current,
          );
          posFloatRef.current = settled;
          m.dragTargetX = settled.x;
          m.dragTargetY = settled.y;
          m.dragSettleTargetX = settled.x;
          m.dragSettleTargetY = settled.y;
          setPos(settled);
          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${settled.x}px, ${settled.y}px, 0)`;
          }
        }
        reconcilePendingDockSync();
      } else {
        m.dragTargetX = posFloatRef.current.x;
        m.dragTargetY = posFloatRef.current.y;
        m.dragSettleTargetX = posFloatRef.current.x;
        m.dragSettleTargetY = posFloatRef.current.y;
      }

      if (wasActive && rearmPatrol && !isMobileRef.current) {
        armPatrolTimerRef.current();
      }
    },
    [reconcilePendingDockSync],
  );

  /**
   * Reconcile desktop position, active spring settlement, and active patrol after a viewport
   * resize or scale change so Naiwa can NEVER drift back toward an obsolete off-screen target.
   */
  const reconcileDesktopBounds = useCallback(
    (vw: number, vh: number, nextScale: number) => {
      const m = motionRef.current;
      if (m.dragging) return;
      const reconciled = reconcileMotionForViewportBounds({
        posX: posFloatRef.current.x,
        posY: posFloatRef.current.y,
        dragSettleActive: m.dragSettleActive,
        dragSettleTargetX: m.dragSettleTargetX,
        dragSettleTargetY: m.dragSettleTargetY,
        dragSettleVx: m.dragSettleVx,
        dragSettleVy: m.dragSettleVy,
        hasActivePatrol: m.patrol !== null,
        vw,
        vh,
        petScale: nextScale,
      });

      if (reconciled.cancelPatrol) {
        interruptPatrol({ settlePose: true, rearm: true });
      }

      const posChanged =
        Math.abs(reconciled.posX - posFloatRef.current.x) > 0.25 ||
        Math.abs(reconciled.posY - posFloatRef.current.y) > 0.25;
      const settlementEnded = m.dragSettleActive && !reconciled.dragSettleActive;

      m.dragSettleActive = reconciled.dragSettleActive;
      m.dragSettleTargetX = reconciled.dragSettleTargetX;
      m.dragSettleTargetY = reconciled.dragSettleTargetY;
      m.dragSettleVx = reconciled.dragSettleVx;
      m.dragSettleVy = reconciled.dragSettleVy;

      if (posChanged || settlementEnded || reconciled.clampedXAxis || reconciled.clampedYAxis) {
        const finalX = reconciled.dragSettleActive
          ? reconciled.posX
          : Math.round(reconciled.posX);
        const finalY = reconciled.dragSettleActive
          ? reconciled.posY
          : Math.round(reconciled.posY);
        posFloatRef.current = { x: finalX, y: finalY };
        setPos({ x: Math.round(finalX), y: Math.round(finalY) });
        if (stageRef.current && !isMobileRef.current) {
          stageRef.current.style.transform = `translate3d(${reconciled.dragSettleActive ? finalX.toFixed(2) : finalX}px, ${reconciled.dragSettleActive ? finalY.toFixed(2) : finalY}px, 0)`;
        }
      }

      if (settlementEnded) {
        reconcilePendingDockSync();
      }
    },
    [interruptPatrol, reconcilePendingDockSync],
  );

  // Sync external/server prefs into module coordinator ONLY when no local PATCH is in flight
  useEffect(() => {
    syncExternalMotivationPrefs(prefs, onPrefsUpdated);
  }, [prefs, onPrefsUpdated]);

  // Keep liveScale synced with external/server preference changes when no slider debounce is active
  const normalizedScalePref = normalizePetScale(prefs.pet_scale);
  useEffect(() => {
    if (scalePersistTimerRef.current === null) {
      setLiveScale(normalizedScalePref);
    }
  }, [normalizedScalePref]);

  // Sync sprite offsets cleanly on scale / reduced-motion / frame changes (NEVER cancels active patrol!)
  useEffect(() => {
    const dims = getScaledNaiwaDimensions(liveScale);
    const m = motionRef.current;
    const frame = reducedMotion
      ? resolveNaiwaStaticFrame(
          state.animState,
          state.idleActionId,
          state.lookFrame,
          true,
          m.spriteCol,
        )
      : { row: m.lastPaintedRow, col: m.lastPaintedCol };

    m.lastPaintedRow = frame.row;
    m.lastPaintedCol = frame.col;
    m.lastPaintedW = dims.width;
    m.lastPaintedH = dims.height;

    if (currentSpriteRef.current) {
      currentSpriteRef.current.style.backgroundPosition = `${-frame.col * dims.width}px ${-frame.row * dims.height}px`;
    }
    if (prevSpriteRef.current) {
      prevSpriteRef.current.style.backgroundPosition = `${-frame.col * dims.width}px ${-frame.row * dims.height}px`;
    }
    if (mobileAvatarSpriteRef.current) {
      mobileAvatarSpriteRef.current.style.backgroundPosition = `${-frame.col * 56}px ${-frame.row * 61}px`;
    }
    if (mobileSheetSpriteRef.current) {
      mobileSheetSpriteRef.current.style.backgroundPosition = `${-frame.col * 84}px ${-frame.row * 91}px`;
    }
  }, [
    liveScale,
    reducedMotion,
    state.animState,
    state.idleActionId,
    state.lookFrame,
  ]);

  // Reconcile desktop bounds, settlement & patrol ONLY when viewport mode or pet scale actually changes
  useEffect(() => {
    if (isMobile) return;
    reconcileDesktopBounds(viewportRef.current.w, viewportRef.current.h, liveScale);
  }, [isMobile, liveScale, reconcileDesktopBounds]);

  // Sync saved dock coords on desktop (including rollback to null default home); abort drag on mobile
  useEffect(() => {
    if (isMobile) {
      abortDrag({ restoreOrigin: false, rearmPatrol: false });
      interruptPatrol({ settlePose: true, rearm: false });
      if (stageRef.current) {
        stageRef.current.style.transform = '';
      }
      return;
    }
    if (motionRef.current.dragging || motionRef.current.dragSettleActive || motionRef.current.patrol) {
      pendingDockSyncRef.current = true;
      return;
    }
    pendingDockSyncRef.current = false;
    const dims = getScaledNaiwaDimensions(scaleRef.current);
    const targetX =
      prefs.pet_dock_x !== null ? prefs.pet_dock_x : viewport.w - dims.width - 28;
    const targetY =
      prefs.pet_dock_y !== null ? prefs.pet_dock_y : viewport.h - dims.height - 28;
    const clamped = clampPetDockPosition(
      targetX,
      targetY,
      viewport.w,
      viewport.h,
      scaleRef.current,
    );
    posFloatRef.current = clamped;
    setPos(clamped);
    if (stageRef.current && !isMobileRef.current) {
      stageRef.current.style.transform = `translate3d(${clamped.x}px, ${clamped.y}px, 0)`;
    }
  }, [
    isMobile,
    prefs.pet_dock_x,
    prefs.pet_dock_y,
    viewport.w,
    viewport.h,
    abortDrag,
    interruptPatrol,
  ]);

  // Keep viewport metrics, active settlement, patrol & clamped desktop position synced on window resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      viewportRef.current = { w, h };
      setViewport({ w, h });
      if (w < MOBILE_BREAKPOINT_PX) {
        isMobileRef.current = true;
        abortDrag({ restoreOrigin: false, rearmPatrol: false });
        interruptPatrol({ settlePose: true, rearm: false });
        if (stageRef.current) {
          stageRef.current.style.transform = '';
        }
        return;
      }
      isMobileRef.current = false;
      reconcileDesktopBounds(w, h, scaleRef.current);
    };
    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [abortDrag, interruptPatrol, reconcileDesktopBounds]);

  // Abort active drag cleanly on window blur (Alt-Tab / OS window switch)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleWindowBlur = () => {
      abortDrag({ restoreOrigin: true, rearmPatrol: true });
    };
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [abortDrag]);

  // Pause animation, freeze monotonic choreography phase, abort drag, interrupt patrol & stop laugh on hidden tab
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      const visible = document.visibilityState !== 'hidden';
      setIsDocumentVisible(visible);
      const m = motionRef.current;
      if (!visible) {
        if (m.wasIdlePerformance && m.idlePerfOriginTs !== null) {
          const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          m.idlePerfElapsedMs = Math.max(0, nowTs - m.idlePerfOriginTs);
          m.idlePerfPausedAtElapsedMs = m.idlePerfElapsedMs;
          m.idlePerfOriginTs = null;
        }
        m.lastFrameTs = null;
        abortDrag({ restoreOrigin: true, rearmPatrol: false });
        interruptPatrol({ settlePose: true, rearm: false });
        stopNaiwaThunderLaugh();
      } else {
        m.lastFrameTs = null;
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [abortDrag, interruptPatrol]);

  // Stop Thunder Laugh immediately when focus starts, sound mutes, quiet style activates, or unmount
  useEffect(() => {
    if (focusRunning || !prefs.pet_sound_enabled || prefs.pet_style === 'quiet') {
      stopNaiwaThunderLaugh();
    }
  }, [focusRunning, prefs.pet_sound_enabled, prefs.pet_style]);

  useEffect(() => {
    return () => {
      abortDrag({ restoreOrigin: false, rearmPatrol: false });
      stopNaiwaThunderLaugh();
      if (scalePersistTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(scalePersistTimerRef.current);
        scalePersistTimerRef.current = null;
      }
    };
  }, [abortDrag]);

  // Reflect focusRunning transitions immediately
  useEffect(() => {
    if (focusRunning) {
      interruptPatrol({ settlePose: false, rearm: false });
    }
    dispatch({ type: 'SYNC_FOCUS', focusRunning });
  }, [focusRunning, interruptPatrol]);

  // External preference sync / rollback for pet_idle_action (no-op when already in sync)
  const normalizedIdlePref = normalizePetIdleActionPreference(prefs.pet_idle_action);
  useEffect(() => {
    dispatch({
      type: 'SYNC_IDLE_PREF',
      preference: normalizedIdlePref,
      focusRunning: focusRunningRef.current,
    });
  }, [normalizedIdlePref]);

  // Ambient random idle rotation: only while truly idle, visible, non-focus, menu closed, not dragging
  useEffect(() => {
    if (
      state.idlePreference !== 'random' ||
      !isDocumentVisible ||
      focusRunning ||
      menuOpen ||
      reducedMotion ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (motionRef.current.dragging || stateRef.current.animState !== 'idle-performance') return;
      dispatch({
        type: 'CYCLE_RANDOM_IDLE',
        focusRunning: focusRunningRef.current,
      });
    }, 22000);
    return () => window.clearInterval(timer);
  }, [
    state.idlePreference,
    isDocumentVisible,
    focusRunning,
    menuOpen,
    reducedMotion,
  ]);

  // Settle gaze pose cleanly whenever gaze conditions turn off (menuOpen, quiet style, focus, hidden)
  useEffect(() => {
    if (
      prefs.pet_style !== 'lively' ||
      focusRunning ||
      reducedMotion ||
      isMobile ||
      !isDocumentVisible ||
      menuOpen
    ) {
      motionRef.current.gazeAngleRad = null;
      motionRef.current.gazeSector = null;
      if (stateRef.current.animState === 'look') {
        dispatch({ type: 'SETTLE_ANIM', focusRunning });
      }
    }
  }, [prefs.pet_style, focusRunning, reducedMotion, isMobile, isDocumentVisible, menuOpen]);

  // Subscribe cleanly to studyPetBus (preserving patrol rearming & poem tracking)
  useEffect(() => {
    const unsubscribe = subscribePetEvent((event) => {
      if (event.type === 'pet:poem') {
        lastPetPoemIdRef.current = event.poem.id;
      }
      if (event.type !== 'study:typing') {
        interruptPatrol({ settlePose: true, rearm: true });
      }
      if (
        event.type === 'quiz:correct' ||
        event.type === 'warmup:correct' ||
        event.type === 'focus:complete' ||
        event.type === 'pet:feed'
      ) {
        triggerBellyMotionImpulse(false);
      }
      dispatch({
        type: 'BUS_EVENT',
        event,
        petStyle: prefsRef.current.pet_style,
        focusRunning: focusRunningRef.current,
        reducedMotion,
        now: Date.now(),
      });
    });
    return unsubscribe;
  }, [interruptPatrol, reducedMotion, triggerBellyMotionImpulse]);

  // Passive pointer tracker feeding smooth rAF gaze interpolation (0 React state updates per move!)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      prefs.pet_style !== 'lively' ||
      focusRunning ||
      reducedMotion ||
      isMobile ||
      !isDocumentVisible ||
      menuOpen
    ) {
      return;
    }

    const handlePointerMove = (e: PointerEvent) => {
      const m = motionRef.current;
      if (m.dragging) return;
      m.pointerClientX = e.clientX;
      m.pointerClientY = e.clientY;
      m.pointerLastMovedMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      m.hasPointer = true;
    };

    const unsubscribeGlobalCursor = getDesktopBridge().onGlobalCursor((pt) => {
      const m = motionRef.current;
      if (m.dragging) return;
      m.pointerClientX = pt.x;
      m.pointerClientY = pt.y;
      m.pointerLastMovedMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      m.hasPointer = true;
    });

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      unsubscribeGlobalCursor();
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [prefs.pet_style, focusRunning, reducedMotion, isMobile, isDocumentVisible, menuOpen]);

  // Centralized patrol scheduler with generation counter
  useEffect(() => {
    const canPatrolNow = () =>
      typeof window !== 'undefined' &&
      prefsRef.current.pet_style === 'lively' &&
      !focusRunningRef.current &&
      !motionRef.current.dragging &&
      !menuOpenRef.current &&
      !isMobileRef.current &&
      !reducedMotion &&
      isDocumentVisible;

    const armPatrol = () => {
      if (!canPatrolNow()) return;
      if (patrolTimerRef.current !== null) {
        window.clearTimeout(patrolTimerRef.current);
        patrolTimerRef.current = null;
      }
      const myGen = patrolGenRef.current;
      const waitMs = 15000 + Math.floor(Math.random() * 10000);
      patrolTimerRef.current = window.setTimeout(() => {
        patrolTimerRef.current = null;
        if (myGen !== patrolGenRef.current || !canPatrolNow()) return;

        const curAnim = stateRef.current.animState;
        if (curAnim !== 'idle' && curAnim !== 'look' && curAnim !== 'idle-performance') {
          armPatrol();
          return;
        }

        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const curDims = scaledDimsRef.current;
        const minX = 16;
        const maxX = Math.max(minX, vw - (curDims.width + 16));
        const startX = posFloatRef.current.x;
        const startY = posFloatRef.current.y;

        // Only patrol gently along the lower viewport zone
        if (startY < vh - (curDims.height + 160)) {
          armPatrol();
          return;
        }

        const roomLeft = startX - minX;
        const roomRight = maxX - startX;
        const distance = 100 + Math.random() * 120;

        let goRight: boolean;
        if (roomRight < 110 && roomLeft >= 110) {
          goRight = false;
        } else if (roomLeft < 110 && roomRight >= 110) {
          goRight = true;
        } else {
          goRight = Math.random() > 0.5;
        }

        const targetX = clampPetDockPositionFloat(
          goRight ? startX + distance : startX - distance,
          startY,
          vw,
          vh,
          curDims.scale,
        ).x;
        const actualDelta = targetX - startX;
        if (Math.abs(actualDelta) < 40) {
          armPatrol();
          return;
        }

        const direction: 'running-right' | 'running-left' =
          actualDelta > 0 ? 'running-right' : 'running-left';
        const durationMs = Math.max(1600, Math.round((Math.abs(actualDelta) / 62) * 1000));

        motionRef.current.patrol = {
          gen: myGen,
          startX,
          startY,
          deltaX: actualDelta,
          durationMs,
          startedAt: typeof performance !== 'undefined' ? performance.now() : Date.now(),
          direction,
        };
        dispatch({ type: 'START_PATROL', direction });
      }, waitMs);
    };

    armPatrolTimerRef.current = armPatrol;

    if (canPatrolNow()) {
      armPatrol();
    } else {
      interruptPatrol({ settlePose: true, rearm: false });
    }

    return () => {
      armPatrolTimerRef.current = () => undefined;
      interruptPatrol({ settlePose: true, rearm: false });
    };
  }, [
    prefs.pet_style,
    focusRunning,
    menuOpen,
    isMobile,
    reducedMotion,
    isDocumentVisible,
    interruptPatrol,
  ]);

  // Unified visibility-aware 60fps requestAnimationFrame physics + sprite + crossfade + gaze loop
  useEffect(() => {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') {
      return;
    }

    if (reducedMotion || !isDocumentVisible) {
      motionRef.current.lastFrameTs = null;
      if (reducedMotion) {
        if (bodyRef.current) {
          bodyRef.current.style.transform = 'none';
        }
        if (shadowRef.current) {
          shadowRef.current.style.transform = 'translate3d(-50%, 0, 0)';
          shadowRef.current.style.opacity = '0.82';
        }
        if (prevSpriteRef.current) {
          prevSpriteRef.current.style.opacity = '0';
        }
        if (currentSpriteRef.current) {
          currentSpriteRef.current.style.opacity = '1';
        }
      }
      return;
    }

    let rafId: number | null = null;
    let alive = true;

    const tick = (ts: number) => {
      if (!alive) return;
      const m = motionRef.current;
      const rawDt = m.lastFrameTs === null ? 0.016 : (ts - m.lastFrameTs) / 1000;
      const dt = Math.min(MAX_PHYSICS_DT_SEC, Math.max(0, rawDt));
      m.lastFrameTs = ts;

      const curState = stateRef.current;
      const currentAnim = curState.animState;
      const curDims = scaledDimsRef.current;

      // 1. Detect animState / animToken transition -> initiate 85ms two-layer crossfade
      if (
        currentAnim !== m.spriteAnimState ||
        curState.animToken !== m.lastRenderedAnimToken
      ) {
        if (prevSpriteRef.current) {
          prevSpriteRef.current.style.backgroundPosition = `${-m.lastPaintedCol * curDims.width}px ${-m.lastPaintedRow * curDims.height}px`;
          prevSpriteRef.current.style.opacity = '1';
        }
        if (currentSpriteRef.current) {
          currentSpriteRef.current.style.opacity = '0';
        }
        m.spriteAnimState = currentAnim;
        m.lastRenderedAnimToken = curState.animToken;
        m.spriteCol = 0;
        m.spriteColElapsedMs = 0;
        m.crossfadeRemainingMs = CROSSFADE_DURATION_MS;
      }

      if (m.crossfadeRemainingMs > 0) {
        m.crossfadeRemainingMs = Math.max(0, m.crossfadeRemainingMs - dt * 1000);
        const progress = 1 - m.crossfadeRemainingMs / CROSSFADE_DURATION_MS;
        if (prevSpriteRef.current) {
          prevSpriteRef.current.style.opacity = (1 - progress).toFixed(3);
        }
        if (currentSpriteRef.current) {
          currentSpriteRef.current.style.opacity = progress.toFixed(3);
        }
      }

      // 1b. Unified single-clock vsync drag tracking + corner rubber-band settle (0 DOM writes in pointermove!)
      if (m.dragging && !isMobileRef.current) {
        const soft = computeSoftCornerDragPosition(
          m.dragTargetX,
          m.dragTargetY,
          viewportRef.current.w,
          viewportRef.current.h,
          curDims.scale,
        );
        const prevX = posFloatRef.current.x;
        const prevY = posFloatRef.current.y;
        const trackAlpha = dt > 0 ? 1 - Math.exp(-dt / DRAG_TRACK_TAU_SEC) : 1;
        const nextX = prevX + (soft.x - prevX) * trackAlpha;
        const nextY = prevY + (soft.y - prevY) * trackAlpha;
        posFloatRef.current = { x: nextX, y: nextY };

        // Derive drag velocity strictly from rendered clamped/soft delta -> zero tilt spikes at corners!
        if (dt > 0.001) {
          const renderedVx = Math.max(
            -DRAG_MAX_RENDERED_VX,
            Math.min(DRAG_MAX_RENDERED_VX, (nextX - prevX) / dt),
          );
          m.dragVx = m.dragVx * 0.58 + renderedVx * 0.42;
        }
        if (stageRef.current && !isMobileRef.current) {
          stageRef.current.style.transform = `translate3d(${nextX.toFixed(2)}px, ${nextY.toFixed(2)}px, 0)`;
        }
      } else if (m.dragSettleActive && !isMobileRef.current) {
        const sx = stepSpringAxis(
          posFloatRef.current.x,
          m.dragSettleVx,
          m.dragSettleTargetX,
          dt,
          340,
          30,
          1,
        );
        const sy = stepSpringAxis(
          posFloatRef.current.y,
          m.dragSettleVy,
          m.dragSettleTargetY,
          dt,
          340,
          30,
          1,
        );
        m.dragSettleVx = sx.velocity;
        m.dragSettleVy = sy.velocity;
        const settledX = Math.abs(sx.value - m.dragSettleTargetX) < 0.25 && Math.abs(sx.velocity) < 1;
        const settledY = Math.abs(sy.value - m.dragSettleTargetY) < 0.25 && Math.abs(sy.velocity) < 1;
        const nextX = settledX ? m.dragSettleTargetX : sx.value;
        const nextY = settledY ? m.dragSettleTargetY : sy.value;
        posFloatRef.current = { x: nextX, y: nextY };
        if (stageRef.current && !isMobileRef.current) {
          stageRef.current.style.transform = `translate3d(${nextX.toFixed(2)}px, ${nextY.toFixed(2)}px, 0)`;
        }
        if (settledX && settledY) {
          m.dragSettleActive = false;
          m.dragSettleVx = 0;
          m.dragSettleVy = 0;
          const settledFinal = { x: Math.round(nextX), y: Math.round(nextY) };
          posFloatRef.current = settledFinal;
          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${settledFinal.x}px, ${settledFinal.y}px, 0)`;
          }
          setPos(settledFinal);
          reconcilePendingDockSync();
        }
      }

      // 2. Fractional 60fps patrol with distance-locked gait cadence (~66px/cycle)
      if (m.patrol) {
        if (m.patrol.gen !== patrolGenRef.current) {
          m.patrol = null;
        } else {
          const t = Math.min(1, Math.max(0, (ts - m.patrol.startedAt) / m.patrol.durationMs));
          const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
          const nextX = m.patrol.startX + m.patrol.deltaX * eased;
          posFloatRef.current = { x: nextX, y: m.patrol.startY };

          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${nextX.toFixed(2)}px, ${m.patrol.startY.toFixed(2)}px, 0)`;
          }

          const traveledPx = Math.abs(m.patrol.deltaX * eased);
          m.spriteCol = Math.floor((traveledPx / PATROL_GAIT_CYCLE_PX) * 8) % 8;

          if (t >= 1) {
            const finalPos = clampPetDockPosition(
              nextX,
              m.patrol.startY,
              viewportRef.current.w,
              viewportRef.current.h,
              curDims.scale,
            );
            posFloatRef.current = finalPos;
            m.patrol = null;
            if (stageRef.current && !isMobileRef.current) {
              stageRef.current.style.transform = `translate3d(${finalPos.x}px, ${finalPos.y}px, 0)`;
            }
            setPos(finalPos);
            reconcilePendingDockSync();
            dispatch({ type: 'SETTLE_ANIM', focusRunning: focusRunningRef.current });
            armPatrolTimerRef.current();
          }
        }
      }

      // 3. Idle-performance clock: uncapped monotonic timebase matching CSS prop animations
      // (capped `dt` is reserved exclusively for spring physics so dropped frames never drift props!)
      const isIdlePerf =
        currentAnim === 'idle-performance' && curState.idleActionId !== null;
      if (isIdlePerf) {
        const restartedPerformance =
          !m.wasIdlePerformance ||
          curState.idleActionToken !== m.lastIdleActionToken ||
          curState.idleActionId !== m.lastIdleActionId ||
          curState.animToken !== m.lastIdleAnimToken;

        if (restartedPerformance || !m.hasStartedIdlePerfOnce) {
          const isInitialPersistedMount =
            !m.hasStartedIdlePerfOnce &&
            curState.idleActionToken === 0 &&
            curState.animToken === 0;
          const startElapsedMs = isInitialPersistedMount ? NAIWA_IDLE_ENTRANCE_MS : 0;
          m.idleEntranceHeight =
            curState.idleActionToken !== m.lastIdleActionToken
              ? curState.idlePreference === 'random'
                ? 22
                : 40
              : 20;
          m.idlePerfOriginTs = ts - startElapsedMs;
          m.idlePerfElapsedMs = startElapsedMs;
          m.idlePerfPausedAtElapsedMs = null;
          m.hasStartedIdlePerfOnce = true;
          m.lastIdleActionToken = curState.idleActionToken;
          m.lastIdleActionId = curState.idleActionId;
          m.lastIdleAnimToken = curState.animToken;
        } else if (m.idlePerfOriginTs === null) {
          // Resuming from visibility pause: restore exact monotonic phase matching paused CSS props
          const resumedElapsed = m.idlePerfPausedAtElapsedMs ?? m.idlePerfElapsedMs;
          m.idlePerfOriginTs = ts - resumedElapsed;
          m.idlePerfPausedAtElapsedMs = null;
          m.idlePerfElapsedMs = resumedElapsed;
        } else {
          m.idlePerfElapsedMs = Math.max(0, ts - m.idlePerfOriginTs);
        }
        m.wasIdlePerformance = true;
      } else {
        m.wasIdlePerformance = false;
        m.idlePerfOriginTs = null;
        m.idlePerfPausedAtElapsedMs = null;
      }

      // Discrete spritesheet frame stepping (non-patrol, non-look, non-idle-performance)
      if (currentAnim !== 'look' && currentAnim !== 'idle-performance' && !m.patrol) {
        const spec = NAIWA_ROW_TIMINGS[currentAnim];
        m.spriteColElapsedMs += dt * 1000;
        let dur = spec.frameDurations[m.spriteCol % spec.frameDurations.length] ?? 160;
        while (m.spriteColElapsedMs >= dur) {
          m.spriteColElapsedMs -= dur;
          m.spriteCol = (m.spriteCol + 1) % spec.frameDurations.length;
          dur = spec.frameDurations[m.spriteCol] ?? 160;
        }
      }

      // 4. Smooth shortest-angle gaze tracking + 3° sector hysteresis (desktop lively idle)
      if (
        !isMobileRef.current &&
        prefsRef.current.pet_style === 'lively' &&
        !focusRunningRef.current &&
        !m.dragging &&
        !menuOpenRef.current &&
        !m.patrol &&
        (currentAnim === 'idle' || currentAnim === 'look')
      ) {
        const pointerFresh = m.hasPointer && ts - m.pointerLastMovedMs < LOOK_SETTLE_MS;
        if (pointerFresh) {
          const centerX = posFloatRef.current.x + curDims.width / 2;
          const centerY = posFloatRef.current.y + curDims.height / 2;
          const dx = m.pointerClientX - centerX;
          const dy = m.pointerClientY - centerY;
          const dist = Math.hypot(dx, dy);

          if (dist >= LOOK_DEADZONE_PX && dist <= LOOK_MAX_RANGE_PX) {
            const targetAngle = Math.atan2(dy, dx);
            m.gazeAngleRad =
              m.gazeAngleRad === null
                ? targetAngle
                : smoothShortestAngle(m.gazeAngleRad, targetAngle, dt, LOOK_SMOOTH_TAU_SEC);
            const look = computeHysteresisLookFrame(
              m.gazeAngleRad,
              m.gazeSector,
              LOOK_HYSTERESIS_DEG,
            );
            m.gazeSector = look.sector;
            if (
              currentAnim !== 'look' ||
              curState.lookFrame.row !== look.row ||
              curState.lookFrame.col !== look.col
            ) {
              dispatch({ type: 'SET_LOOK', frame: { row: look.row, col: look.col } });
            }
          } else if (currentAnim === 'look') {
            m.gazeAngleRad = null;
            m.gazeSector = null;
            dispatch({ type: 'SETTLE_ANIM', focusRunning: false });
          }
        } else if (currentAnim === 'look') {
          m.gazeAngleRad = null;
          m.gazeSector = null;
          dispatch({ type: 'SETTLE_ANIM', focusRunning: false });
        }
      }

      // 5. Paint discrete integer backgroundPosition onto sprite layers (0 inter-cell bleed)
      let row: number;
      let col: number;
      let idleBodyPose = NEUTRAL_IDLE_BODY_POSE;
      if (currentAnim === 'look') {
        row = curState.lookFrame.row;
        col = curState.lookFrame.col;
      } else if (currentAnim === 'idle-performance' && curState.idleActionId) {
        const playback = resolveNaiwaIdlePlayback(
          curState.idleActionId,
          m.idlePerfElapsedMs,
          { entranceHeightPx: m.idleEntranceHeight },
        );
        row = playback.row;
        col = playback.col;
        idleBodyPose = playback.pose;
      } else {
        const spec =
          NAIWA_ROW_TIMINGS[
            currentAnim === 'idle-performance' ? 'idle' : currentAnim
          ];
        row = spec.row;
        col = m.spriteCol % spec.frameDurations.length;
      }
      m.idlePose = idleBodyPose;

      if (
        row !== m.lastPaintedRow ||
        col !== m.lastPaintedCol ||
        curDims.width !== m.lastPaintedW ||
        curDims.height !== m.lastPaintedH
      ) {
        m.lastPaintedRow = row;
        m.lastPaintedCol = col;
        m.lastPaintedW = curDims.width;
        m.lastPaintedH = curDims.height;
        if (currentSpriteRef.current) {
          currentSpriteRef.current.style.backgroundPosition = `${-col * curDims.width}px ${-row * curDims.height}px`;
        }
        if (petButtonRef.current) {
          petButtonRef.current.setAttribute('data-naiwa-row', String(row));
          petButtonRef.current.setAttribute('data-naiwa-col', String(col));
        }
        if (mobileAvatarSpriteRef.current) {
          mobileAvatarSpriteRef.current.style.backgroundPosition = `${-col * 56}px ${-row * 61}px`;
        }
        if (mobileSheetSpriteRef.current) {
          mobileSheetSpriteRef.current.style.backgroundPosition = `${-col * 84}px ${-row * 91}px`;
        }
      }

      // 6. Foot-anchored spring body, idle breathing, hover lift, belly squash/rebound, drag tilt & ground shadow
      if (!isMobileRef.current) {
        m.breathElapsed += dt;

        if (m.bellySquashRemaining > 0) {
          m.bellySquashRemaining -= dt;
          if (m.bellySquashRemaining <= 0) {
            m.bellySquashRemaining = 0;
            // Joyful rebound impulse swinging cleanly through (~0.95, 1.06)
            m.scaleXVel -= 2.4;
            m.scaleYVel += 2.8;
            m.offsetYVel -= 125;
          }
        }

        let targetSX = 1;
        let targetSY = 1;
        let targetY = 0;
        let targetTilt = 0;

        if (m.dragging) {
          targetSX = 1.04;
          targetSY = 1.04;
          targetY = -4;
          targetTilt = computeDragTiltDeg(m.dragVx);
        } else if (m.bellySquashRemaining > 0) {
          targetSX = 1.09;
          targetSY = 0.90;
          targetY = 2;
        } else if (m.hovered) {
          targetSX = 0.985;
          targetSY = 1.02;
          targetY = -2.5;
        }

        const sxStep = stepSpringAxis(m.scaleX, m.scaleXVel, targetSX, dt);
        m.scaleX = sxStep.value;
        m.scaleXVel = sxStep.velocity;

        const syStep = stepSpringAxis(m.scaleY, m.scaleYVel, targetSY, dt);
        m.scaleY = syStep.value;
        m.scaleYVel = syStep.velocity;

        const yStep = stepSpringAxis(m.offsetY, m.offsetYVel, targetY, dt);
        m.offsetY = yStep.value;
        m.offsetYVel = yStep.velocity;

        const tiltStep = stepSpringAxis(m.tiltDeg, m.tiltVel, targetTilt, dt);
        m.tiltDeg = tiltStep.value;
        m.tiltVel = tiltStep.velocity;

        // Smooth 2.8s sinusoidal idle breathing (±1.5px float, ±0.8% squash-stretch)
        const breathFactor = m.dragging || isIdlePerf ? 0 : 1;
        const breathPhase = (m.breathElapsed * Math.PI * 2) / BREATH_PERIOD_SEC;
        const breathSin = Math.sin(breathPhase);
        const breathY = breathSin * -1.5 * breathFactor;
        const breathSX = breathSin * 0.008 * breathFactor;
        const breathSY = -breathSin * 0.008 * breathFactor;

        // Subtle synchronized walk bounce while patrolling
        const walkHopY = m.patrol
          ? -Math.abs(Math.sin(((m.spriteCol % 4) / 4) * Math.PI)) * 2.2
          : 0;

        // Playful ±4° belly-laugh wiggle synchronized with Row 4 hands-on-belly laugh
        let wiggleDeg = 0;
        if (m.laughWiggleElapsed >= 0) {
          m.laughWiggleElapsed += dt;
          if (m.laughWiggleElapsed < 2.2 && currentAnim === 'jumping') {
            wiggleDeg =
              Math.sin(m.laughWiggleElapsed * 20) * 4 * Math.exp(-m.laughWiggleElapsed * 1.25);
          } else {
            m.laughWiggleElapsed = -1;
          }
        }

        const applyIdleOverlay = isIdlePerf && !m.dragging;
        const clampedIdleExcursion = applyIdleOverlay
          ? clampIdleBodyExcursion({
              scaledOffsetX: idleBodyPose.offsetX * curDims.scale,
              scaledOffsetY: idleBodyPose.offsetY * curDims.scale,
              rotateDeg: idleBodyPose.rotateDeg,
              posX: posFloatRef.current.x,
              posY: posFloatRef.current.y,
              width: curDims.width,
              height: curDims.height,
              vw: viewportRef.current.w,
              vh: viewportRef.current.h,
            })
          : { offsetX: 0, offsetY: 0 };
        const scaledIdleX = clampedIdleExcursion.offsetX;
        const scaledIdleY = clampedIdleExcursion.offsetY;
        const finalX = scaledIdleX;
        const finalY = m.offsetY + breathY + walkHopY + scaledIdleY;
        const finalSX = (m.scaleX + breathSX) * (applyIdleOverlay ? idleBodyPose.scaleX : 1);
        const finalSY = (m.scaleY + breathSY) * (applyIdleOverlay ? idleBodyPose.scaleY : 1);
        const finalTilt =
          m.tiltDeg + wiggleDeg + (applyIdleOverlay ? idleBodyPose.rotateDeg : 0);

        if (bodyRef.current) {
          bodyRef.current.style.transform = `translate3d(${finalX.toFixed(2)}px, ${finalY.toFixed(2)}px, 0) rotate(${finalTilt.toFixed(2)}deg) scale(${finalSX.toFixed(4)}, ${finalSY.toFixed(4)})`;
        }

        if (shadowRef.current) {
          const rawShadowY =
            applyIdleOverlay && curState.idleActionId === 'gravity-off'
              ? finalY - scaledIdleY
              : finalY;
          const lift = Math.max(-14, Math.min(6, rawShadowY));
          const shScaleX = Math.max(
            0.68,
            Math.min(1.18, (1 + lift * 0.022) * (0.65 + 0.35 * finalSX)),
          );
          const shScaleY = Math.max(0.68, Math.min(1.15, 1 + lift * 0.022));
          const shOpacity = Math.max(0.38, Math.min(0.95, 0.85 + lift * 0.032));
          shadowRef.current.style.transform = `translate3d(-50%, 0, 0) scale(${shScaleX.toFixed(3)}, ${shScaleY.toFixed(3)})`;
          shadowRef.current.style.opacity = shOpacity.toFixed(3);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      alive = false;
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      const m = motionRef.current;
      if (m.wasIdlePerformance && m.idlePerfOriginTs !== null) {
        const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        m.idlePerfElapsedMs = Math.max(0, nowTs - m.idlePerfOriginTs);
        m.idlePerfPausedAtElapsedMs = m.idlePerfElapsedMs;
        m.idlePerfOriginTs = null;
      }
      m.lastFrameTs = null;
    };
  }, [reducedMotion, isDocumentVisible, reconcilePendingDockSync]);

  // Auto-settle transient animations back to idle/review (decoupled from global `seq` via `animToken`)
  useEffect(() => {
    if (state.animHoldMs === null || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'SETTLE_ANIM', focusRunning });
    }, state.animHoldMs);
    return () => window.clearTimeout(timer);
  }, [state.animState, state.animHoldMs, state.animToken, focusRunning]);

  // Auto-dismiss transient speech bubbles — pause reminder expiry while desktop menu hides bubble!
  const reminderSuppressedByMenu =
    !isMobile && menuOpen && state.bubble?.tone === 'reminder';

  useEffect(() => {
    if (
      !state.bubble ||
      state.bubbleHoldMs === null ||
      reminderSuppressedByMenu ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      dispatch({ type: 'DISMISS_BUBBLE' });
    }, state.bubbleHoldMs);
    return () => window.clearTimeout(timer);
  }, [state.bubble, state.bubbleHoldMs, reminderSuppressedByMenu]);

  // Auto-clear floating +XP micro-badge after rise animation completes
  useEffect(() => {
    if (!state.xpBadge || typeof window === 'undefined') return;
    const badgeId = state.xpBadge.id;
    const timer = window.setTimeout(() => {
      dispatch({ type: 'CLEAR_XP_BADGE', id: badgeId });
    }, 1550);
    return () => window.clearTimeout(timer);
  }, [state.xpBadge]);

  // Close popover on Escape, outside pointerdown, or Electron window blur (clicking another desktop app)
  useEffect(() => {
    if (!menuOpen || typeof document === 'undefined') return;
    if (isElectronDesktop()) {
      getDesktopBridge().focusWindow();
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const inStage = stageRef.current?.contains(target) ?? false;
      const inMobileSheet = mobileSheetRef.current?.contains(target) ?? false;
      if (!inStage && !inMobileSheet) {
        setMenuOpen(false);
      }
    };
    const handleWindowBlur = () => {
      if (isElectronDesktop()) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [menuOpen]);

  // Belly pat handler: spring squash/rebound + laugh wiggle + authentic Thunder Laugh + debounced API
  const triggerBellyPat = useCallback(() => {
    interruptPatrol({ settlePose: false, rearm: true });
    triggerBellyMotionImpulse(true);

    const playedLaugh = playNaiwaThunderLaugh({
      enabled: prefsRef.current.pet_sound_enabled,
      quietStyle: prefsRef.current.pet_style === 'quiet',
      focusRunning: focusRunningRef.current,
      hidden: typeof document !== 'undefined' && document.visibilityState === 'hidden',
    });
    if (!playedLaugh) {
      playQuietCraftFeedback('tap');
    }

    dispatch({ type: 'BELLY_PAT', focusRunning: focusRunningRef.current });

    const now = Date.now();
    if (now - lastPatApiRef.current >= PAT_API_DEBOUNCE_MS) {
      lastPatApiRef.current = now;
      void motivationApi
        .recordEvent({ event_type: 'pet_pat' })
        .then((resp) => {
          const merged = mergeDashboardWithEvent(dashboardRef.current, resp);
          if (merged) {
            onDashboardUpdated(merged);
            emitMotivationDashboardChanged(merged);
          }
          if (resp.xp_delta > 0) {
            dispatch({ type: 'SHOW_XP_BADGE', label: `+${resp.xp_delta} XP` });
          }
        })
        .catch(() => undefined);
    }
  }, [interruptPatrol, onDashboardUpdated, triggerBellyMotionImpulse]);

  // Fluid single-clock vsync pointer drag + click-without-drag belly pat + clean cancel restore
  const handlePetPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || isMobile) return;
      // Reject non-primary pointers (secondary touch/pen) and preserve existing drag ownership
      if (e.isPrimary === false) return;
      if (dragRef.current && !dragRef.current.committed) return;

      // Dismiss any open popover on pointerdown (NOT inside pointermove!) so drag stays 0-state-update
      if (menuOpenRef.current) {
        setMenuOpen(false);
      }

      interruptPatrol({ settlePose: true, rearm: false });
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore in synthetic pointer environments
      }
      const m = motionRef.current;
      m.dragSettleActive = false;
      m.dragTargetX = posFloatRef.current.x;
      m.dragTargetY = posFloatRef.current.y;
      m.dragVx = 0;
      onDraggingChangeRef.current?.(true);

      dragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: posFloatRef.current.x,
        originY: posFloatRef.current.y,
        moved: false,
        committed: false,
      };
    },
    [interruptPatrol, isMobile],
  );

  // ZERO DOM transform writes and ZERO React setState churn inside pointermove!
  // All visual transforms are composited together inside the single unified rAF tick.
  const handlePetPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const m = motionRef.current;
      if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
        drag.moved = true;
        m.dragging = true;
        m.dragSettleActive = false;
        m.gazeAngleRad = null;
        m.gazeSector = null;
        stageRef.current?.setAttribute('data-dragging', 'true');
      }
      if (drag.moved) {
        m.dragTargetX = drag.originX + dx;
        m.dragTargetY = drag.originY + dy;

        // Under prefers-reduced-motion the continuous 60fps loop is paused, so coalesce a single rAF frame
        if (
          reducedMotionRef.current &&
          reducedDragRafRef.current === null &&
          typeof requestAnimationFrame === 'function'
        ) {
          reducedDragRafRef.current = requestAnimationFrame(() => {
            reducedDragRafRef.current = null;
            if (!motionRef.current.dragging || isMobileRef.current) return;
            const clamped = clampPetDockPositionFloat(
              motionRef.current.dragTargetX,
              motionRef.current.dragTargetY,
              viewportRef.current.w,
              viewportRef.current.h,
              scaleRef.current,
            );
            posFloatRef.current = clamped;
            if (stageRef.current && !isMobileRef.current) {
              stageRef.current.style.transform = `translate3d(${clamped.x.toFixed(2)}px, ${clamped.y.toFixed(2)}px, 0)`;
            }
          });
        }
      }
    },
    [],
  );

  const finishDragOrClick = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== e.pointerId || drag.committed) return;
      drag.committed = true;
      dragRef.current = null;

      if (reducedDragRafRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(reducedDragRafRef.current);
        reducedDragRafRef.current = null;
      }

      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      const m = motionRef.current;
      m.dragging = false;
      m.dragVx = 0;
      onDraggingChangeRef.current?.(false);
      stageRef.current?.removeAttribute('data-dragging');

      // Promote single-hop threshold-crossing release (pointerdown -> pointerup without pointermove) to drag
      if (
        !cancelled &&
        !drag.moved &&
        Number.isFinite(e.clientX) &&
        Number.isFinite(e.clientY) &&
        Math.hypot(e.clientX - drag.startClientX, e.clientY - drag.startClientY) >=
          DRAG_THRESHOLD_PX
      ) {
        drag.moved = true;
      }

      if (drag.moved) {
        suppressNextClickRef.current = true;
        if (typeof window !== 'undefined') {
          window.setTimeout(() => {
            suppressNextClickRef.current = false;
          }, 0);
        }

        if (cancelled) {
          // Cleanly restore previous dock position on pointercancel / lost capture
          m.dragSettleActive = false;
          const restored = clampPetDockPosition(
            drag.originX,
            drag.originY,
            viewportRef.current.w,
            viewportRef.current.h,
            scaleRef.current,
          );
          posFloatRef.current = restored;
          setPos(restored);
          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${restored.x}px, ${restored.y}px, 0)`;
          }
          reconcilePendingDockSync();
          armPatrolTimerRef.current();
          return;
        }

        // Compute final target from the release event's clientX/clientY + original pointer offset
        const resolvedRelease = resolveDragReleasePosition({
          originX: drag.originX,
          originY: drag.originY,
          startClientX: drag.startClientX,
          startClientY: drag.startClientY,
          releaseClientX: e.clientX,
          releaseClientY: e.clientY,
          fallbackTargetX: m.dragTargetX,
          fallbackTargetY: m.dragTargetY,
          vw: viewportRef.current.w,
          vh: viewportRef.current.h,
          petScale: scaleRef.current,
        });
        m.dragTargetX = resolvedRelease.rawX;
        m.dragTargetY = resolvedRelease.rawY;
        const finalPos = { x: resolvedRelease.x, y: resolvedRelease.y };

        const distToStrictBounds = Math.hypot(
          posFloatRef.current.x - finalPos.x,
          posFloatRef.current.y - finalPos.y,
        );
        if (!reducedMotionRef.current && distToStrictBounds > 0.5) {
          // Gently spring back inside strict viewport bounds after corner rubber-band cushion
          m.dragSettleActive = true;
          m.dragSettleTargetX = finalPos.x;
          m.dragSettleTargetY = finalPos.y;
          m.dragSettleVx = 0;
          m.dragSettleVy = 0;
        } else {
          m.dragSettleActive = false;
          posFloatRef.current = finalPos;
          if (stageRef.current && !isMobileRef.current) {
            stageRef.current.style.transform = `translate3d(${finalPos.x}px, ${finalPos.y}px, 0)`;
          }
        }

        // Subtle tactile landing squash on pointer release
        m.scaleXVel += 1.6;
        m.scaleYVel -= 1.8;
        m.offsetYVel += 45;

        setPos(finalPos);
        commitPrefsPatch({
          pet_dock_x: finalPos.x,
          pet_dock_y: finalPos.y,
        });
        armPatrolTimerRef.current();
      } else {
        if (cancelled) {
          suppressNextClickRef.current = false;
        }
        reconcilePendingDockSync();
        // Always rearm patrol on non-moved release / pre-threshold cancellation paths
        armPatrolTimerRef.current();
      }
    },
    [commitPrefsPatch, reconcilePendingDockSync],
  );

  const handleLostPointerCapture = useCallback(
    (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (dragRef.current && dragRef.current.pointerId === e.pointerId && !dragRef.current.committed) {
        finishDragOrClick(e, true);
      }
    },
    [finishDragOrClick],
  );

  const handlePetClick = useCallback(() => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    triggerBellyPat();
  }, [triggerBellyPat]);

  const handleContextMenu = useCallback((e: ReactMouseEvent) => {
    e.preventDefault();
    playQuietCraftFeedback('tap');
    setMenuOpen((prev) => !prev);
  }, []);

  // Action menu callbacks
  const handleNextPoem = useCallback(() => {
    if (busyAction === 'poem') return;
    playQuietCraftFeedback('tap');
    setBusyAction('poem');
    setMenuOpen(false);
    const excludeId = lastPetPoemIdRef.current ?? dashboardRef.current?.poem?.id;
    void motivationApi
      .nextPoem({ exclude_id: excludeId })
      .then((res) => {
        if (res?.poem) {
          lastPetPoemIdRef.current = res.poem.id;
          emitPetEvent({ type: 'pet:poem', poem: res.poem });
        }
      })
      .catch(() => {
        let fallback = FALLBACK_POEMS[localPoemIdxRef.current % FALLBACK_POEMS.length];
        localPoemIdxRef.current += 1;
        if (fallback.id === lastPetPoemIdRef.current && FALLBACK_POEMS.length > 1) {
          fallback = FALLBACK_POEMS[localPoemIdxRef.current % FALLBACK_POEMS.length];
          localPoemIdxRef.current += 1;
        }
        lastPetPoemIdRef.current = fallback.id;
        emitPetEvent({ type: 'pet:poem', poem: fallback });
      })
      .finally(() => {
        setBusyAction(null);
      });
  }, [busyAction]);

  const handleStartQuickFocus = useCallback(
    (minutes: number) => {
      playQuietCraftFeedback('tap');
      setMenuOpen(false);
      onStartQuickFocus(minutes);
    },
    [onStartQuickFocus],
  );

  const handleFeedSnack = useCallback(() => {
    if (busyAction === 'feed') return;
    playQuietCraftFeedback('tap');
    setBusyAction('feed');
    setMenuOpen(false);

    const curSnacks = dashboardRef.current?.pet_snacks ?? -1;
    const nowMs = Date.now();
    const pending = pendingFeedSourceRef.current;
    const feedSourceId =
      pending && pending.snacks === curSnacks && nowMs - pending.ts < 30_000
        ? pending.id
        : `feed:${newUuid7()}`;
    pendingFeedSourceRef.current = { id: feedSourceId, snacks: curSnacks, ts: nowMs };

    void motivationApi
      .recordEvent({ event_type: 'pet_feed', source_id: feedSourceId })
      .then((resp) => {
        pendingFeedSourceRef.current = null;
        const merged = mergeDashboardWithEvent(dashboardRef.current, resp);
        if (merged) {
          onDashboardUpdated(merged);
          emitMotivationDashboardChanged(merged);
        }
        if (resp.ok) {
          triggerBellyMotionImpulse(false);
          dispatch({
            type: 'FEED_SUCCESS',
            moodDelta: resp.mood_delta,
            xpDelta: resp.xp_delta,
            snacksDelta: resp.snacks_delta,
            message: resp.message,
          });
        } else {
          dispatch({
            type: 'SHOW_BUBBLE',
            text: resp.message || '零食吃光啦，完成 1 次专注或热身即可补充！',
            tone: 'default',
            durationMs: 4000,
          });
        }
      })
      .catch(() => {
        // NEVER celebrate on failed feed!
        dispatch({
          type: 'SHOW_BUBBLE',
          text: '投喂失败，请稍后重试',
          tone: 'default',
          durationMs: 3600,
        });
      })
      .finally(() => {
        setBusyAction(null);
      });
  }, [busyAction, onDashboardUpdated, triggerBellyMotionImpulse]);

  const handleToggleSound = useCallback(() => {
    const nextSound = !prefsRef.current.pet_sound_enabled;
    if (!nextSound) {
      stopNaiwaThunderLaugh();
      playQuietCraftFeedback('tap');
    } else {
      playQuietCraftFeedback('tap');
    }
    commitPrefsPatch(
      { pet_sound_enabled: nextSound },
      '保存雷霆笑声偏好失败，已恢复原设置',
    );
    onNotify(
      nextSound
        ? '已开启奶蛙专属雷霆笑声（专注、静默模式或切离页面时自动静音）'
        : '已静音奶蛙雷霆笑声，图书馆放心使用',
    );
  }, [commitPrefsPatch, onNotify]);

  const handleToggleStyle = useCallback(() => {
    playQuietCraftFeedback('tap');
    const nextStyle: PetStyleMode = prefsRef.current.pet_style === 'lively' ? 'quiet' : 'lively';
    if (nextStyle === 'quiet') {
      stopNaiwaThunderLaugh();
    }
    commitPrefsPatch(
      { pet_style: nextStyle },
      '切换桌宠互动风格失败，已恢复原设置',
    );
    onNotify(
      nextStyle === 'quiet'
        ? '已切换为「静默陪读」：奶娃将在角落安静陪伴'
        : '已切换为「活力互动」：开启眼神追随与轻巡逻',
    );
    setMenuOpen(false);
  }, [commitPrefsPatch, onNotify]);

  const handleSelectIdleAction = useCallback(
    (preference: PetIdleActionPreference) => {
      playQuietCraftFeedback('tap');
      setMenuOpen(false);
      interruptPatrol({ settlePose: false, rearm: true });
      dispatch({
        type: 'SELECT_IDLE_ACTION',
        preference,
        focusRunning: focusRunningRef.current,
      });
      commitPrefsPatch(
        { pet_idle_action: preference },
        '保存待机动作偏好失败，已恢复原设置',
      );
    },
    [commitPrefsPatch, interruptPatrol],
  );

  const handleChangeScale = useCallback(
    (nextScale: number, commitMode: 'live' | 'immediate' = 'immediate') => {
      const clamped = normalizePetScale(nextScale);
      setLiveScale(clamped);
      scaleRef.current = clamped;
      scaledDimsRef.current = getScaledNaiwaDimensions(clamped);

      if (scalePersistTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(scalePersistTimerRef.current);
        scalePersistTimerRef.current = null;
      }

      if (commitMode === 'immediate') {
        playQuietCraftFeedback('tap');
        commitPrefsPatch(
          { pet_scale: clamped },
          '保存桌宠大小失败，已恢复原设置',
        );
        return;
      }

      if (typeof window !== 'undefined') {
        scalePersistTimerRef.current = window.setTimeout(() => {
          scalePersistTimerRef.current = null;
          commitPrefsPatch(
            { pet_scale: clamped },
            '保存桌宠大小失败，已恢复原设置',
          );
        }, SCALE_PERSIST_DEBOUNCE_MS);
      } else {
        commitPrefsPatch(
          { pet_scale: clamped },
          '保存桌宠大小失败，已恢复原设置',
        );
      }
    },
    [commitPrefsPatch],
  );

  const handleCommitScale = useCallback(
    (finalScale: number) => {
      if (scalePersistTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(scalePersistTimerRef.current);
        scalePersistTimerRef.current = null;
        commitPrefsPatch(
          { pet_scale: normalizePetScale(finalScale) },
          '保存桌宠大小失败，已恢复原设置',
        );
      }
    },
    [commitPrefsPatch],
  );

  const handleOpenHeatmap = useCallback(() => {
    playQuietCraftFeedback('tap');
    setMenuOpen(false);
    onOpenHeatmap();
  }, [onOpenHeatmap]);

  const handleOpenSettings = useCallback(() => {
    playQuietCraftFeedback('tap');
    setMenuOpen(false);
    onOpenMotivationSettings();
  }, [onOpenMotivationSettings]);

  const handleHidePet = useCallback(() => {
    playQuietCraftFeedback('tap');
    setMenuOpen(false);
    performHideNaiwaPet(prefsRef.current, onPrefsUpdated, onNotify);
  }, [onNotify, onPrefsUpdated]);

  // Resolve initial / reduced-motion spritesheet row & col via shared helper (live 60fps updates DOM refs directly)
  const resolvedFrame = resolveNaiwaStaticFrame(
    state.animState,
    state.idleActionId,
    state.lookFrame,
    reducedMotion,
    motionRef.current.spriteCol,
  );
  const activeRow = resolvedFrame.row;
  const activeCol = resolvedFrame.col;

  const pendingReminderText =
    menuOpen && state.bubble?.tone === 'reminder' ? state.bubble.text : null;

  // Mobile (< 640px) restrained circular Apple Liquid Glass avatar pill at bottom-[92px] left-3
  if (isMobile) {
    const avatarSpriteStyle = buildNaiwaSpriteStyle({
      row: activeRow,
      col: activeCol,
      width: 56,
      height: 61,
    });
    const sheetSpriteStyle = buildNaiwaSpriteStyle({
      row: activeRow,
      col: activeCol,
      width: 84,
      height: 91,
    });

    return (
      <>
        <div
          ref={stageRef}
          data-naiwa-stage="mobile"
          data-naiwa-theme={theme}
          className="ds-naiwa-stage bottom-[92px] left-3"
        >
          {/* Optional compact floating speech bubble on mobile when closed */}
          {state.bubble && !menuOpen && (
            <div
              role="status"
              aria-live="polite"
              className="ds-naiwa-bubble pointer-events-auto absolute bottom-[54px] left-0 mb-1 w-[228px] max-w-[calc(100vw-88px)] rounded-2xl px-3 py-2 text-[12px] leading-relaxed"
            >
              <div className="flex items-start gap-1.5">
                <p
                  className={
                    state.bubble.tone === 'poem'
                      ? 'flex-1 font-serif text-[12.5px] font-medium text-[var(--color-foreground)]'
                      : 'flex-1 text-[var(--color-foreground)]'
                  }
                >
                  {state.bubble.text}
                </p>
                <button
                  type="button"
                  aria-label="关闭奶娃气泡"
                  onClick={() => dispatch({ type: 'DISMISS_BUBBLE' })}
                  className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
              {state.bubble.subtext && (
                <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                  {state.bubble.subtext}
                </p>
              )}
            </div>
          )}

          {/* Floating +XP badge */}
          {state.xpBadge && (
            <span
              key={state.xpBadge.id}
              data-naiwa-xp="true"
              className="ds-naiwa-xp-float absolute -top-7 left-1/2 rounded-full px-2 py-0.5 text-[11px] whitespace-nowrap"
            >
              {state.xpBadge.label}
            </span>
          )}

          {/* Sleek 44×44px circular Apple Liquid Glass avatar pill */}
          <button
            type="button"
            onClick={() => {
              playQuietCraftFeedback('tap');
              setMenuOpen((prev) => !prev);
            }}
            aria-label="奶娃学习桌宠（点击展开互动卡片）"
            aria-expanded={menuOpen}
            data-naiwa-mobile-pill="true"
            data-naiwa-pet="true"
            data-naiwa-state={state.animState}
            data-naiwa-idle-action={
              state.animState === 'idle-performance' ? state.idleActionId ?? undefined : undefined
            }
            data-naiwa-row={activeRow}
            data-naiwa-col={activeCol}
            className="ds-liquid-glass-pill pointer-events-auto relative flex h-11 w-11 items-start justify-center overflow-hidden rounded-full transition-transform active:scale-95"
          >
            <span
              ref={mobileAvatarSpriteRef}
              aria-hidden="true"
              className="ds-naiwa-sprite mt-[1px] shrink-0"
              style={avatarSpriteStyle}
            />
            {focusRunning && (
              <span
                aria-hidden="true"
                className="absolute right-1 bottom-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900"
              />
            )}
          </button>
        </div>

        {/* Expanded floating Liquid Glass mini-sheet rendered OUTSIDE .ds-naiwa-stage
            so `will-change: transform` on the 44x44 pill never traps `position: fixed`. */}
        {menuOpen && (
          <div
            ref={mobileSheetRef}
            data-naiwa-mobile-sheet="true"
            data-naiwa-theme={theme}
            className="pointer-events-auto fixed right-3 bottom-[144px] left-3 z-[75] mx-auto max-w-[366px]"
          >
            <div className="ds-naiwa-bubble rounded-[22px] p-3">
              <div className="mb-2.5 flex items-center gap-3">
                <button
                  type="button"
                  onClick={triggerBellyPat}
                  aria-label="点击奶娃肚皮互动"
                  data-naiwa-pet="true"
                  data-naiwa-state={state.animState}
                  data-naiwa-idle-action={
                    state.animState === 'idle-performance'
                      ? state.idleActionId ?? undefined
                      : undefined
                  }
                  data-naiwa-row={activeRow}
                  data-naiwa-col={activeCol}
                  className="relative flex h-[92px] w-[86px] shrink-0 items-center justify-center rounded-2xl bg-black/[0.03] transition-transform active:scale-95 dark:bg-white/[0.05]"
                >
                  <span
                    ref={mobileSheetSpriteRef}
                    aria-hidden="true"
                    className="ds-naiwa-sprite"
                    style={sheetSpriteStyle}
                  />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-medium text-[var(--color-foreground)]">
                    {state.bubble?.text ??
                      (focusRunning
                        ? '正在安静陪你专注，需要帮忙随时叫我～'
                        : '点我肚皮可以互动，也可以选个微启动任务～')}
                  </p>
                  {state.bubble?.subtext && (
                    <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                      {state.bubble.subtext}
                    </p>
                  )}
                </div>
              </div>

              <NaiwaActionPopover
                dashboard={dashboard}
                prefs={prefs}
                busyAction={busyAction}
                embedded
                activeIdleActionId={state.idleActionId}
                liveScale={liveScale}
                onSelectIdleAction={handleSelectIdleAction}
                onChangeScale={handleChangeScale}
                onCommitScale={handleCommitScale}
                onNextPoem={handleNextPoem}
                onStartQuickFocus={handleStartQuickFocus}
                onFeedSnack={handleFeedSnack}
                onToggleSound={handleToggleSound}
                onToggleStyle={handleToggleStyle}
                onOpenHeatmap={handleOpenHeatmap}
                onOpenMotivationSettings={handleOpenSettings}
                onHidePet={handleHidePet}
                onClose={() => setMenuOpen(false)}
              />
            </div>
          </div>
        )}
      </>
    );
  }

  // Desktop stage with smart bubble/popover placement so nothing ever clips viewport edges
  const livePos = posFloatRef.current;
  const popoverLayout = computeDesktopPopoverLayout({
    petX: livePos.x,
    petY: livePos.y,
    petWidth: activeDims.width,
    petHeight: activeDims.height,
    viewportW: viewport.w,
    viewportH: viewport.h,
  });
  const openAbove = popoverLayout.openAbove;
  const alignRight = popoverLayout.alignRight;
  const popoverMaxHeightPx = popoverLayout.maxHeightPx;
  const idleOverlayDelayMs = computeIdleOverlayDelayMs(
    state.idleActionToken === 0 && state.animToken === 0,
  );
  const spriteStyle = buildNaiwaSpriteStyle({
    row: activeRow,
    col: activeCol,
    width: activeDims.width,
    height: activeDims.height,
  });

  return (
    <div
      ref={stageRef}
      data-naiwa-stage="desktop"
      data-naiwa-theme={theme}
      data-naiwa-scale={String(activeDims.scale)}
      data-naiwa-idle-pref={state.idlePreference}
      data-naiwa-idle-action={
        state.animState === 'idle-performance' ? state.idleActionId ?? undefined : undefined
      }
      data-naiwa-menu-open={menuOpen ? 'true' : 'false'}
      className="ds-naiwa-stage top-0 left-0"
      style={{
        transform: `translate3d(${livePos.x}px, ${livePos.y}px, 0)`,
      }}
    >
      <div
        className="relative flex items-end"
        style={
          {
            width: `${activeDims.width}px`,
            height: `${activeDims.height}px`,
            '--naiwa-scale': String(activeDims.scale),
          } as CSSProperties
        }
      >
        {/* Ambient idle-action props layer (stays mounted across menu open to preserve CSS/rAF phase lock) */}
        {!reducedMotion && state.animState === 'idle-performance' && state.idleActionId && (
          <NaiwaIdleActionOverlay
            key={`${state.idleActionId}-${state.idleActionToken}-${state.animToken}`}
            actionId={state.idleActionId}
            alignRight={alignRight}
            paused={!isDocumentVisible}
            menuOpen={menuOpen}
            delayMs={idleOverlayDelayMs}
          />
        )}

        {/* Floating +XP micro-badge */}
        {state.xpBadge && (
          <span
            key={state.xpBadge.id}
            data-naiwa-xp="true"
            className="ds-naiwa-xp-float absolute -top-6 left-1/2 z-20 rounded-full px-2.5 py-0.5 text-[11px] whitespace-nowrap"
          >
            {state.xpBadge.label}
          </span>
        )}

        {/* Speech bubble (suppressed while desktop menu is open; unread reminders surface in menu) */}
        {state.bubble && !menuOpen && (
          <div
            role="status"
            aria-live="polite"
            data-naiwa-bubble="true"
            data-naiwa-interactive="true"
            data-bubble-tone={state.bubble.tone}
            className={`ds-naiwa-bubble pointer-events-auto absolute z-20 w-[236px] max-w-[260px] rounded-[18px] px-3 py-2 text-[12.5px] leading-relaxed ${
              openAbove ? 'bottom-[calc(100%+10px)]' : 'top-[calc(100%+10px)]'
            } ${alignRight ? 'right-0' : 'left-0'}`}
          >
            <div className="flex items-start gap-1.5">
              <p
                className={
                  state.bubble.tone === 'poem'
                    ? 'flex-1 font-serif text-[13px] font-medium text-[var(--color-foreground)]'
                    : 'flex-1 text-[var(--color-foreground)]'
                }
              >
                {state.bubble.text}
              </p>
              <button
                type="button"
                aria-label="关闭奶娃气泡"
                onClick={() => dispatch({ type: 'DISMISS_BUBBLE' })}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
            {state.bubble.subtext && (
              <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                {state.bubble.subtext}
              </p>
            )}
          </div>
        )}

        {/* Compact Apple Liquid Glass Action Popover */}
        {menuOpen && (
          <div
            data-naiwa-interactive="true"
            data-naiwa-popover-placement={popoverLayout.mode}
            className={
              popoverLayout.mode === 'anchored'
                ? `absolute z-30 max-h-[calc(100vh-24px)] overflow-y-auto ${
                    openAbove ? 'bottom-[calc(100%+12px)]' : 'top-[calc(100%+12px)]'
                  } ${alignRight ? 'right-0' : 'left-0'}`
                : 'absolute z-30 max-h-[calc(100vh-24px)] overflow-y-auto'
            }
            style={
              popoverLayout.mode === 'anchored'
                ? { maxHeight: `${popoverMaxHeightPx}px` }
                : {
                    top: `${popoverLayout.offsetTopPx}px`,
                    left: `${popoverLayout.offsetLeftPx}px`,
                    maxHeight: `${popoverMaxHeightPx}px`,
                  }
            }
          >
            <NaiwaActionPopover
              dashboard={dashboard}
              prefs={prefs}
              busyAction={busyAction}
              maxHeightPx={popoverMaxHeightPx}
              activeIdleActionId={state.idleActionId}
              liveScale={liveScale}
              pendingReminder={pendingReminderText}
              onDismissReminder={() => dispatch({ type: 'DISMISS_BUBBLE' })}
              onNextPoem={handleNextPoem}
              onStartQuickFocus={handleStartQuickFocus}
              onFeedSnack={handleFeedSnack}
              onSelectIdleAction={handleSelectIdleAction}
              onChangeScale={handleChangeScale}
              onCommitScale={handleCommitScale}
              onToggleSound={handleToggleSound}
              onToggleStyle={handleToggleStyle}
              onOpenHeatmap={handleOpenHeatmap}
              onOpenMotivationSettings={handleOpenSettings}
              onHidePet={handleHidePet}
              onClose={() => setMenuOpen(false)}
            />
          </div>
        )}

        {/* Dynamic grounded oval shadow synced at 60fps to body height & squash-stretch */}
        <div
          ref={shadowRef}
          aria-hidden="true"
          className="ds-naiwa-shadow"
          style={{ opacity: 0.85 }}
        />

        {/* Interactive Naiwa sprite hit-target (click belly -> laugh, drag -> reposition, right-click -> menu) */}
        <button
          ref={petButtonRef}
          type="button"
          aria-label="奶娃学习桌宠（点击拍肚皮互动，拖拽移动位置，右键打开快捷菜单）"
          data-naiwa-pet="true"
          data-naiwa-interactive="true"
          data-naiwa-state={state.animState}
          data-naiwa-idle-action={
            state.animState === 'idle-performance' ? state.idleActionId ?? undefined : undefined
          }
          data-naiwa-row={activeRow}
          data-naiwa-col={activeCol}
          onPointerEnter={() => {
            motionRef.current.hovered = true;
          }}
          onPointerLeave={() => {
            motionRef.current.hovered = false;
          }}
          onPointerDown={handlePetPointerDown}
          onPointerMove={handlePetPointerMove}
          onPointerUp={(e) => finishDragOrClick(e, false)}
          onPointerCancel={(e) => finishDragOrClick(e, true)}
          onLostPointerCapture={handleLostPointerCapture}
          onClick={handlePetClick}
          onContextMenu={handleContextMenu}
          className="group pointer-events-auto relative flex h-full w-full cursor-grab touch-none items-center justify-center rounded-2xl bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ring)]"
        >
          {/* Foot-anchored spring body with two-layer 85ms crossfade sprite stack */}
          <div
            ref={bodyRef}
            className="ds-naiwa-body"
            style={{ width: `${activeDims.width}px`, height: `${activeDims.height}px` }}
          >
            <span
              ref={prevSpriteRef}
              aria-hidden="true"
              className="ds-naiwa-sprite ds-naiwa-sprite-layer"
              style={{ ...spriteStyle, opacity: 0 }}
            />
            <span
              ref={currentSpriteRef}
              aria-hidden="true"
              className="ds-naiwa-sprite ds-naiwa-sprite-layer"
              style={{ ...spriteStyle, opacity: 1 }}
            />
          </div>

          {focusRunning && (
            <span
              data-naiwa-focus-badge="true"
              className="ds-liquid-glass-pill pointer-events-none absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-emerald-700 dark:text-emerald-300"
            >
              陪读中
            </span>
          )}
        </button>

        {/* Unobtrusive Liquid Glass menu pill button (always keyboard-reachable) */}
        <button
          type="button"
          aria-label="打开奶娃快捷菜单"
          aria-expanded={menuOpen}
          aria-haspopup="dialog"
          data-naiwa-menu-trigger="true"
          data-naiwa-interactive="true"
          onClick={() => {
            playQuietCraftFeedback('tap');
            setMenuOpen((prev) => !prev);
          }}
          className={`ds-liquid-glass-pill pointer-events-auto absolute -top-1 ${
            alignRight ? '-left-1' : '-right-1'
          } flex h-8 w-8 items-center justify-center rounded-full text-[var(--color-muted-foreground)] transition-[opacity,transform,color] duration-150 hover:scale-105 hover:text-[var(--color-foreground)] focus-visible:opacity-100 ${
            menuOpen ? 'opacity-100' : 'opacity-75 hover:opacity-100'
          }`}
        >
          <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default NaiwaDesktopPet;
