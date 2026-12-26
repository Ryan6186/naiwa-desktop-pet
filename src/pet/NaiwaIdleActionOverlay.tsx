import { useId, type CSSProperties } from 'react';
import {
  NAIWA_IDLE_ENTRANCE_MS,
  getNaiwaIdleActionSpec,
} from './naiwaIdleActions';
import type { NaiwaIdleActionId } from './types';

export interface NaiwaIdleActionOverlayProps {
  actionId: NaiwaIdleActionId;
  /** Mirrors large props to the inner side of the screen when Naiwa is docked near the right edge. */
  alignRight?: boolean;
  /** Pauses all CSS prop clocks when the document is hidden (matches the rAF pause rule). */
  paused?: boolean;
  /** Hide visually while the menu is open WITHOUT unmounting, preserving CSS/rAF phase lock. */
  menuOpen?: boolean;
  /**
   * Synchronized CSS phase delay (ms). Defaults to `NAIWA_IDLE_ENTRANCE_MS` (620ms) when playing
   * an entrance leap, or `0` when mounting directly into loop phase (persisted initial action).
   */
  delayMs?: number;
}

/** Sanitize a React `useId()` string into a clean SVG ID segment (`[a-zA-Z0-9_-]`). */
export function sanitizeSvgInstanceId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'inst';
}

/**
 * Ambient "Warm Frosted Miniature Diorama" prop & particle layer for all 10 Naiwa idle performances.
 * All motion runs on GPU-composited CSS keyframes clocked by `--naiwa-fx-cycle` and synchronized via
 * `--naiwa-fx-delay` (`--naiwa-prop-delay` alias), scaling cleanly with `--naiwa-scale` across 65%–165%.
 * Every SVG gradient definition and `url(#...)` reference is prefixed with React `useId()` so multiple
 * instances never collide in the DOM.
 */
export function NaiwaIdleActionOverlay({
  actionId,
  alignRight = true,
  paused = false,
  menuOpen = false,
  delayMs = NAIWA_IDLE_ENTRANCE_MS,
}: NaiwaIdleActionOverlayProps) {
  const spec = getNaiwaIdleActionSpec(actionId);
  const instanceToken = sanitizeSvgInstanceId(useId());
  const svgId = (localId: string) => `nw-${instanceToken}-${localId}`;
  const safeDelayMs = Number.isFinite(delayMs) ? Math.round(delayMs) : NAIWA_IDLE_ENTRANCE_MS;
  const style = {
    '--naiwa-fx-cycle': `${spec.cycleMs}ms`,
    '--naiwa-fx-delay': `${safeDelayMs}ms`,
    '--naiwa-prop-delay': `${safeDelayMs}ms`,
  } as CSSProperties;

  return (
    <div
      className="ds-naiwa-idle-fx"
      data-naiwa-idle-fx={actionId}
      data-diorama="warm-frosted-v2"
      data-align={alignRight ? 'right' : 'left'}
      data-paused={paused ? 'true' : 'false'}
      data-menu-open={menuOpen ? 'true' : 'false'}
      data-fx-delay-ms={String(safeDelayMs)}
      style={style}
      aria-hidden="true"
    >
      <div className="ds-naiwa-idle-fx-stage">
        {/* Short-lived frosted name caption (fades out completely; opacity 0 by default) */}
        <div className="ds-naiwa-idle-fx-tag">
          <span className={`ds-naiwa-idle-fx-dot is-${spec.category}`} />
          <span>{spec.name}</span>
        </div>

        {renderActionParts(actionId, svgId)}
      </div>
    </div>
  );
}

