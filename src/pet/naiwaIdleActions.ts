import {
  NAIWA_IDLE_ACTION_IDS,
  type NaiwaAnimState,
  type NaiwaIdleActionId,
  type PetIdleActionPreference,
} from './types';

export type NaiwaIdleCategory = 'absurd' | 'supervisor';

/** 40 timing beats per idle cycle (each beat = 2.5% of the cycle). */
export const NAIWA_IDLE_TOTAL_BEATS = 40;
export const NAIWA_IDLE_ENTRANCE_MS = 620;

export interface NaiwaSpritePoseRef {
  row: number;
  col: number;
}

export interface NaiwaIdleFrame extends NaiwaSpritePoseRef {
  durationMs: number;
  startMs: number;
  endMs: number;
}

export interface NaiwaBodyPose {
  offsetX: number;
  offsetY: number;
  rotateDeg: number;
  scaleX: number;
  scaleY: number;
}

interface RawFrameSpec extends NaiwaSpritePoseRef {
  beats: number;
}

interface RawMotionPoint {
  u: number;
  pose?: Partial<NaiwaBodyPose>;
  ease?: 'linear' | 'smooth';
}

interface RawIdleActionSpec {
  id: NaiwaIdleActionId;
  category: NaiwaIdleCategory;
  name: string;
  tagline: string;
  styleTag: string;
  cycleMs: number;
  frames: readonly RawFrameSpec[];
  motion: readonly RawMotionPoint[];
  staticFrame: NaiwaSpritePoseRef;
  entrance: {
    anticipation: NaiwaSpritePoseRef;
    air: NaiwaSpritePoseRef;
    land: NaiwaSpritePoseRef;
  };
  entranceRotationDeg?: number;
  entranceLandingOffsetY?: number;
  triggerText: string;
  effectText: string;
  idleReasonText: string;
  effectGoalLabel: string;
  effectGoalText: string;
}

export interface NaiwaIdleActionSpec {
  id: NaiwaIdleActionId;
  category: NaiwaIdleCategory;
  name: string;
  tagline: string;
  styleTag: string;
  cycleMs: number;
  unitMs: number;
  frames: readonly NaiwaIdleFrame[];
  motion: readonly {
    tMs: number;
    pose: NaiwaBodyPose;
    ease: 'linear' | 'smooth';
  }[];
  staticFrame: NaiwaSpritePoseRef;
  entrance: RawIdleActionSpec['entrance'];
  entranceRotationDeg: number;
  entranceLandingOffsetY: number;
  triggerText: string;
  effectText: string;
  idleReasonText: string;
  effectGoalLabel: string;
  effectGoalText: string;
}

const NEUTRAL_POSE: NaiwaBodyPose = {
  offsetX: 0,
  offsetY: 0,
  rotateDeg: 0,
  scaleX: 1,
  scaleY: 1,
};

/** Sprite columns verified non-empty in `naifrog-sheet.webp` (rows 3/4/6/7/8 are shorter than 8). */
export const NAIWA_VALID_SPRITE_COLS: Readonly<Record<number, readonly number[]>> = {
  0: [0, 1, 2, 3, 4, 5],
  1: [0, 1, 2, 3, 4, 5, 6, 7],
  2: [0, 1, 2, 3, 4, 5, 6, 7],
  3: [0, 1, 2, 3],
  4: [0, 1, 2, 3, 4],
  5: [0, 1, 2, 3, 4, 5, 6, 7],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5],
  8: [0, 1, 2, 3, 4, 5],
  9: [0, 1, 2, 3, 4, 5, 6, 7],
  10: [0, 1, 2, 3, 4, 5, 6, 7],
};

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

function smoothstep01(v: number): number {
  const u = clamp01(v);
  return u * u * (3 - 2 * u);
}

/** Trapezoid window with smooth fade-in and fade-out; exact 0 outside [startMs, endMs]. */
export function pulseWindow(tMs: number, startMs: number, endMs: number, fadeMs: number): number {
  if (tMs <= startMs || tMs >= endMs) return 0;
  const fade = Math.max(1, Math.min(fadeMs, (endMs - startMs) / 2));
  const fadeIn = smoothstep01((tMs - startMs) / fade);
  const fadeOut = smoothstep01((endMs - tMs) / fade);
  return Math.min(fadeIn, fadeOut);
}

/** Build CSS keyframe percentage for a given beat index (`0..40` -> `0..100`). */
export function beatToPercent(u: number): number {
  return Math.round(((u / NAIWA_IDLE_TOTAL_BEATS) * 100 + Number.EPSILON) * 100) / 100;
}

function normalizePose(pose?: Partial<NaiwaBodyPose>): NaiwaBodyPose {
  return {
    offsetX: pose?.offsetX ?? NEUTRAL_POSE.offsetX,
    offsetY: pose?.offsetY ?? NEUTRAL_POSE.offsetY,
    rotateDeg: pose?.rotateDeg ?? NEUTRAL_POSE.rotateDeg,
    scaleX: pose?.scaleX ?? NEUTRAL_POSE.scaleX,
    scaleY: pose?.scaleY ?? NEUTRAL_POSE.scaleY,
  };
}

function buildSpec(raw: RawIdleActionSpec): NaiwaIdleActionSpec {
  const totalBeats = raw.frames.reduce((acc, f) => acc + f.beats, 0);
  if (totalBeats !== NAIWA_IDLE_TOTAL_BEATS) {
    throw new Error(`Idle action ${raw.id} must span exactly 40 beats, got ${totalBeats}`);
  }
  const unitMs = raw.cycleMs / NAIWA_IDLE_TOTAL_BEATS;
  let cursorMs = 0;
  const frames: NaiwaIdleFrame[] = raw.frames.map((f) => {
    const durationMs = f.beats * unitMs;
    const startMs = cursorMs;
    cursorMs += durationMs;
    return { row: f.row, col: f.col, durationMs, startMs, endMs: cursorMs };
  });

  const sorted = [...raw.motion].sort((a, b) => a.u - b.u);
  if (sorted.length === 0 || sorted[0].u !== 0) {
    throw new Error(`Idle action ${raw.id} motion curve must start at beat 0`);
  }
  const normalized = sorted.map((p) => ({
    tMs: p.u * unitMs,
    pose: normalizePose(p.pose),
    ease: p.ease ?? ('smooth' as const),
  }));
  const first = normalized[0];
  // Guarantee exact C0 closure at loop boundary.
  normalized.push({ tMs: raw.cycleMs, pose: { ...first.pose }, ease: 'smooth' });

  return {
    id: raw.id,
    category: raw.category,
    name: raw.name,
    tagline: raw.tagline,
    styleTag: raw.styleTag,
    cycleMs: raw.cycleMs,
    unitMs,
    frames,
    motion: normalized,
    staticFrame: raw.staticFrame,
    entrance: raw.entrance,
    entranceRotationDeg: raw.entranceRotationDeg ?? 0,
    entranceLandingOffsetY: raw.entranceLandingOffsetY ?? 0,
    triggerText: raw.triggerText,
    effectText: raw.effectText,
    idleReasonText: raw.idleReasonText,
    effectGoalLabel: raw.effectGoalLabel,
    effectGoalText: raw.effectGoalText,
  };
}

