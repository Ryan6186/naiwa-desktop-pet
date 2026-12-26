# Naiwa Desktop Pet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract DeepStudy's complete 8-module 「奶蛙 (Naiwa / Naifrog)」 desktop pet into a standalone, zero-backend, MIT open-source Electron desktop application (`Ryan6186/naiwa-desktop-pet`) with a clean source `.zip`, verified local macOS `.dmg`, and automated GitHub Actions macOS + Windows foolproof installers.

**Architecture:** The renderer reuses all 8 core React 19 + TypeScript + Tailwind v4 pet modules (`NaiwaDesktopPet`, 10 idle actions with 40-beat curves, Warm Frosted Miniature Diorama SVG overlays, idle action selector, 65%–165% size control, Web Audio Thunder Laugh engine, event bus, and offline `localStorage` motivation engine with 48 built-in poems). Electron wraps the renderer in a fullscreen transparent, frameless, always-on-top `BrowserWindow` served over a privileged `naiwa://app/` custom protocol (so `/assets/pet/*` fetch, CSS sprite URLs, Web Audio, and `localStorage` work identically in dev and packaged builds), paired with dynamic click-through hit-testing, 30Hz global cursor gaze streaming, and a system tray menu.

**Tech Stack:** Electron 35+, electron-builder 25+, React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4, Vitest 3, lucide-react, motion/react, sonner, Python 3 (Pillow / macOS `iconutil` for icon generation), GitHub Actions (`macos-latest` + `windows-latest`).

**Spec:** `/Users/lindan/.gemini/antigravity/brain/44212b8d-1a74-4569-bcc1-e7219459366d/2026-12-26-naiwa-desktop-pet-design.md` (archived to `docs/superpowers/specs/2026-12-26-naiwa-desktop-pet-design.md` in Task 1).

## Global Constraints

- Standalone project root: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet`; source extraction root: `/Users/lindan/.gemini/antigravity/scratch/study-workbench`.
- Repository name: `naiwa-desktop-pet`, public GitHub repository under `Ryan6186`, MIT License, preserving `THIRD_PARTY_LICENSE.txt` (`timerring/codex-pet-naiwa`, `crafter-station/petdex`, `mosterpath/pet-nailong`) verbatim in both `public/assets/pet/` and repo root.
- Preserve 100% of all 8 core pet modules (all 10 idle actions, 40-beat curves, SVG diorama overlays, 65%–165% scale control, 360° 16-sector gaze tracking with hysteresis, 60fps spring physics, drag inertial tilt & soft rubber-band bounds, patrol gait, Thunder Laugh Web Audio engine, event bus, and Liquid Glass popover).
- Zero backend / zero login / zero telemetry: every popover button (`来句古诗`, `先试 5 分钟专注`, `投喂零食`, `待机动作`, `桌宠大小`, `雷霆笑声`, `静默/活力`, `成长档案与诗签`, `去设置`, `暂时隐藏`) works 100% offline.
- Desktop app display name: `奶蛙桌宠`; appId: `io.github.ryan6186.naiwa-desktop-pet`; ASCII Release filenames (`Naiwa-Desktop-Pet-${version}-${arch}.${ext}`, `Naiwa-Desktop-Pet-Setup-${version}.${ext}`, `Naiwa-Desktop-Pet-${version}-portable.${ext}`, `naiwa-desktop-pet-src-v${version}.zip`); unsigned builds (`identity: null` on macOS).
- Dual runtime support: transparent frameless always-on-top desktop overlay in Electron (`data-desktop-mode="electron"`), and clean interactive browser preview via `pnpm dev` / `pnpm preview` (`data-desktop-mode="web"`).

## Review Focus

1. **Corrupt or partial `localStorage` state** (invalid JSON, negative snacks/XP, NaN dock coords, unknown `pet_idle_action`, out-of-range `pet_scale`) must recover silently to valid defaults without throwing or freezing the pet (pinned in Task 2).
2. **Custom `naiwa://app/` protocol asset resolution & path traversal safety** must resolve `/assets/pet/naifrog-sheet.webp`, `/assets/pet/naifrog-laugh.mp3`, and `/` -> `index.html` with accurate MIME types while rejecting `..` traversal attempts (pinned in Task 5).
3. **Mid-drag click-through race** — fast cursor sweeps leaving the sprite bounds during an active drag must never re-enable `setIgnoreMouseEvents(true)` until `pointerup`/`pointercancel`, and opening any modal must keep interaction unlocked (pinned in Task 4).
4. **Display resize / external monitor disconnect** — persisted dock coordinates from a larger display (e.g. `2400, 1300`) must clamp smoothly back inside a smaller display (`1280×800`) so the pet never disappears off-screen (pinned in Task 3 & Task 5).
5. **Source `.zip` cleanliness & standalone reproducibility** — `package-source-zip.mjs` must strictly exclude `node_modules/`, `.git/`, `dist/`, `dist-electron/`, `release/`, `.DS_Store`, and extracting the zip into a fresh folder must pass `pnpm install && pnpm test && pnpm build` (pinned in Task 6).