/** Shared beveled enamel 4-point star miniature used across dizzy-recovery actions. */
function DioramaStarSvg({ className, idPrefix }: { className: string; idPrefix: string }) {
  return (
    <svg
      className={className}
      width="18"
      height="18"
      viewBox="0 0 22 22"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${idPrefix}-grad`} x1="3" y1="2" x2="19" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="52%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M11 2.2L13.5 8.5L19.8 11L13.5 13.5L11 19.8L8.5 13.5L2.2 11L8.5 8.5L11 2.2Z"
        fill={`url(#${idPrefix}-grad)`}
        stroke="#92400E"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M11 5.2L12.3 8.8L15.4 10"
        stroke="#FFFBEB"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeOpacity="0.88"
      />
    </svg>
  );
}

function renderActionParts(actionId: NaiwaIdleActionId, svgId: (localId: string) => string) {
  switch (actionId) {
    /* 1. 一滩蛙饼 — Sculpted butter-honey viscous puddle, glossy dome bubbles & starburst droplets */
    case 'melt-puddle':
      return (
        <>
          <svg
            className="ds-fx-melt-pool"
            width="124"
            height="34"
            viewBox="0 0 124 34"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={svgId('melt-pool-grad')} cx="50%" cy="46%" r="54%">
                <stop offset="0%" stopColor="#FEF3C7" stopOpacity="0.95" />
                <stop offset="48%" stopColor="#FBBF24" stopOpacity="0.82" />
                <stop offset="85%" stopColor="#D97706" stopOpacity="0.56" />
                <stop offset="100%" stopColor="#B45309" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={svgId('melt-rim-grad')} x1="18" y1="8" x2="104" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.92" />
                <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.5" />
                <stop offset="100%" stopColor="#B45309" stopOpacity="0.65" />
              </linearGradient>
            </defs>
            <ellipse cx="62" cy="21" rx="56" ry="10.5" fill={`url(#${svgId('melt-pool-grad')})`} />
            <path
              d="M15 20.5C15 14.4 33.5 11.2 58 11.4C76.5 11.6 93 13 103.5 16.2C110 18.2 110.5 22.8 101 25.4C89.5 28.6 67 29.5 46 28.8C26.5 28.2 15 24.8 15 20.5Z"
              fill={`url(#${svgId('melt-pool-grad')})`}
              stroke={`url(#${svgId('melt-rim-grad')})`}
              strokeWidth="1.8"
            />
            <path
              d="M27 17.5C36 14.8 53 14 68 14.6"
              stroke="#FFFBEB"
              strokeWidth="2"
              strokeLinecap="round"
              strokeOpacity="0.86"
            />
            <path
              d="M84 16.6C91 17.4 96.5 18.8 98.5 20.2"
              stroke="#FFFBEB"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeOpacity="0.72"
            />
          </svg>

          {(['b1', 'b2', 'b3'] as const).map((cls, idx) => (
            <svg
              key={cls}
              className={`ds-fx-melt-bubble ${cls}`}
              width={idx === 0 ? 14 : idx === 1 ? 11 : 9}
              height={idx === 0 ? 14 : idx === 1 ? 11 : 9}
              viewBox="0 0 22 22"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id={svgId(`melt-bub-${cls}`)} cx="35%" cy="32%" r="65%">
                  <stop offset="0%" stopColor="#FFFBEB" stopOpacity="0.96" />
                  <stop offset="55%" stopColor="#FDE047" stopOpacity="0.68" />
                  <stop offset="100%" stopColor="#D97706" stopOpacity="0.85" />
                </radialGradient>
              </defs>
              <circle
                cx="11"
                cy="11"
                r="8.2"
                fill={`url(#${svgId(`melt-bub-${cls}`)})`}
                stroke="#B45309"
                strokeWidth="1.8"
              />
              <path
                d="M7.5 8.5C8.5 6.8 10.6 6.2 12.6 6.6"
                stroke="#FFFFFF"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeOpacity="0.92"
              />
            </svg>
          ))}

          {(['s1', 's2', 's3'] as const).map((cls) => (
            <svg
              key={cls}
              className={`ds-fx-pop-spark ${cls}`}
              width="14"
              height="14"
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={svgId(`melt-spark-${cls}`)} x1="2" y1="2" x2="16" y2="16" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FEF9C3" />
                  <stop offset="55%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#EA580C" />
                </linearGradient>
              </defs>
              <path
                d="M9 1.6L11 7L16.4 9L11 11L9 16.4L7 11L1.6 9L7 7L9 1.6Z"
                fill={`url(#${svgId(`melt-spark-${cls}`)})`}
                stroke="#9A3412"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
            </svg>
          ))}
        </>
      );

    /* 2. 雷霆肚笑 — Concentric frosted acoustic wave rings & enameled comic laugh medallions */
    case 'thunder-belly-laugh':
      return (
        <>
          {(['r1', 'r2', 'r3', 'r4', 'r5', 'r6'] as const).map((cls) => (
            <svg
              key={cls}
              className={`ds-fx-laugh-ring ${cls}`}
              width="62"
              height="62"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={svgId(`laugh-ring-${cls}`)} x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#FDE047" />
                  <stop offset="50%" stopColor="#FB923C" />
                  <stop offset="100%" stopColor="#EA580C" />
                </linearGradient>
              </defs>
              <circle
                cx="32"
                cy="32"
                r="25"
                stroke={`url(#${svgId(`laugh-ring-${cls}`)})`}
                strokeWidth="2.1"
                strokeDasharray="24 8 10 8"
                strokeLinecap="round"
              />
              <circle
                cx="32"
                cy="32"
                r="19"
                stroke="#FFF7ED"
                strokeOpacity="0.65"
                strokeWidth="1.4"
                strokeDasharray="12 14"
                strokeLinecap="round"
              />
            </svg>
          ))}
          {(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const).map((cls) => (
            <span key={cls} className={`ds-fx-ha ${cls}`}>
              <svg className="ds-fx-ha-burst" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <defs>
                  <radialGradient id={svgId(`laugh-badge-${cls}`)} cx="38%" cy="30%" r="72%">
                    <stop offset="0%" stopColor="#FFFBEB" />
                    <stop offset="58%" stopColor="#FEF3C7" />
                    <stop offset="100%" stopColor="#FDBA74" />
                  </radialGradient>
                </defs>
                <path
                  d="M14 2.2L17.4 5.5L22.1 5.9L22.5 10.6L25.8 14L22.5 17.4L22.1 22.1L17.4 22.5L14 25.8L10.6 22.5L5.9 22.1L5.5 17.4L2.2 14L5.5 10.6L5.9 5.9L10.6 5.5L14 2.2Z"
                  fill={`url(#${svgId(`laugh-badge-${cls}`)})`}
                  stroke="#C2410C"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="ds-fx-ha-char">哈</span>
            </span>
          ))}
        </>
      );

    /* 3. 重力掉线 — Anti-gravity diorama field: levitating crystal orb, wooden desk block, chevrons & enamel stars */
    case 'gravity-off':
      return (
        <>
          <svg
            className="ds-fx-gravity-arrows"
            width="160"
            height="138"
            viewBox="0 0 160 138"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('grav-arrow')} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#7DD3FC" />
                <stop offset="55%" stopColor="#0EA5E9" />
                <stop offset="100%" stopColor="#0369A1" />
              </linearGradient>
              <radialGradient id={svgId('grav-orb')} cx="35%" cy="30%" r="68%">
                <stop offset="0%" stopColor="#F0F9FF" />
                <stop offset="55%" stopColor="#7DD3FC" />
                <stop offset="100%" stopColor="#0284C7" />
              </radialGradient>
              <linearGradient id={svgId('grav-cube')} x1="10" y1="16" x2="26" y2="34" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="55%" stopColor="#FBBF24" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>

            {/* Left levitation chevron column */}
            <g className="ga ga1">
              <path
                d="M22 88V52"
                stroke={`url(#${svgId('grav-arrow')})`}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray="4 4"
              />
              <path
                d="M14 58L22 48L30 58"
                stroke={`url(#${svgId('grav-arrow')})`}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M16.5 67L22 60.5L27.5 67"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Right levitation chevron column */}
            <g className="ga ga2">
              <path
                d="M138 98V60"
                stroke={`url(#${svgId('grav-arrow')})`}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray="4 4"
              />
              <path
                d="M130 66L138 56L146 66"
                stroke={`url(#${svgId('grav-arrow')})`}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M132.5 76L138 69.5L143.5 76"
                stroke="#38BDF8"
                strokeOpacity="0.65"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>

            {/* Floating frosted crystal sphere with orbital ring */}
            <g className="ga ga3">
              <ellipse
                cx="134"
                cy="30"
                rx="13"
                ry="4.2"
                stroke="#38BDF8"
                strokeWidth="1.4"
                strokeOpacity="0.7"
                transform="rotate(-16 134 30)"
              />
              <circle cx="134" cy="30" r="7.2" fill={`url(#${svgId('grav-orb')})`} stroke="#0369A1" strokeWidth="1.8" />
              <path d="M131 27C132 25.6 133.8 25.2 135.4 25.6" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
            </g>

            {/* Floating miniature wooden eraser cube */}
            <g className="ga ga4" transform="rotate(16 20 26)">
              <rect
                x="13"
                y="19"
                width="14"
                height="14"
                rx="3.5"
                fill={`url(#${svgId('grav-cube')})`}
                stroke="#92400E"
                strokeWidth="1.8"
              />
              <path d="M16 22.5H24" stroke="#FFFBEB" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.88" />
            </g>

            {/* Subtle anti-gravity floor arc ripples */}
            <path
              d="M46 124C62 117 98 117 114 124"
              stroke="#38BDF8"
              strokeOpacity="0.48"
              strokeWidth="1.6"
              strokeDasharray="5 5"
              strokeLinecap="round"
            />
          </svg>
          <span className="ds-fx-gravity-pill">
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M6 10V2.5M6 2.5L3 5.5M6 2.5L9 5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>重力已离线</span>
          </span>
          <DioramaStarSvg className="ds-fx-dizzy-star st1" idPrefix={svgId('grav-st1')} />
          <DioramaStarSvg className="ds-fx-dizzy-star st2" idPrefix={svgId('grav-st2')} />
          <DioramaStarSvg className="ds-fx-dizzy-star st3" idPrefix={svgId('grav-st3')} />
        </>
      );

    /* 4. 灵魂出窍 — Glowing twin-ribbon ectoplasmic tether, celestial double halo & frosted cloud tag */
    case 'soul-drift':
      return (
        <>
          <svg
            className="ds-fx-soul-tether"
            width="128"
            height="136"
            viewBox="0 0 128 136"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('soul-ribbon')} x1="64" y1="126" x2="64" y2="16" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#99F6E4" stopOpacity="0.15" />
                <stop offset="48%" stopColor="#2DD4BF" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#CCFBF1" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <path
              className="ds-fx-soul-tether-glow"
              d="M64 124 C 24 96, 102 62, 64 20"
              stroke={`url(#${svgId('soul-ribbon')})`}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeOpacity="0.34"
            />
            <path
              className="ds-fx-soul-tether-path"
              d="M64 124 C 24 96, 102 62, 64 20"
              stroke={`url(#${svgId('soul-ribbon')})`}
              strokeWidth="1.9"
              strokeDasharray="4 5"
              strokeLinecap="round"
            />
            <circle cx="46" cy="90" r="2.8" fill="#CCFBF1" stroke="#0D9488" strokeWidth="1.4" />
            <circle cx="82" cy="56" r="2.4" fill="#99F6E4" stroke="#0D9488" strokeWidth="1.3" />
            <circle cx="56" cy="36" r="2" fill="#F0FDFA" stroke="#14B8A6" strokeWidth="1.2" />
          </svg>
          <div className="ds-fx-soul-ghost">
            <svg className="ds-fx-soul-halo" width="38" height="16" viewBox="0 0 38 16" fill="none" aria-hidden="true">
              <defs>
                <linearGradient id={svgId('soul-halo-grad')} x1="4" y1="8" x2="34" y2="8" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#99F6E4" />
                  <stop offset="50%" stopColor="#F0FDFA" />
                  <stop offset="100%" stopColor="#2DD4BF" />
                </linearGradient>
              </defs>
              <ellipse cx="19" cy="8.5" rx="14.5" ry="4.5" stroke="#0D9488" strokeWidth="3.2" strokeOpacity="0.38" />
              <ellipse cx="19" cy="8.5" rx="14.5" ry="4.5" stroke={`url(#${svgId('soul-halo-grad')})`} strokeWidth="2" />
              <path d="M12 6.6C15 5.4 21 5.3 25 6.4" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.9" />
            </svg>
            <span className="ds-fx-soul-sprite" />
          </div>
          <span className="ds-fx-soul-bubble">
            <span className="ds-fx-soul-dot" />
            <span>肉身挂机中…</span>
          </span>
        </>
      );

    /* 5. 拉面甩飞 — Outlined artisan wheat-dough ribbons, flour puffs & sesame-scallion splat nest */
    case 'noodle-master':
      return (
        <>
          <svg
            className="ds-fx-noodle-strand"
            width="176"
            height="96"
            viewBox="0 0 176 96"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('noodle-dough')} x1="36" y1="36" x2="140" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="48%" stopColor="#FDE68A" />
                <stop offset="100%" stopColor="#EAB308" />
              </linearGradient>
              <linearGradient id={svgId('noodle-dough2')} x1="40" y1="44" x2="136" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="55%" stopColor="#F5D085" />
                <stop offset="100%" stopColor="#CA8A04" />
              </linearGradient>
            </defs>
            {/* Caramel contour outlines behind wheat strands */}
            <path d="M40 54 C 62 34, 114 34, 136 54" stroke="#92400E" strokeWidth="8.2" strokeLinecap="round" />
            <path d="M40 54 C 62 34, 114 34, 136 54" stroke={`url(#${svgId('noodle-dough')})`} strokeWidth="4.8" strokeLinecap="round" />
            <path d="M52 46 C 72 37, 102 37, 122 46" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.82" strokeLinecap="round" />

            <path d="M42 60 C 66 44, 110 44, 134 60" stroke="#78350F" strokeWidth="6.8" strokeLinecap="round" />
            <path d="M42 60 C 66 44, 110 44, 134 60" stroke={`url(#${svgId('noodle-dough2')})`} strokeWidth="3.6" strokeLinecap="round" />

            {/* Delicate flour dust motes */}
            <circle cx="34" cy="40" r="2.6" fill="#FFFBEB" fillOpacity="0.88" stroke="#D97706" strokeWidth="1.1" />
            <circle cx="144" cy="42" r="2.2" fill="#FFFBEB" fillOpacity="0.88" stroke="#D97706" strokeWidth="1.1" />
            <circle cx="90" cy="28" r="2" fill="#FEF3C7" fillOpacity="0.9" />
          </svg>

          <svg
            className="ds-fx-face-noodle"
            width="84"
            height="58"
            viewBox="0 0 84 58"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('noodle-splat')} x1="12" y1="8" x2="68" y2="50" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FFFBEB" />
                <stop offset="52%" stopColor="#FDE68A" />
                <stop offset="100%" stopColor="#E6B655" />
              </linearGradient>
            </defs>
            <path
              d="M15 22 C 26 7, 56 9, 63 23 C 70 38, 34 43, 29 28 C 24 15, 56 15, 54 32 C 52 47, 20 45, 24 36"
              stroke="#78350F"
              strokeWidth="7.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M15 22 C 26 7, 56 9, 63 23 C 70 38, 34 43, 29 28 C 24 15, 56 15, 54 32 C 52 47, 20 45, 24 36"
              stroke={`url(#${svgId('noodle-splat')})`}
              strokeWidth="4.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M52 33 C 61 41, 56 49, 63 53"
              stroke="#78350F"
              strokeWidth="7.2"
              strokeLinecap="round"
            />
            <path
              d="M52 33 C 61 41, 56 49, 63 53"
              stroke={`url(#${svgId('noodle-splat')})`}
              strokeWidth="4"
              strokeLinecap="round"
            />
            {/* Glossy dough highlight + tiny green scallion flecks */}
            <path d="M24 15 C 34 11, 47 12, 54 16" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.82" />
            <ellipse cx="44" cy="24" rx="2.8" ry="1.8" fill="#16A34A" stroke="#14532D" strokeWidth="1.1" transform="rotate(-18 44 24)" />
            <ellipse cx="32" cy="36" rx="2.4" ry="1.6" fill="#22C55E" stroke="#14532D" strokeWidth="1.1" transform="rotate(22 32 36)" />
          </svg>
          <DioramaStarSvg className="ds-fx-dizzy-star nd1" idPrefix={svgId('noodle-st1')} />
          <DioramaStarSvg className="ds-fx-dizzy-star nd2" idPrefix={svgId('noodle-st2')} />
        </>
      );

    /* 6. 考场巡视 — Brass-pinned patrol track & volumetric lantern scan cone with reticle arcs */
    case 'patrol-inspect':
      return (
        <>
          <svg
            className="ds-fx-patrol-track"
            width="148"
            height="16"
            viewBox="0 0 148 16"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('patrol-brass')} x1="0" y1="0" x2="148" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#D97706" stopOpacity="0.7" />
                <stop offset="50%" stopColor="#F59E0B" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#D97706" stopOpacity="0.7" />
              </linearGradient>
              <radialGradient id={svgId('patrol-pin')} cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="60%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#92400E" />
              </radialGradient>
            </defs>
            <line
              x1="12"
              y1="8"
              x2="136"
              y2="8"
              stroke={`url(#${svgId('patrol-brass')})`}
              strokeWidth="1.8"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
            <circle cx="8" cy="8" r="4" fill={`url(#${svgId('patrol-pin')})`} stroke="#78350F" strokeWidth="1.5" />
            <circle cx="140" cy="8" r="4" fill={`url(#${svgId('patrol-pin')})`} stroke="#78350F" strokeWidth="1.5" />
            <path d="M52 5.5L48.5 8L52 10.5M96 5.5L99.5 8L96 10.5" stroke="#B45309" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>

          <svg
            className="ds-fx-scan-cone"
            width="124"
            height="72"
            viewBox="0 0 124 72"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('patrol-cone-grad')} x1="120" y1="36" x2="4" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.48" />
                <stop offset="48%" stopColor="#F59E0B" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#FEF3C7" stopOpacity="0" />
              </linearGradient>
              <linearGradient id={svgId('patrol-ray-edge')} x1="120" y1="36" x2="8" y2="36" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.72" />
                <stop offset="70%" stopColor="#FBBF24" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M120 29L6 6V66L120 43Z" fill={`url(#${svgId('patrol-cone-grad')})`} />
            <path d="M120 29L10 7" stroke={`url(#${svgId('patrol-ray-edge')})`} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M120 43L10 65" stroke={`url(#${svgId('patrol-ray-edge')})`} strokeWidth="1.6" strokeLinecap="round" />
            <path d="M84 22C79 30 79 42 84 50" stroke="#FDE68A" strokeOpacity="0.65" strokeWidth="1.5" strokeDasharray="3 3" strokeLinecap="round" />
            <path d="M52 16C45 28 45 44 52 56" stroke="#FDE68A" strokeOpacity="0.45" strokeWidth="1.4" strokeDasharray="3 4" strokeLinecap="round" />
            <circle cx="118" cy="36" r="3.6" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
          </svg>
        </>
      );

    /* 7. 戒尺敲桌 — Turned rosewood & brushed-brass gavel, desk shockwave rings & target reticle */
    case 'focus-gavel':
      return (
        <>
          {(['g1', 'g2', 'g3'] as const).map((cls) => (
            <svg
              key={cls}
              className={`ds-fx-gavel-ring ${cls}`}
              width="52"
              height="22"
              viewBox="0 0 52 22"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id={svgId(`gavel-ring-${cls}`)} x1="4" y1="11" x2="48" y2="11" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#F59E0B" />
                  <stop offset="50%" stopColor="#FEF08A" />
                  <stop offset="100%" stopColor="#D97706" />
                </linearGradient>
              </defs>
              <ellipse
                cx="26"
                cy="11"
                rx="22"
                ry="7.5"
                fill="#FBBF24"
                fillOpacity="0.12"
                stroke={`url(#${svgId(`gavel-ring-${cls}`)})`}
                strokeWidth="2.1"
              />
            </svg>
          ))}

          <svg
            className="ds-fx-gavel"
            width="70"
            height="66"
            viewBox="0 0 70 66"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={svgId('gavel-handle')} x1="30" y1="22" x2="40" y2="22" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#C88D55" />
                <stop offset="45%" stopColor="#9A5B2F" />
                <stop offset="100%" stopColor="#5C3216" />
              </linearGradient>
              <linearGradient id={svgId('gavel-head')} x1="12" y1="6" x2="12" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#B86B3B" />
                <stop offset="42%" stopColor="#7C3F1C" />
                <stop offset="100%" stopColor="#431E0C" />
              </linearGradient>
              <linearGradient id={svgId('gavel-brass')} x1="0" y1="6" x2="0" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="42%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#92400E" />
              </linearGradient>
            </defs>
            <g className="ds-fx-gavel-head">
              {/* Turned wooden handle + brass pommel cap */}
              <rect
                x="31"
                y="21"
                width="8"
                height="37"
                rx="4"
                fill={`url(#${svgId('gavel-handle')})`}
                stroke="#3E1E0B"
                strokeWidth="1.8"
              />
              <path d="M33.6 25V53" stroke="#FDE68A" strokeOpacity="0.42" strokeWidth="1.4" strokeLinecap="round" />
              <rect
                x="29.5"
                y="50"
                width="11"
                height="5"
                rx="2.5"
                fill={`url(#${svgId('gavel-brass')})`}
                stroke="#431E0C"
                strokeWidth="1.6"
              />

              {/* Chamfered rosewood mallet head */}
              <rect
                x="11"
                y="6"
                width="48"
                height="18"
                rx="6"
                fill={`url(#${svgId('gavel-head')})`}
                stroke="#3E1E0B"
                strokeWidth="2"
              />
              {/* Dual brushed-brass ferrule bands */}
              <rect x="16" y="5.5" width="6.5" height="19" rx="2.5" fill={`url(#${svgId('gavel-brass')})`} stroke="#431E0C" strokeWidth="1.6" />
              <rect x="47.5" y="5.5" width="6.5" height="19" rx="2.5" fill={`url(#${svgId('gavel-brass')})`} stroke="#431E0C" strokeWidth="1.6" />
              {/* Specular lacquer highlight along mallet crown */}
              <path d="M24.5 10.2H45.5" stroke="#FEF3C7" strokeOpacity="0.62" strokeWidth="1.9" strokeLinecap="round" />
            </g>
          </svg>

          <svg className="ds-fx-laser-line" width="90" height="70" viewBox="0 0 90 70" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('gavel-beam')} x1="74" y1="54" x2="12" y2="20" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#EF4444" stopOpacity="0.18" />
                <stop offset="55%" stopColor="#EF4444" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#FCA5A5" stopOpacity="0.95" />
              </linearGradient>
            </defs>
            <path d="M72 54 L12 20" stroke={`url(#${svgId('gavel-beam')})`} strokeWidth="2" strokeDasharray="4 3" strokeLinecap="round" />
          </svg>
          <svg className="ds-fx-laser-dot" width="22" height="22" viewBox="0 0 22 22" fill="none" aria-hidden="true">
            <defs>
              <radialGradient id={svgId('gavel-target')} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#FEF2F2" />
                <stop offset="45%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#B91C1C" />
              </radialGradient>
            </defs>
            <circle cx="11" cy="11" r="8.5" stroke="#EF4444" strokeOpacity="0.55" strokeWidth="1.6" />
            <path d="M11 1.5V4.5M11 17.5V20.5M1.5 11H4.5M17.5 11H20.5" stroke="#EF4444" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="11" cy="11" r="4.2" fill={`url(#${svgId('gavel-target')})`} stroke="#7F1D1D" strokeWidth="1.4" />
          </svg>
        </>
      );

    /* 8. 红笔批卷 — Warm frosted brass-clip clipboard & crimson lacquer fountain pen */
    case 'rubric-review':
      return (
        <div className="ds-fx-rubric-card">
          {/* Sculpted brushed-brass binder clip crowning the clipboard */}
          <svg className="ds-fx-rubric-clip" width="46" height="14" viewBox="0 0 46 14" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('rubric-brass')} x1="4" y1="2" x2="42" y2="13" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="48%" stopColor="#EAB308" />
                <stop offset="100%" stopColor="#A16207" />
              </linearGradient>
            </defs>
            <path
              d="M16 7V5.2C16 3 18.8 1.5 23 1.5C27.2 1.5 30 3 30 5.2V7"
              stroke="#92400E"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <rect
              x="5"
              y="5.5"
              width="36"
              height="7.5"
              rx="3.2"
              fill={`url(#${svgId('rubric-brass')})`}
              stroke="#78350F"
              strokeWidth="1.6"
            />
            <circle cx="11.5" cy="9.2" r="1.3" fill="#78350F" />
            <circle cx="34.5" cy="9.2" r="1.3" fill="#78350F" />
            <path d="M15 7.8H31" stroke="#FFFBEB" strokeOpacity="0.82" strokeWidth="1.3" strokeLinecap="round" />
          </svg>

          <div className="ds-fx-rubric-head">
            <span>今日验收单</span>
            <span className="ds-fx-rubric-mark">2 / 3</span>
          </div>
          <div className="ds-fx-rubric-row">
            <span>微热身</span>
            <svg className="ds-fx-check ck1" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4 10.5L8.2 14.5L16 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="ds-fx-rubric-row">
            <span>专注小节</span>
            <svg className="ds-fx-check ck2" viewBox="0 0 20 20" fill="none" aria-hidden="true">
              <path d="M4 10.5L8.2 14.5L16 5.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="ds-fx-rubric-row row3">
            <span>错题复盘</span>
            <span className="ds-fx-rubric-q">？</span>
          </div>
          <svg className="ds-fx-red-pen" width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('rubric-pen')} x1="8" y1="28" x2="28" y2="8" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#991B1B" />
                <stop offset="48%" stopColor="#DC2626" />
                <stop offset="100%" stopColor="#F87171" />
              </linearGradient>
              <linearGradient id={svgId('rubric-nib')} x1="4" y1="32" x2="12" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="100%" stopColor="#D97706" />
              </linearGradient>
            </defs>
            {/* Tapered gold nib + crimson barrel + brushed-brass ring & clip */}
            <path d="M5 31L7.8 23.2L12.8 28.2L5 31Z" fill={`url(#${svgId('rubric-nib')})`} stroke="#7F1D1D" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M7.8 23.2L23.2 7.8C24.5 6.5 26.6 6.5 27.9 7.8L28.2 8.1C29.5 9.4 29.5 11.5 28.2 12.8L12.8 28.2L7.8 23.2Z" fill={`url(#${svgId('rubric-pen')})`} stroke="#7F1D1D" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M19.8 11.2L24.8 16.2" stroke="#FDE68A" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M12.2 21.8L21.5 12.5" stroke="#FECACA" strokeOpacity="0.72" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
      );

    /* 9. 番茄督战 — Brass-bezel tabletop chronometer with crown button, 12 ticks & jewel hub */
    case 'pomodoro-sentinel':
      return (
        <div className="ds-fx-timer-dial">
          <svg className="ds-fx-timer-svg" width="70" height="76" viewBox="0 0 70 76" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('pomo-bezel')} x1="10" y1="12" x2="60" y2="68" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="48%" stopColor="#D4A15A" />
                <stop offset="100%" stopColor="#855828" />
              </linearGradient>
              <linearGradient id={svgId('pomo-arc')} x1="12" y1="16" x2="58" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="55%" stopColor="#0D9488" />
                <stop offset="100%" stopColor="#0F766E" />
              </linearGradient>
              <radialGradient id={svgId('pomo-hub')} cx="35%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="65%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#92400E" />
              </radialGradient>
            </defs>

            {/* Sculpted stopwatch crown button & stem */}
            <rect x="31" y="6" width="8" height="6" rx="1.5" fill={`url(#${svgId('pomo-bezel')})`} stroke="#6B421A" strokeWidth="1.5" />
            <rect x="26" y="2.5" width="18" height="5" rx="2.5" fill={`url(#${svgId('pomo-bezel')})`} stroke="#6B421A" strokeWidth="1.6" />
            <path d="M55 17L59 13.5" stroke="#855828" strokeWidth="3.2" strokeLinecap="round" />

            {/* Outer satin-brass case & theme-adaptive frosted dial face */}
            <circle cx="35" cy="41" r="30.5" fill={`url(#${svgId('pomo-bezel')})`} stroke="#6B421A" strokeWidth="1.8" />
            <circle className="ds-fx-timer-face" cx="35" cy="41" r="26.2" strokeWidth="1.2" />

            {/* Subtle recessed track & sweeping progress arc (circumference 2π*22.5 ≈ 141.37) */}
            <circle cx="35" cy="41" r="22.5" stroke="currentColor" strokeOpacity="0.14" strokeWidth="4.2" />
            <circle
              className="ds-fx-timer-progress"
              cx="35"
              cy="41"
              r="22.5"
              stroke={`url(#${svgId('pomo-arc')})`}
              strokeWidth="4.2"
              strokeLinecap="round"
              transform="rotate(-90 35 41)"
            />

            {/* 12 precision radial dial ticks (4 major + 8 minor) */}
            <g className="ds-fx-timer-ticks" stroke="currentColor" strokeLinecap="round">
              <path d="M35 16.5V20.5M35 61.5V65.5M10.5 41H14.5M55.5 41H59.5" strokeOpacity="0.52" strokeWidth="1.8" />
              <path
                d="M47.2 19.8L45.6 22.5M56.2 28.8L53.5 30.4M56.2 53.2L53.5 51.6M47.2 62.2L45.6 59.5M22.8 62.2L24.4 59.5M13.8 53.2L16.5 51.6M13.8 28.8L16.5 30.4M22.8 19.8L24.4 22.5"
                strokeOpacity="0.28"
                strokeWidth="1.3"
              />
            </g>

            {/* Tapered chronometer sweep hand */}
            <g className="ds-fx-timer-hand">
              <path d="M35 46V23.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              <circle cx="35" cy="24.5" r="1.8" fill="#FEF3C7" stroke="currentColor" strokeWidth="1.2" />
            </g>
            {/* Brass center jewel cap */}
            <circle cx="35" cy="41" r="3.4" fill={`url(#${svgId('pomo-hub')})`} stroke="#6B421A" strokeWidth="1.4" />
          </svg>
          <span className="ds-fx-timer-caption">
            <span className="ds-fx-timer-dot" />
            <span>专注守时中</span>
          </span>
        </div>
      );

    /* 10. 黑板抽背 — Cedar-framed slate chalkboard with chalk tray/eraser, tapered maple pointer & chalk puffs */
    case 'recite-quiz':
      return (
        <div className="ds-fx-chalkboard-wrap">
          <div className="ds-fx-chalkboard">
            <p className="ds-fx-cb-line l1">① 合上书：讲了啥？</p>
            <p className="ds-fx-cb-line l2">② 公式能默写吗？</p>
            <p className="ds-fx-cb-line l3">③ 错在哪一步？</p>
          </div>
          {/* Cedar bottom chalk ledge with miniature white/yellow chalk sticks & felt eraser */}
          <svg className="ds-fx-chalk-tray" width="138" height="12" viewBox="0 0 138 12" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('chalk-wood')} x1="0" y1="2" x2="0" y2="11" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#DEB887" />
                <stop offset="55%" stopColor="#B8834A" />
                <stop offset="100%" stopColor="#7C4D25" />
              </linearGradient>
            </defs>
            <rect x="6" y="5" width="126" height="5.5" rx="2.5" fill={`url(#${svgId('chalk-wood')})`} stroke="#5C3618" strokeWidth="1.4" />
            {/* Miniature felt eraser */}
            <rect x="18" y="1.5" width="18" height="4.5" rx="1.4" fill="#92400E" stroke="#451A03" strokeWidth="1.2" />
            <rect x="19" y="4.2" width="16" height="1.8" rx="0.8" fill="#FDE68A" />
            {/* Miniature white & lemon chalk sticks */}
            <rect x="86" y="2.8" width="14" height="3" rx="1.2" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="1" />
            <rect x="104" y="2.8" width="11" height="3" rx="1.2" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1" />
          </svg>

          {/* Tapered hardwood teacher's pointer wand with brass ferrule */}
          <svg className="ds-fx-pointer-stick" width="14" height="56" viewBox="0 0 14 56" fill="none" aria-hidden="true">
            <defs>
              <linearGradient id={svgId('chalk-wand')} x1="4" y1="4" x2="10" y2="52" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FEF3C7" />
                <stop offset="35%" stopColor="#DDA86D" />
                <stop offset="100%" stopColor="#7C431B" />
              </linearGradient>
            </defs>
            <path d="M6.2 4.5L7.8 4.5L9.4 48C9.4 49.4 8.3 50.5 7 50.5C5.7 50.5 4.6 49.4 4.6 48L6.2 4.5Z" fill={`url(#${svgId('chalk-wand')})`} stroke="#451A03" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="4.4" y="37" width="5.2" height="3.2" rx="1" fill="#F59E0B" stroke="#78350F" strokeWidth="1.1" />
            <circle cx="7" cy="4" r="2.2" fill="#FFFBEB" stroke="#B45309" strokeWidth="1.2" />
          </svg>

          <svg className="ds-fx-chalk-dust d1" width="8" height="8" viewBox="0 0 8 8" fill="none" aria-hidden="true">
            <circle cx="4" cy="4" r="2.6" fill="#F8FAFC" fillOpacity="0.86" />
          </svg>
          <svg className="ds-fx-chalk-dust d2" width="7" height="7" viewBox="0 0 8 8" fill="none" aria-hidden="true">
            <circle cx="4" cy="4" r="2.2" fill="#FEF08A" fillOpacity="0.88" />
          </svg>
          <svg className="ds-fx-chalk-dust d3" width="6" height="6" viewBox="0 0 8 8" fill="none" aria-hidden="true">
            <circle cx="4" cy="4" r="2" fill="#F8FAFC" fillOpacity="0.76" />
          </svg>
        </div>
      );
  }
}

export default NaiwaIdleActionOverlay;