export const NAIWA_IDLE_ACTION_SPECS: readonly NaiwaIdleActionSpec[] = [
  // =========================================================================
  // 5 猎奇 / 搞笑 / 离谱待机动作（5 种完全不同的视觉与物理机制）
  // =========================================================================
  buildSpec({
    id: 'melt-puddle',
    category: 'absurd',
    name: '一滩蛙饼',
    tagline: '非牛顿流体成精实录',
    styleTag: '液化形变',
    cycleMs: 6000,
    frames: [
      { row: 0, col: 0, beats: 4 },
      { row: 5, col: 2, beats: 3 },
      { row: 5, col: 4, beats: 3 },
      { row: 5, col: 5, beats: 8 },
      { row: 5, col: 4, beats: 8 },
      { row: 5, col: 5, beats: 5 },
      { row: 0, col: 2, beats: 3 },
      { row: 0, col: 0, beats: 6 },
    ],
    motion: [
      { u: 0, pose: {} },
      { u: 4, pose: { scaleX: 1.06, scaleY: 0.93, offsetY: 2 } },
      { u: 7, pose: { scaleX: 1.2, scaleY: 0.76, offsetY: 5 } },
      { u: 10, pose: { scaleX: 1.38, scaleY: 0.56, offsetY: 8 } },
      { u: 13, pose: { scaleX: 1.41, scaleY: 0.54, offsetX: 2, rotateDeg: 1.2, offsetY: 8 } },
      { u: 16, pose: { scaleX: 1.36, scaleY: 0.57, offsetX: -2, rotateDeg: -1, offsetY: 8 } },
      { u: 20, pose: { scaleX: 1.4, scaleY: 0.55, offsetX: 2, rotateDeg: 1, offsetY: 8 } },
      { u: 24, pose: { scaleX: 1.37, scaleY: 0.56, offsetX: -2, rotateDeg: -1.2, offsetY: 8 } },
      { u: 28, pose: { scaleX: 1.42, scaleY: 0.53, offsetX: 0, rotateDeg: 0, offsetY: 9 } },
      { u: 31, pose: { scaleX: 1.46, scaleY: 0.5, offsetY: 11 }, ease: 'linear' },
      { u: 32, pose: { scaleX: 0.86, scaleY: 1.24, offsetY: -22, rotateDeg: -3 }, ease: 'smooth' },
      { u: 33, pose: { scaleX: 1.08, scaleY: 0.92, offsetY: 2, rotateDeg: 2 }, ease: 'smooth' },
      { u: 34, pose: { scaleX: 0.97, scaleY: 1.04, offsetY: -3, rotateDeg: -1.5 }, ease: 'smooth' },
      { u: 36, pose: { scaleX: 1.015, scaleY: 0.985, offsetY: 0.5, rotateDeg: 0.4 } },
      { u: 38, pose: { scaleX: 0.995, scaleY: 1.006, offsetY: -0.4, rotateDeg: -0.2 } },
    ],
    staticFrame: { row: 5, col: 5 },
    entrance: {
      anticipation: { row: 0, col: 1 },
      air: { row: 5, col: 2 },
      land: { row: 0, col: 0 },
    },
    triggerText: '三点菜单「待机动作」点选即跳出落地融化；设为待机后，每次回到空闲槽位自动触发（随机轮播亦可抽中）。',
    effectText: '双腿一软像流体塌陷，横向摊成 1.38 倍宽、0.56 倍高的圆饼（Row 5 塌饼帧），地面晕开黄油光并冒泡、果冻般微颤；蓄力后“啵”地弹回立体蛙形。',
    idleReasonText: '融化—冒泡—复原是 6 秒自闭合的无终态循环，没有通关或完成条件，纯装饰不产出任务结果；被摸肚/古诗打断后由统一待机出口自动接回。',
    effectGoalLabel: '离谱机制',
    effectGoalText: '把「待机时闲得化成一滩水」具象成非牛顿流体形变，用极低频果冻晃动维持存在感而不抢注意力。',
  }),
  buildSpec({
    id: 'thunder-belly-laugh',
    category: 'absurd',
    name: '雷霆肚笑',
    tagline: '无声胜有声的捧腹声浪',
    styleTag: '捧腹声浪',
    cycleMs: 4800,
    frames: [
      { row: 4, col: 1, beats: 3 },
      { row: 4, col: 2, beats: 2 },
      { row: 4, col: 4, beats: 3 },
      { row: 4, col: 3, beats: 2 },
      { row: 4, col: 1, beats: 2 },
      { row: 4, col: 4, beats: 3 },
      { row: 4, col: 2, beats: 2 },
      { row: 7, col: 1, beats: 3 },
      { row: 0, col: 3, beats: 3 },
      { row: 4, col: 2, beats: 2 },
      { row: 4, col: 4, beats: 2 },
      { row: 4, col: 1, beats: 2 },
      { row: 4, col: 3, beats: 2 },
      { row: 4, col: 4, beats: 3 },
      { row: 4, col: 1, beats: 3 },
      { row: 0, col: 0, beats: 3 },
    ],
    motion: [
      { u: 0, pose: {} },
    ],
    staticFrame: { row: 4, col: 4 },
    entrance: {
      anticipation: { row: 4, col: 0 },
      air: { row: 4, col: 1 },
      land: { row: 4, col: 4 },
    },
    triggerText: '三点菜单点选立即跳出捧腹；之后作为当前待机每次进空闲即播，也可由「随机轮播」自动切入。',
    effectText: '捧腹仰头狂笑（Row 4 八连帧重编）→ 笑到前俯后仰 → 擦汗喘气歇一拍 → 第二波笑再次爆发；身体 ±11° 高频摆动、肚子鼓缩，声波圆环扩散、「哈」字接连蹦出。全程静音表演，图书馆安全。',
    idleReasonText: '“笑—喘口气—接着笑”的情绪微循环没有目标终点、不调用任何事件接口，常驻空闲槽位循环播放；专注开始即让位给陪读姿态，暂停后再回来接着笑。',
    effectGoalLabel: '离谱机制',
    effectGoalText: '刻意拆成两段狂笑夹一段擦汗喘气，模拟真人“停不下来”的失控节奏，而不是匀速摇头机器。',
  }),
  buildSpec({
    id: 'gravity-off',
    category: 'absurd',
    name: '重力掉线',
    tagline: '倒立顶头空中蹬车',
    styleTag: '反重力',
    cycleMs: 6400,
    frames: [
      { row: 1, col: 0, beats: 2 },
      { row: 1, col: 2, beats: 2 },
      { row: 1, col: 4, beats: 2 },
      { row: 1, col: 6, beats: 2 },
      { row: 1, col: 1, beats: 2 },
      { row: 1, col: 3, beats: 2 },
      { row: 1, col: 5, beats: 2 },
      { row: 1, col: 7, beats: 2 },
      { row: 4, col: 0, beats: 1 },
      { row: 4, col: 3, beats: 2 },
      { row: 0, col: 1, beats: 2 },
      { row: 6, col: 3, beats: 1 },
      { row: 6, col: 3, beats: 3 },
      { row: 0, col: 3, beats: 3 },
      { row: 5, col: 6, beats: 2 },
      { row: 0, col: 0, beats: 2 },
      { row: 4, col: 0, beats: 2 },
      { row: 4, col: 2, beats: 2 },
      { row: 1, col: 0, beats: 2 },
      { row: 1, col: 2, beats: 1 },
      { row: 1, col: 6, beats: 1 },
    ],
    motion: [
      { u: 0, pose: { offsetY: -88, rotateDeg: 180, scaleX: 1, scaleY: 1 } },
      { u: 2, pose: { offsetY: -91, rotateDeg: 181.5, scaleX: 0.985, scaleY: 1.02 } },
      { u: 4, pose: { offsetY: -88, rotateDeg: 178.5, scaleX: 1.02, scaleY: 0.985 } },
      { u: 6, pose: { offsetY: -91, rotateDeg: 181.5, scaleX: 0.985, scaleY: 1.02 } },
      { u: 8, pose: { offsetY: -88, rotateDeg: 178.5, scaleX: 1.02, scaleY: 0.985 } },
      { u: 10, pose: { offsetY: -91, rotateDeg: 181.5, scaleX: 0.985, scaleY: 1.02 } },
      { u: 12, pose: { offsetY: -88, rotateDeg: 178.5, scaleX: 1.02, scaleY: 0.985 } },
      { u: 14, pose: { offsetY: -91, rotateDeg: 181.5, scaleX: 0.985, scaleY: 1.02 } },
      { u: 16, pose: { offsetY: -88, rotateDeg: 180, scaleX: 1, scaleY: 1 } },
      { u: 17, pose: { offsetY: -76, rotateDeg: 180, scaleX: 1.08, scaleY: 0.88 } },
      { u: 19, pose: { offsetY: -136, rotateDeg: 0, scaleX: 0.96, scaleY: 1.06 } },
      { u: 21, pose: { offsetY: 0, rotateDeg: 0, scaleX: 1.1, scaleY: 0.88 } },
      { u: 22, pose: { offsetX: -2.5, offsetY: -2, rotateDeg: -6 } },
      { u: 25, pose: { offsetX: 3, offsetY: 0.5, rotateDeg: 6 } },
      { u: 28, pose: { offsetX: -2, offsetY: -0.5, rotateDeg: -4 } },
      { u: 30, pose: { offsetX: 0, offsetY: 0, rotateDeg: 0 } },
      { u: 32, pose: { offsetY: 0, rotateDeg: 0, scaleX: 1.1, scaleY: 0.85 } },
      { u: 33, pose: { offsetY: -40, rotateDeg: 45, scaleX: 0.98, scaleY: 1.03 } },
      { u: 34, pose: { offsetY: -125, rotateDeg: 115, scaleX: 0.96, scaleY: 1.05 } },
      { u: 36, pose: { offsetY: -80, rotateDeg: 180, scaleX: 1.1, scaleY: 0.9 } },
      { u: 38, pose: { offsetY: -89.5, rotateDeg: 180.6, scaleX: 0.992, scaleY: 1.01 } },
    ],
    staticFrame: { row: 1, col: 2 },
    entrance: {
      anticipation: { row: 4, col: 0 },
      air: { row: 4, col: 3 },
      land: { row: 1, col: 0 },
    },
    entranceRotationDeg: 180,
    entranceLandingOffsetY: -88,
    triggerText: '三点菜单点选后立即后空翻 180° 跳出、头顶地落地开始倒立；之后每次进入待机循环自动重演整套翻转，「随机轮播」也可触发。',
    effectText: '出场跳直接翻成 180° 倒立（重心精确补偿 -88px，脑袋稳稳顶在地面影子处），双脚朝天用 Row 1 跑步帧疯狂蹬车；旁边小石块和重力箭头全部往天上飘；随后蹬头翻回正面、晕出星星晃两圈，再翻回倒立无缝衔接下一轮。',
    idleReasonText: '倒立蹬车—翻正眩晕—再倒立是位置与角度严格闭合的循环体（起始角度 180° = 结束角度 180°），不修改桌面坐标、不触发物理碰撞或任务状态，只在待机槽位内自循环。',
    effectGoalLabel: '离谱机制',
    effectGoalText: '利用精灵翻转的几何对称性把「双脚走路」帧变成「双脚朝天蹬自行车」，配合向上飘的道具制造牛顿棺材板压不住的错觉。',
  }),
  buildSpec({
    id: 'soul-drift',
    category: 'absurd',
    name: '灵魂出窍',
    tagline: '肉身原地挂机，魂魄出来巡视自己',
    styleTag: '双体分离',
    cycleMs: 6000,
    frames: [
      { row: 8, col: 0, beats: 5 },
      { row: 5, col: 0, beats: 8 },
      { row: 5, col: 1, beats: 8 },
      { row: 5, col: 0, beats: 7 },
      { row: 0, col: 2, beats: 3 },
      { row: 8, col: 2, beats: 5 },
      { row: 8, col: 0, beats: 4 },
    ],
    motion: [
      { u: 0, pose: { scaleX: 1, scaleY: 1, offsetY: 0, rotateDeg: 0 } },
      { u: 5, pose: { scaleX: 1.01, scaleY: 0.97, offsetY: 2, rotateDeg: 1.4 } },
      { u: 12, pose: { scaleX: 1.01, scaleY: 0.98, offsetY: 1.5, rotateDeg: 1.1 } },
      { u: 20, pose: { scaleX: 1.02, scaleY: 0.96, offsetY: 2.4, rotateDeg: 1.8 } },
      { u: 28, pose: { scaleX: 1.01, scaleY: 0.97, offsetY: 2, rotateDeg: 1.6 }, ease: 'linear' },
      { u: 29, pose: { scaleX: 0.94, scaleY: 1.12, offsetY: -16, rotateDeg: -5 }, ease: 'smooth' },
      { u: 30, pose: { scaleX: 1.06, scaleY: 0.93, offsetY: 1, rotateDeg: 4 }, ease: 'smooth' },
      { u: 31, pose: { scaleX: 0.98, scaleY: 1.03, offsetY: -2, rotateDeg: -2 }, ease: 'smooth' },
      { u: 34, pose: { scaleX: 1.01, scaleY: 0.99, offsetY: 0.5, rotateDeg: 0.6 } },
      { u: 37, pose: { scaleX: 1.018, scaleY: 0.982, offsetY: 1.1, rotateDeg: 0.9 } },
    ],
    staticFrame: { row: 5, col: 1 },
    entrance: {
      anticipation: { row: 0, col: 1 },
      air: { row: 0, col: 3 },
      land: { row: 8, col: 0 },
    },
    triggerText: '三点菜单点选后跳出站定、魂魄随即出窍；设为待机后每次进入空闲槽位都循环出窍—归位，随机模式下亦会被抽取。',
    effectText: '肉身瞬间“掉色”低饱和石化（站在原地眼皮下垂）；一只半透明薄荷荧光小奶蛙魂魄拖着小光环和虚线魂丝从头顶飘出，绕到旁边歪头端详自己的肉身；第 4.2 秒魂魄一头扎回体内，肉身吓得弹起一抖。',
    idleReasonText: '出窍与归位严格首尾闭合（魂魄散逸→漂浮→回收），肉身坐标不动、不产生灵魂值/心情等数值增减，随空闲槽位常驻循环；任何临时互动打断后仍由待机归位逻辑接回。',
    effectGoalLabel: '离谱机制',
    effectGoalText: '在同一张精灵图上叠出第二个半透明“魂魄精灵”与本体分离运动，把「人在书桌前，魂已经走了」演成具象灵异现场。',
  }),
  buildSpec({
    id: 'noodle-master',
    category: 'absurd',
    name: '拉面甩飞',
    tagline: '深夜拉面翻车事故现场',
    styleTag: '弹力翻车',
    cycleMs: 6000,
    frames: [
      { row: 7, col: 3, beats: 2 },
      { row: 7, col: 1, beats: 2 },
      { row: 7, col: 3, beats: 2 },
      { row: 7, col: 4, beats: 1 },
      { row: 7, col: 3, beats: 2 },
      { row: 7, col: 2, beats: 2 },
      { row: 7, col: 3, beats: 2 },
      { row: 7, col: 4, beats: 1 },
      { row: 6, col: 2, beats: 2 },
      { row: 3, col: 2, beats: 3 },
      { row: 6, col: 2, beats: 2 },
      { row: 3, col: 2, beats: 2 },
      { row: 3, col: 3, beats: 2 },
      { row: 4, col: 1, beats: 6 },
      { row: 8, col: 1, beats: 4 },
      { row: 6, col: 2, beats: 3 },
      { row: 0, col: 0, beats: 2 },
    ],
    motion: [
      { u: 0, pose: { offsetX: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 2, pose: { offsetX: -4, rotateDeg: -3, scaleX: 1.02, scaleY: 0.98 } },
      { u: 4, pose: { offsetX: 4, rotateDeg: 3, scaleX: 1.02, scaleY: 0.98 } },
      { u: 7, pose: { offsetX: 0, rotateDeg: -2, scaleX: 1.08, scaleY: 0.95 } },
      { u: 10, pose: { offsetX: -6, rotateDeg: -5, scaleX: 1.14, scaleY: 0.92 } },
      { u: 14, pose: { offsetX: 8, rotateDeg: 6, scaleX: 1.16, scaleY: 0.91 } },
      { u: 16, pose: { offsetX: 10, offsetY: -6, rotateDeg: 8, scaleX: 1.1, scaleY: 0.95 } },
      { u: 19, pose: { offsetX: -10, offsetY: -4, rotateDeg: -9, scaleX: 1.12, scaleY: 0.94 } },
      { u: 21, pose: { offsetX: 10, offsetY: -8, rotateDeg: 10, scaleX: 1.13, scaleY: 0.93 } },
      { u: 23, pose: { offsetX: -8, offsetY: 0, rotateDeg: -10, scaleX: 1.06, scaleY: 0.96 }, ease: 'linear' },
      { u: 25, pose: { offsetX: 6, offsetY: -10, rotateDeg: 12, scaleX: 1.12, scaleY: 0.94 }, ease: 'linear' },
      { u: 26, pose: { offsetX: -4, offsetY: 2, rotateDeg: -13, scaleX: 0.94, scaleY: 1.08 }, ease: 'smooth' },
      { u: 29, pose: { offsetX: -1, offsetY: -1, rotateDeg: -6.5, scaleX: 1.02, scaleY: 0.98 } },
      { u: 32, pose: { offsetX: -2.5, offsetY: 0.5, rotateDeg: -9.5, scaleX: 0.98, scaleY: 1.02 } },
      { u: 35, pose: { offsetX: 1, offsetY: -0.5, rotateDeg: 2.2, scaleX: 1.01, scaleY: 0.99 } },
      { u: 38, pose: { offsetX: 0, offsetY: 0.8, rotateDeg: -0.6, scaleX: 1.015, scaleY: 0.985 } },
    ],
    staticFrame: { row: 4, col: 1 },
    entrance: {
      anticipation: { row: 7, col: 3 },
      air: { row: 3, col: 2 },
      land: { row: 7, col: 1 },
    },
    triggerText: '三点菜单点选后跳出身着“隐形围裙”开揉面；设为待机后每次回空闲自动表演整套甩面翻车，随机轮播同样可抽中。',
    effectText: '双爪揉面抻面，两掌间弹力面条越拉越长（身体横向拉长 1.16 倍配合）；三轮弓步甩面后第 3 下用力过猛，面条脱手“啪”地弹回糊脸——奶娃仰面张嘴（Row 4 喊叫帧）、头顶盘上一圈面条、眼冒眩晕星，愣完无奈摊手。',
    idleReasonText: '“揉面—抻面—甩飞打脸—懵圈摊手—再揉面”是有头有尾又首尾相接的循环短剧，不真的生成食物、不消耗零食库存、不触发任何业务事件；仅作为空闲槽位的环境表演反复播放。',
    effectGoalLabel: '离谱机制',
    effectGoalText: '先靠精准手感让你以为它真是拉面大师，第三次用力过猛一秒破功——用「自信翻车」的反差制造笑点。',
  }),

  // =========================================================================
  // 5 正式督学待机动作（监督本人学习 & 监督他人/共学伙伴学习，机制互不重复）
  // =========================================================================
  buildSpec({
    id: 'patrol-inspect',
    category: 'supervisor',
    name: '考场巡视',
    tagline: '往返踱步 + 定点驻足扫视',
    styleTag: '巡回督学',
    cycleMs: 6400,
    frames: [
      { row: 8, col: 0, beats: 3 },
      { row: 8, col: 1, beats: 2 },
      { row: 8, col: 2, beats: 2 },
      { row: 2, col: 1, beats: 2 },
      { row: 2, col: 3, beats: 2 },
      { row: 2, col: 5, beats: 2 },
      { row: 2, col: 7, beats: 2 },
      { row: 2, col: 0, beats: 2 },
      { row: 8, col: 2, beats: 3 },
      { row: 8, col: 1, beats: 2 },
      { row: 8, col: 5, beats: 2 },
      { row: 1, col: 0, beats: 2 },
      { row: 1, col: 2, beats: 2 },
      { row: 1, col: 4, beats: 2 },
      { row: 1, col: 6, beats: 2 },
      { row: 1, col: 7, beats: 2 },
      { row: 8, col: 5, beats: 3 },
      { row: 8, col: 0, beats: 3 },
    ],
    motion: [
      { u: 0, pose: { offsetX: 26, offsetY: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 3.5, pose: { offsetX: 26, offsetY: -1, rotateDeg: 1.8, scaleX: 0.99, scaleY: 1.015 } },
      { u: 7, pose: { offsetX: 26, offsetY: 0.5, rotateDeg: -3, scaleX: 1.015, scaleY: 0.985 } },
      { u: 10, pose: { offsetX: 11, offsetY: -2.2, rotateDeg: -2, scaleX: 0.99, scaleY: 1.01 } },
      { u: 12.5, pose: { offsetX: -1, offsetY: 0.4, rotateDeg: -1, scaleX: 1.01, scaleY: 0.99 } },
      { u: 15, pose: { offsetX: -16, offsetY: -2, rotateDeg: 1.2, scaleX: 0.99, scaleY: 1.01 } },
      { u: 17, pose: { offsetX: -26, offsetY: 0.8, rotateDeg: 3, scaleX: 1.02, scaleY: 0.98 } },
      { u: 20.5, pose: { offsetX: -26, offsetY: -1, rotateDeg: -1.5, scaleX: 0.99, scaleY: 1.015 } },
      { u: 24, pose: { offsetX: -26, offsetY: 0.5, rotateDeg: 4, scaleX: 1.015, scaleY: 0.985 } },
      { u: 27, pose: { offsetX: -11, offsetY: -2.2, rotateDeg: 2, scaleX: 0.99, scaleY: 1.01 } },
      { u: 29.5, pose: { offsetX: 1, offsetY: 0.4, rotateDeg: 1, scaleX: 1.01, scaleY: 0.99 } },
      { u: 32, pose: { offsetX: 16, offsetY: -2, rotateDeg: -1, scaleX: 0.99, scaleY: 1.01 } },
      { u: 34, pose: { offsetX: 26, offsetY: 0.8, rotateDeg: -1.6, scaleX: 1.02, scaleY: 0.98 } },
      { u: 37, pose: { offsetX: 26, offsetY: -0.8, rotateDeg: 1.2, scaleX: 0.992, scaleY: 1.01 } },
    ],
    staticFrame: { row: 8, col: 2 },
    entrance: {
      anticipation: { row: 0, col: 1 },
      air: { row: 1, col: 2 },
      land: { row: 8, col: 0 },
    },
    triggerText: '三点菜单点选后跳出在右端立定，随即开始左巡—驻停扫视—右巡；设为待机后每次回空闲自动巡场，「随机轮播」亦会安排上场。',
    effectText: '在右端站定扫视后慢步向左巡（朝左 Row 2 步态与左移严格同向），到左端叉腰停步盯视，再向右巡（朝右 Row 1 步态）走回右端；驻停时暖金色扇形目光束缓缓扫过书桌区域，地面有虚线巡考动线。位移仅 ±26px 局部往返，不改动奶蛙停靠位置。',
    idleReasonText: '往返路径起止坐标同为 offsetX = +26px、速度缓入缓出，像原生轻巡逻一样只在空闲时来回踱步；与随机轻巡逻共享打断/归位机制，不改变持久化 dock 坐标。',
    effectGoalLabel: '督学机制',
    effectGoalText: '【监督你】模拟监考老师“脚步不固定、随时走到身边”的在场感，抑制拿手机与无意识切窗口。【监督别人】共学屏幕共享或自习室里，旁人抬头看到奶娃来回巡查，不敢公然摸鱼。',
  }),
  buildSpec({
    id: 'focus-gavel',
    category: 'supervisor',
    name: '戒尺敲桌',
    tagline: '笃、笃笃！走神立即召回',
    styleTag: '走神召回',
    cycleMs: 5600,
    frames: [
      { row: 8, col: 0, beats: 4 },
      { row: 3, col: 1, beats: 2 },
      { row: 3, col: 3, beats: 1 },
      { row: 3, col: 2, beats: 2 },
      { row: 3, col: 3, beats: 1 },
      { row: 3, col: 2, beats: 1 },
      { row: 3, col: 3, beats: 1 },
      { row: 8, col: 5, beats: 4 },
      { row: 3, col: 2, beats: 10 },
      { row: 8, col: 2, beats: 8 },
      { row: 8, col: 0, beats: 6 },
    ],
    motion: [
      { u: 0, pose: { scaleX: 1, scaleY: 1, offsetY: 0, rotateDeg: 0 } },
      { u: 4, pose: { scaleX: 0.98, scaleY: 1.03, offsetY: -3, rotateDeg: 3 } },
      { u: 6, pose: { scaleX: 1.07, scaleY: 0.91, offsetY: 4, rotateDeg: -5 }, ease: 'linear' },
      { u: 7, pose: { scaleX: 0.99, scaleY: 1.02, offsetY: -2, rotateDeg: 1 } },
      { u: 9, pose: { scaleX: 1.06, scaleY: 0.92, offsetY: 4, rotateDeg: -5 }, ease: 'linear' },
      { u: 10, pose: { scaleX: 1, scaleY: 1, offsetY: -1, rotateDeg: 0 } },
      { u: 11, pose: { scaleX: 1.07, scaleY: 0.91, offsetY: 4, rotateDeg: -6 }, ease: 'linear' },
      { u: 12, pose: { scaleX: 1, scaleY: 1, offsetY: 0, rotateDeg: 0 } },
      { u: 16, pose: { scaleX: 1.02, scaleY: 0.99, offsetY: -2, rotateDeg: -3 } },
      { u: 21, pose: { scaleX: 0.99, scaleY: 1.015, offsetY: -2.6, rotateDeg: -2.2 } },
      { u: 26, pose: { scaleX: 1.01, scaleY: 0.99, offsetY: 0.4, rotateDeg: 0.5 } },
      { u: 30, pose: { scaleX: 0.99, scaleY: 1.015, offsetY: -1.4, rotateDeg: -1.8 } },
      { u: 35, pose: { scaleX: 1.012, scaleY: 0.988, offsetY: 0.6, rotateDeg: 1.1 } },
      { u: 38, pose: { scaleX: 1.004, scaleY: 0.996, offsetY: 0.2, rotateDeg: 0.3 } },
    ],
    staticFrame: { row: 3, col: 2 },
    entrance: {
      anticipation: { row: 8, col: 5 },
      air: { row: 3, col: 2 },
      land: { row: 8, col: 0 },
    },
    triggerText: '三点菜单点选立即跳出冷脸举尺开敲；设为待机后，每次回到空闲（包括被摸肚或朗读古诗打断后）都会重新举尺督学。',
    effectText: '奶娃冷脸举起檀木小戒尺，按「笃—笃、笃！」三下沉稳敲桌（落尺瞬间身体短促下压，桌面同步荡开三圈琥珀色震动环）；随后叉腰半秒、抬爪直指你所在的屏幕方向并打出一枚红色激光定光点，抱臂盯视片刻才缓缓收目光。',
    idleReasonText: '敲击提醒只是视觉化的待机节拍，不发消息推送、不弹系统通知、不强制锁屏，完全可以像普通待机一样被拖拽、摸肚、专注随时打断，并在结束后自动回到该循环。',
    effectGoalLabel: '督学机制',
    effectGoalText: '【监督你】用规律敲击节奏打断心流外溢，激光红点把飘走的视线“钉”回学习区域。【监督别人】辅导孩子或看同学自习时，敲桌加指向比口头重复催促更直接，也不用你一直盯着替它喊。',
  }),
  buildSpec({
    id: 'rubric-review',
    category: 'supervisor',
    name: '红笔批卷',
    tagline: '按交付物验收，不打勾不放过',
    styleTag: '逐项验收',
    cycleMs: 6000,
    frames: [
      { row: 8, col: 1, beats: 3 },
      { row: 8, col: 3, beats: 3 },
      { row: 7, col: 3, beats: 3 },
      { row: 8, col: 1, beats: 2 },
      { row: 7, col: 3, beats: 3 },
      { row: 8, col: 1, beats: 2 },
      { row: 8, col: 5, beats: 3 },
      { row: 6, col: 2, beats: 2 },
      { row: 8, col: 5, beats: 5 },
      { row: 8, col: 2, beats: 3 },
      { row: 3, col: 1, beats: 3 },
      { row: 8, col: 0, beats: 2 },
      { row: 8, col: 1, beats: 3 },
      { row: 8, col: 0, beats: 3 },
    ],
    motion: [
      { u: 0, pose: { offsetX: 0, offsetY: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 6, pose: { offsetX: 2, offsetY: 1, rotateDeg: -2, scaleX: 1, scaleY: 0.98 } },
      { u: 9, pose: { offsetX: -3, offsetY: 2, rotateDeg: 2, scaleX: 1, scaleY: 1 } },
      { u: 11, pose: { offsetX: 0, offsetY: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 13, pose: { offsetX: 3, offsetY: 2, rotateDeg: -2, scaleX: 1, scaleY: 0.99 } },
      { u: 16, pose: { offsetX: 0, offsetY: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 19, pose: { offsetX: -2, offsetY: -4, rotateDeg: -4, scaleX: 1.03, scaleY: 1.03 } },
      { u: 21, pose: { offsetX: 0, offsetY: 2, rotateDeg: 0, scaleX: 1.04, scaleY: 0.96 } },
      { u: 29, pose: { offsetX: -3, offsetY: -2, rotateDeg: -2, scaleX: 1, scaleY: 1.02 } },
      { u: 32, pose: { offsetX: 0, offsetY: 0, rotateDeg: 0, scaleX: 1, scaleY: 1 } },
      { u: 35, pose: { offsetX: 1.2, offsetY: 1.6, rotateDeg: 2.2, scaleX: 1.02, scaleY: 0.98 } },
      { u: 38, pose: { offsetX: -0.5, offsetY: -0.4, rotateDeg: -0.6, scaleX: 0.995, scaleY: 1.006 } },
    ],
    staticFrame: { row: 8, col: 5 },
    entrance: {
      anticipation: { row: 8, col: 1 },
      air: { row: 3, col: 2 },
      land: { row: 8, col: 1 },
    },
    triggerText: '三点菜单点选后跳出展开「学习验收单」现场批卷；设为待机后每次进入空闲自动批阅一遍，也可在随机轮播中触发。',
    effectText: '身侧展开迷你三行验收单（微热身 / 专注小节 / 错题复盘），奶娃托腮审题→伸爪执笔，在旁侧依次写下前两道红勾；发现第三项空白后抬头一怔、摊手追问，红笔重重盖下一个红圈「？」，随即叉腰抱臂盯你，抬手点点空白处示意补上。',
    idleReasonText: '验收单上的勾与圈只是按固定剧本循环绘制的视觉符号，不读取真实打卡、不修改任务状态、不发 XP 或扣零食；一轮批完纸面收回再展开下一遍，与原生待机的循环属性完全一致。',
    effectGoalLabel: '督学机制',
    effectGoalText: '【监督你】把「学了一天好像很忙」的模糊感拉回具体产出，未勾项上的红圈「？」专门对治烂尾。【监督别人】检查同桌、孩子或小组成员任务单时，旁人一眼看懂哪两项过关、哪一项被要求返工。',
  }),
  buildSpec({
    id: 'pomodoro-sentinel',
    category: 'supervisor',
    name: '番茄督战',
    tagline: '计时环走完之前，谁也不准溜',
    styleTag: '专注站岗',
    cycleMs: 8000,
    frames: [
      { row: 8, col: 5, beats: 10 },
      { row: 8, col: 0, beats: 4 },
      { row: 8, col: 5, beats: 10 },
      { row: 8, col: 2, beats: 10 },
      { row: 8, col: 5, beats: 6 },
    ],
    motion: [
      { u: 0, pose: { rotateDeg: 0, offsetY: 0, scaleX: 1, scaleY: 1 } },
      { u: 5, pose: { rotateDeg: -0.6, offsetY: -0.9, scaleX: 0.992, scaleY: 1.012 } },
      { u: 10, pose: { rotateDeg: 0, offsetY: 0, scaleX: 1, scaleY: 1 } },
      { u: 12, pose: { rotateDeg: 3.5, offsetY: 2, scaleX: 1.015, scaleY: 0.982 } },
      { u: 14, pose: { rotateDeg: 0, offsetY: 0, scaleX: 1, scaleY: 1 } },
      { u: 21, pose: { rotateDeg: 0.8, offsetY: -0.9, scaleX: 0.992, scaleY: 1.012 } },
      { u: 28, pose: { rotateDeg: -1.5, offsetY: 0.2, scaleX: 1.008, scaleY: 0.994 } },
      { u: 34, pose: { rotateDeg: 0, offsetY: 0, scaleX: 1, scaleY: 1 } },
      { u: 37, pose: { rotateDeg: 3, offsetY: 2, scaleX: 1.014, scaleY: 0.984 } },
    ],
    staticFrame: { row: 8, col: 5 },
    entrance: {
      anticipation: { row: 8, col: 2 },
      air: { row: 0, col: 1 },
      land: { row: 8, col: 5 },
    },
    triggerText: '三点菜单点选后跳出叉腰上岗、头顶升起计时圆环；设为待机后只要处于空闲就持续站岗计时（视觉节拍），随机模式下亦会排岗。',
    effectText: '一反其他动作的“爱动”，奶娃叉腰纹丝不动地站岗，只偶尔换岗抱臂、沉稳颔首；头顶一枚极简圆环计时器沿刻度匀速走满一整圈，中央指针同步旋转，首尾两次颔首像在确认“这一段时间盯住了”。',
    idleReasonText: '计时圆环是 8 秒一圈循环的视觉沙漏，不启动真实番茄钟、不改动 `focusRunning`、不写入专注时长记录；专注真正开始时它让位给 `review` 陪读姿态，专注外继续站岗。',
    effectGoalLabel: '督学机制',
    effectGoalText: '【监督你】把“再坐五分钟就走”的时间承诺外化成看得见的圆环进度，奶娃不走你也不提前离席。【监督别人】放在线上自习室或共学会议一角，就是一枚所有人都能看到的活体专注哨兵。',
  }),
  buildSpec({
    id: 'recite-quiz',
    category: 'supervisor',
    name: '黑板抽背',
    tagline: '合上书写答案，拒绝假装看懂',
    styleTag: '主动回忆',
    cycleMs: 6000,
    frames: [
      { row: 6, col: 2, beats: 4 },
      { row: 3, col: 1, beats: 4 },
      { row: 8, col: 3, beats: 3 },
      { row: 7, col: 2, beats: 3 },
      { row: 3, col: 2, beats: 4 },
      { row: 8, col: 1, beats: 4 },
      { row: 8, col: 5, beats: 4 },
      { row: 3, col: 1, beats: 4 },
      { row: 8, col: 3, beats: 3 },
      { row: 8, col: 0, beats: 4 },
      { row: 6, col: 2, beats: 3 },
    ],
    motion: [
      { u: 0, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 4, pose: { rotateDeg: -2, offsetY: -1 } },
      { u: 8, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 10, pose: { rotateDeg: 2, offsetY: 1.5, scaleX: 1, scaleY: 0.99 } },
      { u: 11, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 14, pose: { rotateDeg: -3, offsetY: -2 } },
      { u: 18, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 20, pose: { rotateDeg: 3, offsetY: 1 } },
      { u: 22, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 26, pose: { rotateDeg: -4, offsetY: -2 } },
      { u: 30, pose: { rotateDeg: 0, offsetY: 0 } },
      { u: 34, pose: { rotateDeg: 3.5, offsetY: 2, scaleX: 1.015, scaleY: 0.985 } },
      { u: 36, pose: { rotateDeg: 0, offsetY: 0, scaleX: 1, scaleY: 1 } },
      { u: 38, pose: { rotateDeg: -0.8, offsetY: -0.8, scaleX: 0.994, scaleY: 1.01 } },
    ],
    staticFrame: { row: 6, col: 2 },
    entrance: {
      anticipation: { row: 8, col: 5 },
      air: { row: 3, col: 1 },
      land: { row: 6, col: 2 },
    },
    triggerText: '三点菜单点选后跳出小黑板开始三问抽查；设为待机后每次进入空闲循环发问，开启「随机轮播」时也会按轮换出现。',
    effectText: '奶娃侧身展开木框小黑板，用教鞭依次“啪、啪、啪”点向三行粉笔字：① 合上书这节讲了啥 → ② 核心公式能默写吗 → ③ 错题错在哪一步；每问一行奶娃在摊手发问/抬手点板与抱臂托腮倾听之间切换，三问结束颔首点头、粉笔灰飘落，再从头抽下一轮。',
    idleReasonText: '三道板书是固定的学习方法提醒（检索式回忆），不连接题库、不要求键盘输入作答、不做正误判定或计分；奶娃只是在空闲时间循环发问，随时可像普通待机一样被拖拽或抚摸打断。',
    effectGoalLabel: '督学机制',
    effectGoalText: '【监督你】用「输出倒逼输入」的主动回忆压力，戳破「盯着解析看觉得很熟」的熟练度错觉。【监督别人】像替家长或同桌配了一位不用休息的抽背小助教，旁人看着黑板也能替你提问抽查。',
  }),
];

export const NAIWA_IDLE_ACTION_MAP: Readonly<Record<NaiwaIdleActionId, NaiwaIdleActionSpec>> =
  Object.freeze(
    Object.fromEntries(NAIWA_IDLE_ACTION_SPECS.map((spec) => [spec.id, spec])) as Record<
      NaiwaIdleActionId,
      NaiwaIdleActionSpec
    >,
  );

export const NAIWA_ABSURD_IDLE_ACTIONS: readonly NaiwaIdleActionSpec[] =
  NAIWA_IDLE_ACTION_SPECS.filter((s) => s.category === 'absurd');

export const NAIWA_SUPERVISOR_IDLE_ACTIONS: readonly NaiwaIdleActionSpec[] =
  NAIWA_IDLE_ACTION_SPECS.filter((s) => s.category === 'supervisor');

export function isNaiwaIdleActionId(value: unknown): value is NaiwaIdleActionId {
  return (
    typeof value === 'string' &&
    (NAIWA_IDLE_ACTION_IDS as readonly string[]).includes(value)
  );
}

export function normalizePetIdleActionPreference(value: unknown): PetIdleActionPreference {
  if (value === 'default' || value === 'random' || isNaiwaIdleActionId(value)) {
    return value;
  }
  return 'default';
}

export function getNaiwaIdleActionSpec(id: NaiwaIdleActionId): NaiwaIdleActionSpec {
  return NAIWA_IDLE_ACTION_MAP[id];
}

export function getPetIdleActionPreferenceLabel(preference: PetIdleActionPreference): string {
  if (preference === 'default') return '经典待机';
  if (preference === 'random') return '随机轮播';
  return NAIWA_IDLE_ACTION_MAP[preference].name;
}

/** Picks a random action, avoiding back-to-back repetition of `excludeId` whenever possible. */
export function pickRandomNaiwaIdleAction(
  excludeId?: NaiwaIdleActionId | null,
  rng: () => number = Math.random,
): NaiwaIdleActionId {
  const pool = excludeId
    ? NAIWA_IDLE_ACTION_IDS.filter((id) => id !== excludeId)
    : NAIWA_IDLE_ACTION_IDS;
  const sample = typeof rng === 'function' ? rng() : 0;
  const raw = Number.isFinite(sample) ? sample : 0;
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(raw * pool.length)));
  return pool[index];
}

export function resolveIdleActionIdForPreference(
  preference: PetIdleActionPreference,
  currentId: NaiwaIdleActionId | null,
  rng: () => number = Math.random,
): NaiwaIdleActionId | null {
  if (preference === 'default') return null;
  if (preference === 'random') return pickRandomNaiwaIdleAction(currentId, rng);
  return preference;
}

/** Idle-slot home state shared by native idle and selected idle performances. */
export function resolveIdleHomeAnim(
  focusRunning: boolean,
  idleActionId: NaiwaIdleActionId | null,
): NaiwaAnimState {
  if (focusRunning) return 'review';
  return idleActionId ? 'idle-performance' : 'idle';
}

/** Piecewise keyframe evaluator over normalized pose channels. */
export function sampleNaiwaMotion(
  keyframes: NaiwaIdleActionSpec['motion'],
  localMs: number,
): NaiwaBodyPose {
  if (keyframes.length === 0) return { ...NEUTRAL_POSE };
  const last = keyframes[keyframes.length - 1];
  const t = Number.isFinite(localMs) ? localMs : 0;
  if (t <= keyframes[0].tMs) return { ...keyframes[0].pose };
  if (t >= last.tMs) return { ...last.pose };

  let i = 0;
  while (i < keyframes.length - 2 && t >= keyframes[i + 1].tMs) {
    i += 1;
  }
  const a = keyframes[i];
  const b = keyframes[i + 1];
  const span = Math.max(1e-6, b.tMs - a.tMs);
  const rawU = clamp01((t - a.tMs) / span);
  const u = a.ease === 'linear' ? rawU : smoothstep01(rawU);
  return {
    offsetX: a.pose.offsetX + (b.pose.offsetX - a.pose.offsetX) * u,
    offsetY: a.pose.offsetY + (b.pose.offsetY - a.pose.offsetY) * u,
    rotateDeg: a.pose.rotateDeg + (b.pose.rotateDeg - a.pose.rotateDeg) * u,
    scaleX: a.pose.scaleX + (b.pose.scaleX - a.pose.scaleX) * u,
    scaleY: a.pose.scaleY + (b.pose.scaleY - a.pose.scaleY) * u,
  };
}

export function resolveNaiwaIdleLoopPose(id: NaiwaIdleActionId, loopMs: number): NaiwaBodyPose {
  const spec = NAIWA_IDLE_ACTION_MAP[id];
  if (id === 'thunder-belly-laugh') {
    const wrapped = ((loopMs % spec.cycleMs) + spec.cycleMs) % spec.cycleMs;
    const laughEnvelope =
      Math.max(
        pulseWindow(wrapped, 0, 2040, 140),
        pulseWindow(wrapped, 2760, 4080, 140),
      ) || 0;
    const catchBreath =
      Math.max(
        pulseWindow(wrapped, 2040, 2760, 180) * 0.85,
        pulseWindow(wrapped, 4080, 4720, 200) * 0.55,
      ) || 0;
    const phase = (wrapped / spec.cycleMs) * Math.PI * 2;
    const heaveSin = Math.sin(phase * 6);
    return {
      offsetX: Math.sin(phase * 17) * 3.5 * laughEnvelope,
      offsetY:
        -Math.abs(Math.sin(phase * 29)) * 7 * laughEnvelope +
        heaveSin * 1.4 * catchBreath,
      rotateDeg:
        (Math.sin(phase * 19) * 10 + Math.sin(phase * 31) * 3) * laughEnvelope +
        heaveSin * 1.6 * catchBreath,
      scaleX:
        1 +
        Math.sin(phase * 23) * 0.045 * laughEnvelope +
        heaveSin * 0.018 * catchBreath,
      scaleY:
        1 -
        Math.sin(phase * 23) * 0.06 * laughEnvelope -
        heaveSin * 0.018 * catchBreath,
    };
  }
  return sampleNaiwaMotion(spec.motion, loopMs);
}

export function resolveNaiwaIdleLoopFrame(
  id: NaiwaIdleActionId,
  loopMs: number,
): NaiwaSpritePoseRef {
  const spec = NAIWA_IDLE_ACTION_MAP[id];
  const wrapped = ((loopMs % spec.cycleMs) + spec.cycleMs) % spec.cycleMs;
  for (const frame of spec.frames) {
    if (wrapped >= frame.startMs && wrapped < frame.endMs) {
      return { row: frame.row, col: frame.col };
    }
  }
  const last = spec.frames[spec.frames.length - 1];
  return { row: last.row, col: last.col };
}

export interface NaiwaIdlePlayback {
  phase: 'entrance' | 'loop';
  row: number;
  col: number;
  pose: NaiwaBodyPose;
  cycleProgress: number;
}

/**
 * Unified jump-out entrance + persistent idle loop evaluator.
 * - `elapsedMs < 620ms`: anticipation crouch -> parabolic leap (up to `entranceHeightPx`) -> landing squash.
 * - `elapsedMs >= 620ms`: self-contained looping idle choreography (cycle length = spec.cycleMs).
 */
export function resolveNaiwaIdlePlayback(
  id: NaiwaIdleActionId,
  elapsedMs: number,
  options?: { entranceHeightPx?: number },
): NaiwaIdlePlayback {
  const spec = NAIWA_IDLE_ACTION_MAP[id];
  const t = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const height = Math.max(0, Math.min(80, options?.entranceHeightPx ?? 40));

  if (t < NAIWA_IDLE_ENTRANCE_MS) {
    const ANTICIPATION_END = 95;
    const FLIGHT_END = 495;
    const ANTICIPATION_END_SX = 1.1;
    const ANTICIPATION_END_SY = 0.86;
    const loopStartPose = resolveNaiwaIdleLoopPose(id, 0);

    if (t < ANTICIPATION_END) {
      const u = t / ANTICIPATION_END;
      return {
        phase: 'entrance',
        row: spec.entrance.anticipation.row,
        col: spec.entrance.anticipation.col,
        pose: {
          offsetX: 0,
          offsetY: 0,
          rotateDeg: 0,
          scaleX: 1 + (ANTICIPATION_END_SX - 1) * u,
          scaleY: 1 + (ANTICIPATION_END_SY - 1) * u,
        },
        cycleProgress: 0,
      };
    }
    if (t < FLIGHT_END) {
      const u = (t - ANTICIPATION_END) / (FLIGHT_END - ANTICIPATION_END);
      const easeU = smoothstep01(u);
      const arc = -height * 4 * u * (1 - u);
      const oneMinusU = 1 - u;
      const squashDecay = oneMinusU * oneMinusU * oneMinusU;
      const stretch = Math.sin(Math.PI * u) * 0.08;
      return {
        phase: 'entrance',
        row: spec.entrance.air.row,
        col: spec.entrance.air.col,
        pose: {
          offsetX: loopStartPose.offsetX * easeU,
          offsetY: loopStartPose.offsetY * easeU + arc,
          rotateDeg: loopStartPose.rotateDeg * easeU,
          scaleX:
            loopStartPose.scaleX +
            (ANTICIPATION_END_SX - loopStartPose.scaleX) * squashDecay -
            stretch * 0.7,
          scaleY:
            loopStartPose.scaleY +
            (ANTICIPATION_END_SY - loopStartPose.scaleY) * squashDecay +
            stretch,
        },
        cycleProgress: 0,
      };
    }
    const u = (t - FLIGHT_END) / (NAIWA_IDLE_ENTRANCE_MS - FLIGHT_END);
    const s = Math.sin(Math.PI * u);
    return {
      phase: 'entrance',
      row: spec.entrance.land.row,
      col: spec.entrance.land.col,
      pose: {
        offsetX: loopStartPose.offsetX,
        offsetY: loopStartPose.offsetY,
        rotateDeg: loopStartPose.rotateDeg,
        scaleX: loopStartPose.scaleX + 0.11 * s,
        scaleY: loopStartPose.scaleY - 0.12 * s,
      },
      cycleProgress: 0,
    };
  }

  const loopMs = (t - NAIWA_IDLE_ENTRANCE_MS) % spec.cycleMs;
  const frame = resolveNaiwaIdleLoopFrame(id, loopMs);
  return {
    phase: 'loop',
    row: frame.row,
    col: frame.col,
    pose: resolveNaiwaIdleLoopPose(id, loopMs),
    cycleProgress: loopMs / spec.cycleMs,
  };
}

/** Convenience alias matching the domain term used across UI copy. */
export const NAIWA_IDLE_ACTIONS = NAIWA_IDLE_ACTION_SPECS;