---

### Task 1: Project Scaffold, Static Assets, License & Extracted Stylesheet

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/package.json`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/vite.config.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/tsconfig.json`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron/tsconfig.json`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/index.html`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/.gitignore`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/LICENSE`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/THIRD_PARTY_LICENSE.txt`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/public/assets/pet/naifrog-sheet.webp` (copied verbatim)
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/public/assets/pet/naifrog-laugh.mp3` (copied verbatim)
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/public/assets/pet/THIRD_PARTY_LICENSE.txt` (copied verbatim)
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/styles/naiwa.css`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/lib/studyCraft.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/lib/uuid.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/lib/desktopBridge.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/components/SonnerGlassToaster.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/docs/superpowers/specs/2026-12-26-naiwa-desktop-pet-design.md`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/docs/superpowers/plans/2026-12-26-naiwa-desktop-pet-plan.md`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/__tests__/assetsAndStyles.test.ts`

**Interfaces:**
- Consumes: Source files from `/Users/lindan/.gemini/antigravity/scratch/study-workbench/apps/web/`.
- Produces:
  - `src/lib/desktopBridge.ts`:
    - `export type DesktopThemeMode = 'light' | 'sepia' | 'dark';`
    - `export interface DesktopTrayCommand { type: 'toggle-visible' | 'show' | 'hide' | 'reset-position' | 'set-theme' | 'toggle-sound' | 'toggle-style' | 'open-settings' | 'open-growth'; theme?: DesktopThemeMode; }`
    - `export interface DesktopCursorPoint { x: number; y: number; }`
    - `export interface NaiwaDesktopApi { isElectron: boolean; setIgnoreMouseEvents(ignore: boolean, forward?: boolean): void; syncTrayState(state: { visible: boolean; theme: DesktopThemeMode; soundEnabled: boolean; style: 'quiet' | 'lively'; autoLaunch: boolean }): void; getAutoLaunch(): Promise<boolean>; setAutoLaunch(enabled: boolean): Promise<boolean>; onGlobalCursor(cb: (pt: DesktopCursorPoint) => void): () => void; onTrayCommand(cb: (cmd: DesktopTrayCommand) => void): () => void; }`
    - `export function getDesktopBridge(): NaiwaDesktopApi`
    - `export function isElectronDesktop(): boolean`
  - `src/lib/studyCraft.ts`: `playQuietCraftFeedback(kind)` (exact signature preserved)
  - `src/lib/uuid.ts`: `newUuid7(): string`
  - `src/components/SonnerGlassToaster.tsx`: `notifyGlassToast(...)`, `SonnerGlassToaster`
  - `src/styles/naiwa.css`: Complete theme tokens (`light`, `sepia`, `dark`), `.ds-tabular`, `.ds-liquid-glass-pill`, `.ds-naiwa-*`, all 10 idle-action `.ds-fx-*` animations, plus `html[data-desktop-mode="electron"], html[data-desktop-mode="electron"] body, html[data-desktop-mode="electron"] #root { background: transparent !important; background-image: none !important; overflow: hidden !important; }`.

- [ ] **Step 1: Initialize standalone git workspace & copy static assets, licenses, and spec/plan docs**
  Create `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet`, run `git init`, create `.gitignore`, MIT `LICENSE` (Copyright 2026 Ryan6186), copy `public/assets/pet/*` verbatim from `study-workbench` plus root `THIRD_PARTY_LICENSE.txt`, and copy spec/plan into `docs/superpowers/`.

- [ ] **Step 2: Create `package.json`, `vite.config.ts`, `tsconfig.json`, `electron/tsconfig.json`, `index.html` and install dependencies**
  Pin clean minimal deps (`react`, `react-dom`, `lucide-react`, `motion`, `sonner`) and devDeps (`electron`, `electron-builder`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `typescript`, `@types/react`, `@types/react-dom`, `@types/node`, `vitest`, `concurrently`, `wait-on`). Configure scripts: `dev`, `dev:desktop`, `build:web`, `build:electron`, `build`, `preview`, `typecheck`, `test`, `package:zip`, `build:mac`, `build:win`. Run `pnpm install`.

