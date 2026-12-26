import {
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Drama,
  Flame,
  Ghost,
  Gavel,
  Info,
  Laugh,
  Presentation,
  RotateCcw,
  Shuffle,
  Timer,
  Waves,
} from 'lucide-react';
import { useState, type ComponentType } from 'react';
import {
  NAIWA_ABSURD_IDLE_ACTIONS,
  NAIWA_SUPERVISOR_IDLE_ACTIONS,
  getNaiwaIdleActionSpec,
  getPetIdleActionPreferenceLabel,
  normalizePetIdleActionPreference,
} from './naiwaIdleActions';
import type {
  NaiwaIdleActionId,
  PetIdleActionPreference,
} from './types';
import type { NaiwaIdleActionSpec } from './naiwaIdleActions';

export interface NaiwaIdleActionModuleProps {
  preference?: PetIdleActionPreference;
  activeIdleActionId?: NaiwaIdleActionId | null;
  onSelectIdleAction: (preference: PetIdleActionPreference) => void;
  defaultExpanded?: boolean;
}

const ACTION_ICONS: Record<NaiwaIdleActionId, ComponentType<{ className?: string }>> = {
  'melt-puddle': Waves,
  'thunder-belly-laugh': Laugh,
  'gravity-off': RotateCcw,
  'soul-drift': Ghost,
  'noodle-master': Flame,
  'patrol-inspect': Compass,
  'focus-gavel': Gavel,
  'rubric-review': ClipboardCheck,
  'pomodoro-sentinel': Timer,
  'recite-quiz': Presentation,
};

const ACTION_ICON_TONES: Record<NaiwaIdleActionId, string> = {
  'melt-puddle': 'text-amber-600 dark:text-amber-300',
  'thunder-belly-laugh': 'text-orange-600 dark:text-orange-300',
  'gravity-off': 'text-sky-600 dark:text-sky-300',
  'soul-drift': 'text-teal-600 dark:text-teal-300',
  'noodle-master': 'text-rose-600 dark:text-rose-300',
  'patrol-inspect': 'text-sky-700 dark:text-sky-300',
  'focus-gavel': 'text-amber-700 dark:text-amber-300',
  'rubric-review': 'text-red-600 dark:text-red-300',
  'pomodoro-sentinel': 'text-emerald-700 dark:text-emerald-300',
  'recite-quiz': 'text-emerald-800 dark:text-emerald-200',
};