- [ ] **Step 3: Write failing test `src/pet/__tests__/assetsAndStyles.test.ts`**
  ```ts
  import { existsSync, readFileSync } from 'node:fs';
  import { describe, expect, it } from 'vitest';
  import { getDesktopBridge, isElectronDesktop } from '../../lib/desktopBridge';

  describe('standalone assets, MIT attribution, desktop CSS transparency & bridge fallback', () => {
    it('bundles spritesheet, thunder laugh mp3, and MIT license files', () => {
      expect(existsSync(new URL('../../../public/assets/pet/naifrog-sheet.webp', import.meta.url))).toBe(true);
      expect(existsSync(new URL('../../../public/assets/pet/naifrog-laugh.mp3', import.meta.url))).toBe(true);
      expect(existsSync(new URL('../../../public/assets/pet/THIRD_PARTY_LICENSE.txt', import.meta.url))).toBe(true);
      expect(existsSync(new URL('../../../THIRD_PARTY_LICENSE.txt', import.meta.url))).toBe(true);
      expect(existsSync(new URL('../../../LICENSE', import.meta.url))).toBe(true);
    });

    it('preserves .ds-naiwa-* & .ds-naiwa-idle-fx rules and transparent Electron root mode in naiwa.css', () => {
      const css = readFileSync(new URL('../../styles/naiwa.css', import.meta.url), 'utf8');
      expect(css).toContain('.ds-naiwa-stage');
      expect(css).toContain('.ds-naiwa-idle-fx');
      expect(css).toContain('.ds-naiwa-size-slider');
      expect(css).toContain('.ds-liquid-glass-pill');
      expect(css).toContain('data-desktop-mode="electron"');
      expect(css).toContain('background: transparent !important');
    });

    it('provides safe no-op desktopBridge fallback outside Electron', async () => {
      expect(isElectronDesktop()).toBe(false);
      const bridge = getDesktopBridge();
      expect(bridge.isElectron).toBe(false);
      expect(() => bridge.setIgnoreMouseEvents(true, true)).not.toThrow();
      expect(await bridge.getAutoLaunch()).toBe(false);
    });
  });
  ```

- [ ] **Step 4: Run test to verify it fails**
  Run: `pnpm test -- src/pet/__tests__/assetsAndStyles.test.ts`
  Expected: FAIL (missing `naiwa.css` / `desktopBridge.ts`).

- [ ] **Step 5: Extract `src/styles/naiwa.css`, `src/lib/studyCraft.ts`, `src/lib/uuid.ts`, `src/components/SonnerGlassToaster.tsx`, and implement `src/lib/desktopBridge.ts`**
  Extract only the required theme CSS tokens, `.ds-tabular`, `.ds-liquid-glass-pill`, `.ds-naiwa-*`, `.ds-naiwa-idle-fx` & `.ds-fx-*` rules from `study-workbench/apps/web/src/styles/tokens.css` (without unrelated KaTeX/AI Tutor/Heatmap bloat), adding explicit `data-desktop-mode="electron"` transparent viewport rules and `data-desktop-mode="web"` soft preview canvas rules. Implement `desktopBridge.ts` wrapping `window.naiwaDesktop` with clean web no-op fallbacks.

- [ ] **Step 6: Run test and verify PASS**
  Run: `pnpm test -- src/pet/__tests__/assetsAndStyles.test.ts`
  Expected: PASS (3/3).

- [ ] **Step 7: Commit**
  `git add -A && git commit -m "chore: scaffold standalone naiwa-desktop-pet with assets, MIT attribution, and styles"`

---

### Task 2: Offline Motivation Engine (`types.ts`, `poems.ts`, `petBus.ts`, `api.ts`)

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/types.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/poems.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/petBus.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/api.ts`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/__tests__/localEngine.test.ts`

**Interfaces:**
- Consumes: `DesktopThemeMode` from `src/lib/desktopBridge.ts`; `normalizePetIdleActionPreference` (imported lazily or shared validator to avoid circular init issues — keep idle action ID set in `types.ts` so `api.ts` validates with zero circular dependency!).
- Produces:
  - `src/pet/types.ts`: all types and constants from DeepStudy's `motivation/types.ts` (`NAIWA_IDLE_ACTION_IDS`, `NaiwaIdleActionId`, `PetIdleActionPreference`, `NAIWA_MIN_PET_SCALE`, `NAIWA_MAX_PET_SCALE`, `NAIWA_DEFAULT_PET_SCALE`, `normalizePetScale`, `MotivationPreferences`, `DEFAULT_MOTIVATION_PREFERENCES`, `MotivationPoem`, `MotivationDashboardResponse`, `MotivationEventRequest`, `MotivationEventResponse`, `NaiwaAnimState`, `StudyPetEvent`, `NaiwaDesktopPetProps`, plus `ThemeMode = 'light' | 'sepia' | 'dark'`).
  - `src/pet/poems.ts`: `export const BUILTIN_POEMS: readonly MotivationPoem[]` (all 48 verified poems from `motivation_service.py`).
  - `src/pet/petBus.ts`: `emitPetEvent`, `subscribePetEvent`, `emitMotivationPrefsChanged`, `subscribeMotivationPrefsChanged`, `emitMotivationDashboardChanged`, `subscribeMotivationDashboardChanged`.
  - `src/pet/api.ts`:
    - `export function computePetLevel(totalXp: number): { pet_level: number; pet_level_xp: number; pet_next_level_xp: number; pet_title: string }`
    - `export function loadCachedMotivationPrefs(): MotivationPreferences`
    - `export function saveCachedMotivationPrefs(prefs: MotivationPreferences): void`
    - `export function loadDesktopTheme(): ThemeMode`
    - `export function saveDesktopTheme(theme: ThemeMode): void`
    - `export function resetLocalMotivationData(): { prefs: MotivationPreferences; dashboard: MotivationDashboardResponse }`
    - `export const motivationApi: { dashboard(): Promise<MotivationDashboardResponse>; updatePreferences(patch: Partial<MotivationPreferences>): Promise<{ saved: boolean; prefs: MotivationPreferences }>; recordEvent(payload: MotivationEventRequest): Promise<MotivationEventResponse>; nextPoem(params?: { scene?: PoemScene; exclude_id?: string }): Promise<{ poem: MotivationPoem }> }`

- [ ] **Step 1: Write failing test `src/pet/__tests__/localEngine.test.ts`**
  Assert:
  1. `BUILTIN_POEMS` has 48 unique poems across all 6 scenes (`8` per scene).
  2. `computePetLevel(0)` -> `Lv.1 初见奶娃 (0/100)`, `computePetLevel(100)` -> `Lv.2 初见奶娃 (0/150)`, `computePetLevel(250)` -> `Lv.3 陪读小奶娃 (0/200)`.
  3. Fresh `motivationApi.dashboard()` initializes `pet_snacks >= 3`, `pet_mood = 82`, `streak_days = 1`, `checked_in_today = true`, and returns a valid poem.
  4. `recordEvent({ event_type: 'pet_feed', source_id: 's1' })` decrements `pet_snacks` by 1, increases `pet_mood` by +15 (clamped to 100), increases `total_xp` by +20; repeating same `source_id: 's1'` is idempotent (no double charge); when `pet_snacks === 0`, returns `ok: false`.
  5. `recordEvent({ event_type: 'focus_complete', focus_minutes: 5 })` awards `+30` XP, `+1` snack, `+10` mood.
  6. `recordEvent({ event_type: 'poem_favorite', poem_id, favorite: true/false })` persists favorites cleanly.
  7. `nextPoem({ exclude_id })` never repeats `exclude_id`.
  8. **Review Focus #1 (Corrupt localStorage)**: writing malformed JSON, negative XP/snacks, `NaN` dock coords, invalid `pet_idle_action: 'bogus'`, and `pet_scale: 99` into `localStorage` recovers safely to defaults without throwing.

- [ ] **Step 2: Run test to verify it fails**
  Run: `pnpm test -- src/pet/__tests__/localEngine.test.ts`
  Expected: FAIL (modules do not exist).

- [ ] **Step 3: Implement `src/pet/types.ts`, `src/pet/poems.ts`, `src/pet/petBus.ts`, and `src/pet/api.ts`**
  Extract all 48 verified poems verbatim from `study-workbench/services/api/app/services/motivation_service.py` into `poems.ts`. Implement deterministic localStorage-backed `motivationApi` with daily check-in streak rollover (using local calendar date `YYYY-MM-DD`), source-id deduplication ring buffer (last 64 IDs), and strict input sanitization.

- [ ] **Step 4: Run test and verify PASS**
  Run: `pnpm test -- src/pet/__tests__/localEngine.test.ts`
  Expected: PASS.

- [ ] **Step 5: Commit**
  `git add src/pet/ && git commit -m "feat(pet): extract types, event bus, 48 classic poems, and offline motivation engine"`

---