function renderIdleRow(
  spec: NaiwaIdleActionSpec,
  isActive: boolean,
  isInspected: boolean,
  onSelect: (id: NaiwaIdleActionId) => void,
  onInspect: (id: NaiwaIdleActionId) => void,
) {
  const Icon = ACTION_ICONS[spec.id];
  const toneClass = ACTION_ICON_TONES[spec.id];

  return (
    <div key={spec.id} className="flex items-stretch gap-1">
      <button
        type="button"
        data-naiwa-idle-action={spec.id}
        aria-pressed={isActive}
        title={`${spec.name} · 点选后立即跳出演示并设为待机`}
        onClick={() => onSelect(spec.id)}
        className={`flex min-h-[36px] min-w-0 flex-1 items-center gap-2 rounded-xl px-2 py-1.5 text-left transition-colors ${
          isActive
            ? 'bg-emerald-500/12 text-[var(--color-foreground)] dark:bg-emerald-400/14'
            : 'text-[var(--color-foreground)] hover:bg-[var(--ds-subtle-hover)]'
        }`}
      >
        <Icon className={`h-3.5 w-3.5 shrink-0 ${toneClass}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12px] font-medium leading-tight">{spec.name}</span>
          <span className="mt-0.5 block truncate text-[10.5px] font-normal text-[var(--color-muted-foreground)]">
            {spec.styleTag}
          </span>
        </span>
        {isActive && (
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        )}
      </button>
      <button
        type="button"
        data-naiwa-idle-info={spec.id}
        aria-label={`查看「${spec.name}」的触发方式与待机说明`}
        aria-pressed={isInspected}
        title="查看触发方式、表现效果与为何属于待机"
        onClick={() => onInspect(spec.id)}
        className={`inline-flex w-7 shrink-0 items-center justify-center rounded-xl transition-colors ${
          isInspected
            ? 'bg-[var(--ds-subtle-hover)] text-[var(--color-foreground)]'
            : 'text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]'
        }`}
      >
        <Info className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/**
 * 「待机动作」module inside Naiwa's three-dot quick menu.
 * Parallel to poem & snack modules; lets the user browse 5 absurd + 5 supervisory idle actions,
 * inspect each action's trigger / effect / idle rationale, and immediately jump out & perform it.
 */
export function NaiwaIdleActionModule({
  preference = 'default',
  activeIdleActionId = null,
  onSelectIdleAction,
  defaultExpanded = false,
}: NaiwaIdleActionModuleProps) {
  const normalizedPref = normalizePetIdleActionPreference(preference);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [inspectedId, setInspectedId] = useState<NaiwaIdleActionId>(() =>
    activeIdleActionId ?? NAIWA_ABSURD_IDLE_ACTIONS[0].id,
  );

  const handleSelect = (id: NaiwaIdleActionId) => {
    setInspectedId(id);
    onSelectIdleAction(id);
  };

  const inspectedSpec = getNaiwaIdleActionSpec(inspectedId);
  const InspectedIcon = ACTION_ICONS[inspectedId];

  return (
    <div className="my-0.5 rounded-2xl" data-naiwa-module="idle-actions">
      <button
        type="button"
        data-naiwa-action="idle-actions"
        aria-expanded={expanded}
        aria-controls="naiwa-idle-action-panel"
        onClick={() => setExpanded((prev) => !prev)}
        className={`flex min-h-[38px] w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-[12.5px] font-medium transition-colors ${
          expanded
            ? 'bg-[var(--ds-subtle-hover)] text-[var(--color-foreground)]'
            : 'text-[var(--color-foreground)] hover:bg-[var(--ds-subtle-hover)]'
        }`}
      >
        <Drama className="h-4 w-4 shrink-0 text-violet-700 dark:text-violet-300" />
        <span className="shrink-0">待机动作</span>
        <span className="min-w-0 flex-1 truncate text-right text-[11px] font-normal text-[var(--color-muted-foreground)]">
          {getPetIdleActionPreferenceLabel(normalizedPref)}
        </span>
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]" />
        )}
      </button>

      {expanded && (
        <div
          id="naiwa-idle-action-panel"
          role="region"
          aria-label="待机动作模组"
          data-naiwa-idle-panel="true"
          className="mt-1.5 rounded-2xl border border-[var(--ds-hairline)] bg-black/[0.02] p-2 dark:bg-white/[0.03]"
        >
          {/* Mode presets: native default vs non-repeating random rotation */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              data-naiwa-idle-preset="default"
              aria-pressed={normalizedPref === 'default'}
              onClick={() => onSelectIdleAction('default')}
              className={`flex min-h-[30px] items-center justify-center gap-1 rounded-xl border px-2 py-1 text-[11.5px] font-medium transition-colors ${
                normalizedPref === 'default'
                  ? 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-400/14 dark:text-emerald-200'
                  : 'border-[var(--ds-hairline)] text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]'
              }`}
            >
              {normalizedPref === 'default' && <Check className="h-3 w-3" />}
              经典默认
            </button>
            <button
              type="button"
              data-naiwa-idle-preset="random"
              aria-pressed={normalizedPref === 'random'}
              onClick={() => onSelectIdleAction('random')}
              className={`flex min-h-[30px] items-center justify-center gap-1 rounded-xl border px-2 py-1 text-[11.5px] font-medium transition-colors ${
                normalizedPref === 'random'
                  ? 'border-emerald-600/35 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/35 dark:bg-emerald-400/14 dark:text-emerald-200'
                  : 'border-[var(--ds-hairline)] text-[var(--color-muted-foreground)] hover:bg-[var(--ds-subtle-hover)] hover:text-[var(--color-foreground)]'
              }`}
            >
              <Shuffle className="h-3 w-3" />
              随机轮播
            </button>
          </div>

          <p className="mt-1.5 px-0.5 text-[10.5px] leading-snug text-[var(--color-muted-foreground)]">
            点选立即跳出演示并常驻待机 · 不耗零食/不加 XP · 专注时自动让位
          </p>

          {/* Scrollable 10-action list grouped into 5 absurd + 5 formal supervision */}
          <div className="mt-1.5 max-h-[min(42vh,286px)] space-y-2 overflow-y-auto pr-0.5">
            <div>
              <div
                data-naiwa-idle-group="absurd"
                className="mb-1 flex items-center justify-between px-1.5 text-[10.5px] font-semibold text-[var(--color-muted-foreground)]"
              >
                <span>猎奇搞笑 · 离谱待机</span>
                <span className="rounded-full bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  5 个
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                {NAIWA_ABSURD_IDLE_ACTIONS.map((spec) =>
                  renderIdleRow(
                    spec,
                    activeIdleActionId === spec.id || normalizedPref === spec.id,
                    inspectedId === spec.id,
                    handleSelect,
                    setInspectedId,
                  ),
                )}
              </div>
            </div>

            <div>
              <div
                data-naiwa-idle-group="supervisor"
                className="mb-1 flex items-center justify-between px-1.5 text-[10.5px] font-semibold text-[var(--color-muted-foreground)]"
              >
                <span>正式督学 · 监督自己与他人</span>
                <span className="rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                  5 个
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                {NAIWA_SUPERVISOR_IDLE_ACTIONS.map((spec) =>
                  renderIdleRow(
                    spec,
                    activeIdleActionId === spec.id || normalizedPref === spec.id,
                    inspectedId === spec.id,
                    handleSelect,
                    setInspectedId,
                  ),
                )}
              </div>
            </div>
          </div>

          {/* Explicit explanation card: 触发方式 / 表现效果 / 为何属于待机 / 督学或离谱机制 */}
          <div
            data-naiwa-idle-detail={inspectedSpec.id}
            className="mt-2 space-y-1.5 rounded-xl border border-[var(--ds-hairline)] bg-[var(--color-card)]/70 p-2 text-[10.5px] leading-relaxed"
          >
            <div className="flex items-center gap-1.5">
              <InspectedIcon className={`h-3.5 w-3.5 shrink-0 ${ACTION_ICON_TONES[inspectedId]}`} />
              <span className="truncate font-semibold text-[11.5px] text-[var(--color-foreground)]">
                {inspectedSpec.name}
              </span>
              <span className="ml-auto shrink-0 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--color-muted-foreground)] dark:bg-white/[0.08]">
                {inspectedSpec.category === 'absurd' ? '猎奇搞笑' : '正式督学'} ·{' '}
                {(inspectedSpec.cycleMs / 1000).toFixed(1)}s 循环
              </span>
            </div>
            <p className="text-[10px] font-medium text-[var(--color-foreground)]/80">
              {inspectedSpec.tagline}
            </p>
            <p className="text-[var(--color-muted-foreground)]">
              <span className="font-semibold text-[var(--color-foreground)]">触发方式：</span>
              {inspectedSpec.triggerText}
            </p>
            <p className="text-[var(--color-muted-foreground)]">
              <span className="font-semibold text-[var(--color-foreground)]">表现效果：</span>
              {inspectedSpec.effectText}
            </p>
            <p className="text-[var(--color-muted-foreground)]">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">为何属于待机：</span>
              {inspectedSpec.idleReasonText}
            </p>
            <p className="text-[var(--color-muted-foreground)]">
              <span className="font-semibold text-[var(--color-foreground)]">{inspectedSpec.effectGoalLabel}：</span>
              {inspectedSpec.effectGoalText}
            </p>
          </div>

          <p className="mt-1.5 px-0.5 text-[10px] leading-snug text-[var(--color-muted-foreground)]">
            共同待机规则：循环无完成态、让位专注陪读、临时互动结束后自动归位；点「经典默认」恢复原生呼吸与视线追随。
          </p>
        </div>
      )}
    </div>
  );
}

export default NaiwaIdleActionModule;