### Task 3: Extract All 6 Core Pet Interactive Modules & Migrate Full Test Suite

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/naiwaAudio.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/naiwaIdleActions.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/NaiwaIdleActionOverlay.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/NaiwaIdleActionModule.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/NaiwaSizeControlModule.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/NaiwaDesktopPet.tsx`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/__tests__/idleActions.test.ts`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/pet/__tests__/naiwaPet.test.ts`

**Interfaces:**
- Consumes: `src/pet/types.ts`, `src/pet/petBus.ts`, `src/pet/api.ts`, `src/lib/studyCraft.ts`, `src/lib/uuid.ts`, `src/lib/desktopBridge.ts`, `src/components/SonnerGlassToaster.tsx`.
- Produces:
  - Full exported APIs of `naiwaAudio.ts`, `naiwaIdleActions.ts`, `NaiwaIdleActionOverlay.tsx`, `NaiwaIdleActionModule.tsx`, `NaiwaSizeControlModule.tsx`, and `NaiwaDesktopPet.tsx` (100% parity with DeepStudy).
  - Additional desktop hooks inside `NaiwaDesktopPet.tsx`:
    - Optional prop `onDraggingChange?: (dragging: boolean) => void` (and calls `getDesktopBridge().onGlobalCursor(...)` to feed OS-wide cursor coordinates into `motionRef` for 360° gaze tracking).
    - Interactive hit-target attribute `data-naiwa-interactive="true"` on the pet hit-button, menu trigger pill, speech bubble, and desktop popover container (so the click-through controller detects them reliably).

- [ ] **Step 1: Migrate `idleActions.test.ts` and extract all pet-related test suites into `naiwaPet.test.ts` (including Review Focus #4 display-shrink clamping test)**
  Port all tests from `study-workbench/apps/web/src/features/motivation/__tests__/idleActions.test.ts` (updating CSS path to `../../styles/naiwa.css`) and all `NaiwaDesktopPet` / `NaiwaSizeControlModule` / `naiwaAudio` / `petBus` / `performHideNaiwaPet` tests from `motivation.test.ts` into `src/pet/__tests__/naiwaPet.test.ts`, plus add explicit assertion that persisted dock coordinates `(2400, 1300)` at scale `1.5` clamp safely inside a `1280×800` display viewport.

- [ ] **Step 2: Run tests to verify they fail before extraction**
  Run: `pnpm test -- src/pet/__tests__/idleActions.test.ts src/pet/__tests__/naiwaPet.test.ts`
  Expected: FAIL (missing pet module files).

- [ ] **Step 3: Extract `naiwaAudio.ts`, `naiwaIdleActions.ts`, `NaiwaIdleActionOverlay.tsx`, `NaiwaIdleActionModule.tsx`, `NaiwaSizeControlModule.tsx`, and `NaiwaDesktopPet.tsx`**
  Copy all 6 modules cleanly from `study-workbench`, update import paths (`../../lib/...` -> `../lib/...`, `../../components/ui/SonnerGlassToaster` -> `../components/SonnerGlassToaster`), wire `getDesktopBridge().onGlobalCursor` into the gaze loop, wire `onDraggingChange` on drag start/end, and tag interactive surfaces with `data-naiwa-interactive="true"`. Keep `performHideNaiwaPet` message tailored for the standalone desktop app (`奶娃已隐藏至系统托盘，随时点击托盘图标恢复`).

- [ ] **Step 4: Run full pet test suite & typecheck**
  Run: `pnpm typecheck && pnpm test`
  Expected: PASS (0 TS errors, 100% tests pass).

- [ ] **Step 5: Commit**
  `git add src/pet/ && git commit -m "feat(pet): extract all 6 interactive Naiwa pet modules and full unit test suite"`

---

### Task 4: Click-Through Controller & Lightweight Offline UI Shell (`App.tsx`, Focus Pill, Growth Modal, Settings Modal)

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/lib/clickThroughController.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/components/LocalFocusPill.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/components/LocalGrowthModal.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/components/LocalSettingsModal.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/App.tsx`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/main.tsx`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/lib/__tests__/clickThroughController.test.ts`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/src/components/__tests__/desktopShell.test.tsx`

**Interfaces:**
- Consumes: `NaiwaDesktopPet`, `motivationApi`, `petBus`, `SonnerGlassToaster`, `getDesktopBridge`.
- Produces:
  - `src/lib/clickThroughController.ts`:
    - `export interface HitRect { left: number; top: number; right: number; bottom: number }`
    - `export function isPointInInteractiveRects(x: number, y: number, rects: readonly HitRect[], paddingPx?: number): boolean`
    - `export function createClickThroughController(setIgnore: (ignore: boolean, forward: boolean) => void): { setDragging(active: boolean): void; setModalOpen(open: boolean): void; updatePointer(x: number, y: number, interactiveRects: readonly HitRect[]): void; getIgnored(): boolean; reset(): void }`
  - `src/components/LocalFocusPill.tsx`: Compact Liquid Glass 5-min focus timer pill (`remainingSec`, `paused`, `onTogglePause`, `onCancel`, `onComplete`), tagged `data-naiwa-interactive="true"`.
  - `src/components/LocalGrowthModal.tsx`: Lightweight Liquid Glass modal showing level/XP/mood/streak/snacks, favorite poems list with toggle, and 1-click SVG daily poem card download (reusing the clean SVG card builder from `MotivationHeatmapDrawer.tsx` branded as `奶蛙桌宠 · 今日学习签`), tagged `data-naiwa-interactive="true"`.
  - `src/components/LocalSettingsModal.tsx`: Lightweight Liquid Glass modal for Theme (`light` / `sepia` / `dark`), Launch at Login (shown in Electron), Thunder Laugh toggle, Quiet/Lively mode toggle, Reset Pet Position, and Reset Local Data, tagged `data-naiwa-interactive="true"`.
  - `src/App.tsx`: Full desktop & web-preview shell wiring pet + focus timer + growth/settings modals + tray commands + global click-through controller + browser preview toolbar (only rendered when `!isElectronDesktop()`).

- [ ] **Step 1: Write failing tests `clickThroughController.test.ts` and `desktopShell.test.tsx` (pinning Review Focus #3 drag-lock & modal-lock)**
  Assert in `clickThroughController.test.ts`:
  - Defaults to `ignored = true`.
  - Moving pointer inside an interactive rect switches `setIgnore(false, true)` once (deduplicated on repeated moves inside).
  - Moving pointer outside switches `setIgnore(true, true)` once.
  - **Review Focus #3**: While `setDragging(true)` is active, moving pointer far outside all rects keeps `ignored = false`; releasing `setDragging(false)` restores hit-testing.
  - While `setModalOpen(true)` is active, `ignored` stays `false` regardless of pointer position.
  Assert in `desktopShell.test.tsx`:
  - `LocalFocusPill`, `LocalGrowthModal`, and `LocalSettingsModal` render statically with `data-naiwa-interactive="true"` and expected Chinese labels.

- [ ] **Step 2: Run tests to verify failure**
  Run: `pnpm test -- src/lib/__tests__/clickThroughController.test.ts src/components/__tests__/desktopShell.test.tsx`
  Expected: FAIL.

- [ ] **Step 3: Implement `clickThroughController.ts`, `LocalFocusPill.tsx`, `LocalGrowthModal.tsx`, `LocalSettingsModal.tsx`, `App.tsx`, and `main.tsx`**
  Connect `App.tsx` to `getDesktopBridge()`:
  - Syncs `document.documentElement.dataset.desktopMode = isElectronDesktop() ? 'electron' : 'web'` and `data-theme`.
  - Queries `[data-naiwa-interactive="true"], [data-sonner-toast]` bounding rects on pointer/global-cursor updates and drives `clickThroughController`.
  - Subscribes to `onTrayCommand` (`toggle-visible`, `show`, `hide`, `reset-position`, `set-theme`, `toggle-sound`, `toggle-style`, `open-settings`, `open-growth`) and syncs tray state whenever visibility/theme/sound/style/autoLaunch changes.

- [ ] **Step 4: Run tests, typecheck, and Vite production web build**
  Run: `pnpm typecheck && pnpm test && pnpm build:web`
  Expected: PASS (`dist/` built cleanly).

- [ ] **Step 5: Commit**
  `git add src/ && git commit -m "feat(app): add click-through controller, local focus/growth/settings modals, and App shell"`

---

### Task 5: Electron Main Process, Preload, `naiwa://app/` Custom Protocol & System Tray

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron/windowGeometry.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron/preload.ts`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron/main.ts`
- Test: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron/__tests__/windowGeometry.test.ts`

**Interfaces:**
- Consumes: `dist/` web bundle (production) or `http://127.0.0.1:5173` (dev when `VITE_DEV_SERVER_URL` is set); `build/trayTemplate.png` / `build/icon.png`; IPC channel contracts matching `src/lib/desktopBridge.ts`.
- Produces:
  - `electron/windowGeometry.ts` (pure testable logic):
    - `export function toWindowLocalCursor(screenPt: { x: number; y: number }, bounds: { x: number; y: number }): { x: number; y: number }`
    - `export function resolveProtocolFilePath(distRoot: string, requestUrl: string): { filePath: string; mimeType: string } | null` (resolves `naiwa://app/...`, defaults `/` to `index.html`, blocks `..` traversal, maps `.html`, `.js`, `.css`, `.webp`, `.png`, `.svg`, `.mp3`, `.json`).
  - `electron/preload.ts`: exposes `window.naiwaDesktop` via `contextBridge.exposeInMainWorld` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: false` or `sandbox: true`).
  - `electron/main.ts`:
    - Registers privileged scheme `naiwa` before `app.whenReady()`.
    - Single instance lock (`app.requestSingleInstanceLock()`).
    - Appends `autoplay-policy=no-user-gesture-required`.
    - Creates fullscreen transparent frameless always-on-top window sized to primary display `workArea`.
    - Wires `desktop:set-ignore-mouse`, `desktop:sync-tray`, `desktop:get-auto-launch`, `desktop:set-auto-launch` IPC handlers.
    - Runs 30Hz `screen.getCursorScreenPoint()` poller (pauses on `powerMonitor` suspend/lock-screen or when pet is hidden) sending `desktop:cursor` when delta ≥ 2px.
    - Builds macOS/Windows `Tray` with full Chinese context menu and left-click restore.
    - Tracks display changes (`display-metrics-changed`, `display-added`, `display-removed`) to keep overlay aligned with primary workArea.

- [ ] **Step 1: Write failing test `electron/__tests__/windowGeometry.test.ts` (pinning Review Focus #2 custom protocol & MIME + coordinate conversion)**
  Assert:
  - `toWindowLocalCursor({ x: 500, y: 300 }, { x: 0, y: 25 })` -> `{ x: 500, y: 275 }`.
  - `resolveProtocolFilePath('/app/dist', 'naiwa://app/')` -> `{ filePath: '/app/dist/index.html', mimeType: 'text/html; charset=utf-8' }`.
  - `resolveProtocolFilePath('/app/dist', 'naiwa://app/assets/pet/naifrog-sheet.webp')` -> `{ filePath: '/app/dist/assets/pet/naifrog-sheet.webp', mimeType: 'image/webp' }`.
  - `resolveProtocolFilePath('/app/dist', 'naiwa://app/assets/pet/naifrog-laugh.mp3')` -> `{ filePath: '/app/dist/assets/pet/naifrog-laugh.mp3', mimeType: 'audio/mpeg' }`.
  - **Review Focus #2 (Path traversal blocked)**: `resolveProtocolFilePath('/app/dist', 'naiwa://app/../../etc/passwd')` -> `null`.

- [ ] **Step 2: Run test to verify failure**
  Run: `pnpm test -- electron/__tests__/windowGeometry.test.ts`
  Expected: FAIL.

- [ ] **Step 3: Implement `electron/windowGeometry.ts`, `electron/preload.ts`, and `electron/main.ts`**
  Compile cleanly as CommonJS (`dist-electron/*.cjs` or `dist-electron/*.js` with `electron/package.json` `{ "type": "commonjs" }`, avoiding ESM/CJS mismatch in packaged Electron!).

- [ ] **Step 4: Run tests & build Electron + Web**
  Run: `pnpm test && pnpm build`
  Expected: PASS (`dist/` and `dist-electron/` both compile cleanly with zero errors).

- [ ] **Step 5: Commit**
  `git add electron/ package.json && git commit -m "feat(electron): add transparent always-on-top window, naiwa:// protocol, gaze poller, and system tray"`

---

### Task 6: Icons, Packaging (`electron-builder`), Source `.zip`, CI/Release Workflows, Install Scripts & Docs

**Files:**
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/scripts/generate-icons.py`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/build/icon.png`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/build/icon.icns`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/build/icon.ico`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/build/tray.png`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/build/tray@2x.png`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/electron-builder.yml`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/scripts/package-source-zip.mjs`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/scripts/install-mac.sh`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/scripts/install-win.ps1`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/.github/workflows/ci.yml`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/.github/workflows/release.yml`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/README.md`
- Create: `/Users/lindan/.gemini/antigravity/scratch/naiwa-desktop-pet/INSTALL.md`

**Interfaces:**
- Consumes: `public/assets/pet/naifrog-sheet.webp` (1152×1716, cell 144×156); compiled `dist/` and `dist-electron/`.
- Produces:
  - App & tray icons in `build/`.
  - `release/naiwa-desktop-pet-src-v1.0.0.zip` (clean source archive).
  - `release/Naiwa-Desktop-Pet-1.0.0-arm64.dmg` (locally built & verified macOS Apple Silicon installer).
  - GitHub Actions `release.yml` that builds `Naiwa-Desktop-Pet-<ver>-arm64.dmg`, `Naiwa-Desktop-Pet-<ver>-x64.dmg`, `Naiwa-Desktop-Pet-Setup-<ver>.exe`, `Naiwa-Desktop-Pet-<ver>-portable.exe`, and `naiwa-desktop-pet-src-v<ver>.zip` on any `v*` tag.

- [ ] **Step 1: Implement and run `scripts/generate-icons.py`**
  Crop Row 0 Col 0 (`0, 0, 144, 156`) from `public/assets/pet/naifrog-sheet.webp`, center on transparent square canvas with pleasant padding, export `build/icon.png` (512×512), `build/icon.ico` (multi-size 16/32/48/64/128/256), `build/tray.png` (22×22), `build/tray@2x.png` (44×44), and generate `build/icon.icns` via macOS `iconutil`. Verify all icon files exist and are non-empty.

- [ ] **Step 2: Create `electron-builder.yml`, `scripts/package-source-zip.mjs`, `scripts/install-mac.sh`, and `scripts/install-win.ps1`**
  Ensure `electron-builder.yml` bundles `dist/**`, `dist-electron/**`, `build/tray*.png`, `package.json`, with `mac.identity: null`, `mac.target: [{ target: dmg, arch: [arm64, x64] }]`, `win.target: [nsis, portable]`, and clean ASCII `artifactName`s.

- [ ] **Step 3: Create `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `README.md`, and `INSTALL.md`**
  Include:
  - Direct download table (macOS Apple Silicon `.dmg`, macOS Intel `.dmg`, Windows `Setup.exe`, Windows Portable `.exe`, Source `.zip`).
  - Clear 2-step unsigned-app first-launch instructions for macOS Gatekeeper and Windows SmartScreen.
  - Optional 1-line macOS / Windows install scripts (`curl` / `irm`) + copy-paste AI assistant install prompt.
  - Full MIT attribution section honoring `timerring/codex-pet-naiwa`, `crafter-station/petdex`, and `mosterpath/pet-nailong`.

- [ ] **Step 4: Build & verify source `.zip` (Review Focus #5)**
  Run: `pnpm package:zip`
  Verify zip listing has zero `node_modules`, `.git`, `dist/`, `dist-electron/`, `release/`, `.DS_Store`. Extract to a temporary scratch folder, run `pnpm install && pnpm test && pnpm build`, and confirm 100% pass.

- [ ] **Step 5: Build & smoke-test real macOS `.dmg` locally**
  Run: `pnpm build:mac` (arm64 locally)
  Verify `release/Naiwa-Desktop-Pet-1.0.0-arm64.dmg` exists, mount/inspect `.app` bundle contents (`app.asar` contains `dist/assets/pet/naifrog-sheet.webp`, `dist/assets/pet/naifrog-laugh.mp3`, `dist-electron/main.js`, `build/tray.png`), launch the built `.app` briefly in smoke-test mode (verify process stays healthy with zero crash logs, then cleanly terminate it).

- [ ] **Step 6: Commit**
  `git add -A && git commit -m "build: add icons, electron-builder config, source zip script, CI/Release workflows, and install docs"`

---

### Task 7: GitHub Open-Source Repository Creation, Push & Dual-Platform Release Verification

**Files:**
- Remote: `https://github.com/Ryan6186/naiwa-desktop-pet`

**Interfaces:**
- Consumes: Authenticated `gh` CLI (user completes `gh auth login` once if not yet logged in) and clean tested git `main` branch.
- Produces: Public GitHub repository `Ryan6186/naiwa-desktop-pet`, pushed `main` branch + `v1.0.0` tag, completed GitHub Actions Release with macOS (`arm64` + `x64` `.dmg`), Windows (`Setup.exe` + `portable.exe`), and source `.zip`.

- [ ] **Step 1: Verify `gh auth status`**
  Run: `gh auth status`
  If not authenticated, pause cleanly and give the user the exact one-line command (`gh auth login --web`) to sign in, then resume immediately once authenticated.

- [ ] **Step 2: Create public repository, push `main` and tag `v1.0.0`**
  Run:
  ```bash
  gh repo create naiwa-desktop-pet --public --source=. --remote=origin --description "奶蛙桌宠 (Naiwa Desktop Pet) — 跨平台透明置顶 2D 实时互动桌宠，含 60fps 弹簧物理、360° 眼神追踪、10 个定制待机动作与雷霆笑声" --push
  git tag -a v1.0.0 -m "Release v1.0.0: Naiwa Desktop Pet (macOS & Windows)"
  git push origin v1.0.0
  ```

- [ ] **Step 3: Monitor GitHub Actions `release.yml` & verify published Release assets**
  Run: `gh run list --limit 3` and watch the `Release` workflow until both `macos-latest` and `windows-latest` jobs succeed, then run `gh release view v1.0.0` to verify all 5 downloadable assets (macOS arm64 `.dmg`, macOS x64 `.dmg`, Windows `Setup.exe`, Windows `portable.exe`, source `.zip`) are live.
