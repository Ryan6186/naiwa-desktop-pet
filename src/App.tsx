import { useCallback, useEffect, useRef, useState } from 'react';
import { LocalFocusPill } from './components/LocalFocusPill';
import { LocalGrowthModal } from './components/LocalGrowthModal';
import { LocalSettingsModal } from './components/LocalSettingsModal';
import { notifyGlassToast, SonnerGlassToaster } from './components/SonnerGlassToaster';
import {
  createClickThroughController,
  type HitRect,
} from './lib/clickThroughController';
import {
  getDesktopBridge,
  isElectronDesktop,
  type DesktopThemeMode,
} from './lib/desktopBridge';
import { createFocusSessionGuard } from './lib/focusSessionGuard';
import { newUuid7 } from './lib/uuid';
import {
  loadCachedMotivationPrefs,
  loadDesktopTheme,
  motivationApi,
  resetLocalMotivationData,
  saveCachedMotivationPrefs,
  saveDesktopTheme,
} from './pet/api';
import { NaiwaDesktopPet } from './pet/NaiwaDesktopPet';
import { stopNaiwaThunderLaugh } from './pet/naiwaAudio';
import {
  emitMotivationDashboardChanged,
  emitMotivationPrefsChanged,
  emitPetEvent,
} from './pet/petBus';
import type {
  MotivationDashboardResponse,
  MotivationPreferences,
} from './pet/types';

function collectInteractiveRects(): HitRect[] {
  if (typeof document === 'undefined') return [];
  const nodes = document.querySelectorAll<HTMLElement>(
    '[data-naiwa-interactive="true"], [data-sonner-toast]',
  );
  const rects: HitRect[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const r = nodes[i].getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rects.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  }
  return rects;
}

export function App() {
  const isElectron = isElectronDesktop();
  const [theme, setTheme] = useState<DesktopThemeMode>(() => loadDesktopTheme());
  const [prefs, setPrefs] = useState<MotivationPreferences>(() =>
    loadCachedMotivationPrefs(),
  );
  const [dashboard, setDashboard] = useState<MotivationDashboardResponse | null>(
    null,
  );
  const [autoLaunch, setAutoLaunch] = useState(false);
  const [growthOpen, setGrowthOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [focusRemainingSec, setFocusRemainingSec] = useState<number | null>(null);
  const [focusPaused, setFocusPaused] = useState(false);
  const focusPlannedMinRef = useRef(5);
  const focusGuardRef = useRef(createFocusSessionGuard());

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const clickThroughRef = useRef<ReturnType<typeof createClickThroughController> | null>(
    null,
  );

  // Sync HTML data attributes for transparent Electron overlay vs web preview canvas
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.desktopMode = isElectron ? 'electron' : 'web';
    root.dataset.theme = theme;
  }, [isElectron, theme]);

  // Initial local dashboard + auto-launch status
  useEffect(() => {
    void motivationApi.dashboard().then((dash) => {
      setDashboard(dash);
      setPrefs(dash.prefs);
    });
    if (isElectron) {
      void getDesktopBridge()
        .getAutoLaunch()
        .then((enabled) => setAutoLaunch(enabled))
        .catch(() => undefined);
    }
  }, [isElectron]);

  // Sync tray state in Electron
  useEffect(() => {
    if (!isElectron) return;
    getDesktopBridge().syncTrayState({
      visible: prefs.pet_enabled,
      theme,
      soundEnabled: prefs.pet_sound_enabled,
      style: prefs.pet_style,
      autoLaunch,
    });
  }, [isElectron, prefs.pet_enabled, prefs.pet_sound_enabled, prefs.pet_style, theme, autoLaunch]);

  // Electron dynamic click-through controller (dual-driven by DOM pointermove + main-process global cursor)
  useEffect(() => {
    if (!isElectron) return;
    const bridge = getDesktopBridge();
    const ctrl = createClickThroughController(
      (ignore, forward) => {
        bridge.setIgnoreMouseEvents(ignore, forward);
      },
      8,
      collectInteractiveRects,
    );
    clickThroughRef.current = ctrl;

    const handlePoint = (x: number, y: number) => {
      ctrl.updatePointer(x, y, collectInteractiveRects());
    };
    const onPointerMove = (e: PointerEvent) => handlePoint(e.clientX, e.clientY);
    const unsubCursor = bridge.onGlobalCursor((pt) => handlePoint(pt.x, pt.y));

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      unsubCursor();
      window.removeEventListener('pointermove', onPointerMove);
      ctrl.reset();
      clickThroughRef.current = null;
    };
  }, [isElectron]);

  // Keep click-through disabled whenever a modal is open, and re-evaluate immediately when UI surfaces mount/unmount
  useEffect(() => {
    const ctrl = clickThroughRef.current;
    if (!ctrl) return;
    ctrl.setModalOpen(growthOpen || settingsOpen);
    if (growthOpen || settingsOpen) {
      getDesktopBridge().focusWindow();
      return;
    }
    const raf = window.requestAnimationFrame(() => {
      ctrl.reevaluate(collectInteractiveRects());
    });
    return () => window.cancelAnimationFrame(raf);
  }, [growthOpen, settingsOpen, prefs.pet_enabled, focusRemainingSec]);

  const handleNotify = useCallback((msg: string) => {
    notifyGlassToast(msg, 'info');
  }, []);

  const handlePrefsUpdated = useCallback((next: MotivationPreferences) => {
    setPrefs(next);
    saveCachedMotivationPrefs(next);
  }, []);

  const handleDashboardUpdated = useCallback((next: MotivationDashboardResponse) => {
    setDashboard(next);
  }, []);

  const handleChangeTheme = useCallback((nextTheme: DesktopThemeMode) => {
    setTheme(nextTheme);
    saveDesktopTheme(nextTheme);
  }, []);

  const handleResetPosition = useCallback(() => {
    const next: MotivationPreferences = {
      ...prefsRef.current,
      pet_enabled: true,
      pet_dock_x: null,
      pet_dock_y: null,
    };
    saveCachedMotivationPrefs(next);
    setPrefs(next);
    emitMotivationPrefsChanged(next);
    void motivationApi.updatePreferences({
      pet_enabled: true,
      pet_dock_x: null,
      pet_dock_y: null,
    });
    notifyGlassToast('奶娃已回到屏幕右下角', 'success');
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextSound = !prefsRef.current.pet_sound_enabled;
    if (!nextSound) stopNaiwaThunderLaugh();
    const next: MotivationPreferences = {
      ...prefsRef.current,
      pet_sound_enabled: nextSound,
    };
    saveCachedMotivationPrefs(next);
    setPrefs(next);
    emitMotivationPrefsChanged(next);
    void motivationApi.updatePreferences({ pet_sound_enabled: nextSound });
    notifyGlassToast(nextSound ? '已开启雷霆笑声' : '已静音雷霆笑声', 'info');
  }, []);

  const handleToggleStyle = useCallback(() => {
    const nextStyle = prefsRef.current.pet_style === 'lively' ? 'quiet' : 'lively';
    if (nextStyle === 'quiet') stopNaiwaThunderLaugh();
    const next: MotivationPreferences = {
      ...prefsRef.current,
      pet_style: nextStyle,
    };
    saveCachedMotivationPrefs(next);
    setPrefs(next);
    emitMotivationPrefsChanged(next);
    void motivationApi.updatePreferences({ pet_style: nextStyle });
    notifyGlassToast(
      nextStyle === 'quiet' ? '已切换为静默陪读模式' : '已切换为活力互动模式',
      'info',
    );
  }, []);

  const handleToggleAutoLaunch = useCallback(() => {
    const next = !autoLaunch;
    void getDesktopBridge()
      .setAutoLaunch(next)
      .then((actual) => {
        setAutoLaunch(actual);
        notifyGlassToast(actual ? '已开启开机自动启动' : '已关闭开机自动启动', 'info');
      });
  }, [autoLaunch]);

  const handleResetData = useCallback(() => {
    const fresh = resetLocalMotivationData();
    setTheme('light');
    setPrefs(fresh.prefs);
    setDashboard(fresh.dashboard);
    emitMotivationPrefsChanged(fresh.prefs);
    emitMotivationDashboardChanged(fresh.dashboard);
    notifyGlassToast('已恢复默认本地数据', 'info');
  }, []);

  // Tray command handler in Electron
  useEffect(() => {
    if (!isElectron) return;
    return getDesktopBridge().onTrayCommand((cmd) => {
      if (cmd.type === 'toggle-visible') {
        const nextEnabled = !prefsRef.current.pet_enabled;
        if (!nextEnabled) stopNaiwaThunderLaugh();
        const next = { ...prefsRef.current, pet_enabled: nextEnabled };
        saveCachedMotivationPrefs(next);
        setPrefs(next);
        emitMotivationPrefsChanged(next);
        void motivationApi.updatePreferences({ pet_enabled: nextEnabled });
      } else if (cmd.type === 'show') {
        const next = { ...prefsRef.current, pet_enabled: true };
        saveCachedMotivationPrefs(next);
        setPrefs(next);
        emitMotivationPrefsChanged(next);
        void motivationApi.updatePreferences({ pet_enabled: true });
      } else if (cmd.type === 'hide') {
        stopNaiwaThunderLaugh();
        const next = { ...prefsRef.current, pet_enabled: false };
        saveCachedMotivationPrefs(next);
        setPrefs(next);
        emitMotivationPrefsChanged(next);
        void motivationApi.updatePreferences({ pet_enabled: false });
      } else if (cmd.type === 'reset-position') {
        handleResetPosition();
      } else if (cmd.type === 'set-theme' && cmd.theme) {
        handleChangeTheme(cmd.theme);
      } else if (cmd.type === 'toggle-sound') {
        handleToggleSound();
      } else if (cmd.type === 'toggle-style') {
        handleToggleStyle();
      } else if (cmd.type === 'open-settings') {
        setSettingsOpen(true);
      } else if (cmd.type === 'open-growth') {
        setGrowthOpen(true);
      }
    });
  }, [isElectron, handleChangeTheme, handleResetPosition, handleToggleSound, handleToggleStyle]);

  // Local 5-minute focus countdown engine (mutex-guarded against rapid double-clicks & timer overlap)
  const completeFocusSession = useCallback(async () => {
    const sourceId = focusGuardRef.current.tryComplete();
    if (!sourceId) return;
    const minutes = focusPlannedMinRef.current;
    setFocusRemainingSec(null);
    setFocusPaused(false);
    const resp = await motivationApi.recordEvent({
      event_type: 'focus_complete',
      focus_minutes: minutes,
      source_id: sourceId,
    });
    const refreshed = await motivationApi.dashboard();
    setDashboard(refreshed);
    emitMotivationDashboardChanged(refreshed);
    emitPetEvent({
      type: 'focus:complete',
      durationMin: minutes,
      xpDelta: resp.xp_delta,
    });
    notifyGlassToast(resp.message, 'success');
  }, []);

  useEffect(() => {
    if (focusRemainingSec === null || focusPaused) return;
    if (focusRemainingSec <= 0) {
      void completeFocusSession();
      return;
    }
    const timer = window.setTimeout(() => {
      setFocusRemainingSec((prev) => (prev === null ? null : Math.max(0, prev - 1)));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [focusRemainingSec, focusPaused, completeFocusSession]);

  const handleStartQuickFocus = useCallback((minutes: number) => {
    const safeMin = Math.max(1, Math.min(60, Math.round(minutes)));
    focusPlannedMinRef.current = safeMin;
    focusGuardRef.current.startSession();
    setFocusPaused(false);
    setFocusRemainingSec(safeMin * 60);
    stopNaiwaThunderLaugh();
    emitPetEvent({ type: 'focus:start', durationMin: safeMin });
  }, []);

  const handleCancelFocus = useCallback(() => {
    focusGuardRef.current.cancelSession();
    setFocusRemainingSec(null);
    setFocusPaused(false);
    emitPetEvent({ type: 'focus:pause' });
    notifyGlassToast('已结束本次微专注', 'info');
  }, []);

  const handleToggleFavoritePoem = useCallback(
    (poemId: string, nextFav: boolean) => {
      void motivationApi
        .recordEvent({ event_type: 'poem_favorite', poem_id: poemId, favorite: nextFav })
        .then(async (resp) => {
          const refreshed = await motivationApi.dashboard();
          setDashboard(refreshed);
          emitMotivationDashboardChanged(refreshed);
          notifyGlassToast(resp.message, 'info');
        });
    },
    [],
  );

  const handleFeedFromGrowth = useCallback(() => {
    void motivationApi
      .recordEvent({ event_type: 'pet_feed', source_id: `feed:${newUuid7()}` })
      .then(async (resp) => {
        const refreshed = await motivationApi.dashboard();
        setDashboard(refreshed);
        emitMotivationDashboardChanged(refreshed);
        if (resp.ok) {
          emitPetEvent({ type: 'pet:feed', mood: resp.pet_mood });
          notifyGlassToast(resp.message, 'success');
        } else {
          notifyGlassToast(resp.message, 'warning');
        }
      });
  }, []);

  const focusRunning = focusRemainingSec !== null && !focusPaused;

  return (
    <div className="pointer-events-none relative h-full w-full overflow-hidden">
      {/* Browser preview canvas helper (never shown in transparent Electron desktop overlay) */}
      {!isElectron && (
        <div className="pointer-events-auto mx-auto mt-10 max-w-[540px] px-5 text-center">
          <div className="ds-naiwa-bubble rounded-[26px] p-5">
            <h1 className="text-[18px] font-semibold text-[var(--color-foreground)]">
              奶蛙桌宠 · Naiwa Desktop Pet（浏览器预览模式）
            </h1>
            <p className="mt-2 text-[13px] leading-relaxed text-[var(--color-muted-foreground)]">
              点击右下角奶蛙拍肚皮、拖拽移动位置、右键或点三点菜单体验 10 个定制待机动作、65%–165% 实时缩放与雷霆笑声。
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {!prefs.pet_enabled && (
                <button
                  type="button"
                  onClick={() => {
                    const next = { ...prefs, pet_enabled: true };
                    handlePrefsUpdated(next);
                    emitMotivationPrefsChanged(next);
                  }}
                  className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-[12px] font-medium text-white"
                >
                  重新呼出奶蛙
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  handleChangeTheme(
                    theme === 'light' ? 'sepia' : theme === 'sepia' ? 'dark' : 'light',
                  )
                }
                className="rounded-full border border-[var(--ds-hairline)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--color-foreground)] hover:bg-[var(--ds-subtle-hover)]"
              >
                切换主题（当前：{themeRef.current}）
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-full border border-[var(--ds-hairline)] px-3.5 py-1.5 text-[12px] font-medium text-[var(--color-foreground)] hover:bg-[var(--ds-subtle-hover)]"
              >
                打开设置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active 5-minute focus countdown capsule */}
      {focusRemainingSec !== null && (
        <LocalFocusPill
          remainingSec={focusRemainingSec}
          paused={focusPaused}
          onTogglePause={() => {
            setFocusPaused((prev) => {
              const nextPaused = !prev;
              if (nextPaused) emitPetEvent({ type: 'focus:pause' });
              else emitPetEvent({ type: 'focus:start', durationMin: focusPlannedMinRef.current });
              return nextPaused;
            });
          }}
          onCancel={handleCancelFocus}
          onFinishNow={() => void completeFocusSession()}
        />
      )}

      {/* Core 8-module Naiwa Desktop Pet */}
      {prefs.pet_enabled && (
        <NaiwaDesktopPet
          dashboard={dashboard}
          prefs={prefs}
          theme={theme}
          focusRunning={focusRunning}
          onStartQuickFocus={handleStartQuickFocus}
          onOpenHeatmap={() => setGrowthOpen(true)}
          onOpenMotivationSettings={() => setSettingsOpen(true)}
          onPrefsUpdated={handlePrefsUpdated}
          onDashboardUpdated={handleDashboardUpdated}
          onNotify={handleNotify}
          onDraggingChange={(active) => clickThroughRef.current?.setDragging(active)}
        />
      )}

      {/* Lightweight offline modals */}
      <LocalGrowthModal
        open={growthOpen}
        dashboard={dashboard}
        onToggleFavorite={handleToggleFavoritePoem}
        onFeedSnack={handleFeedFromGrowth}
        onClose={() => setGrowthOpen(false)}
      />

      <LocalSettingsModal
        open={settingsOpen}
        theme={theme}
        prefs={prefs}
        isElectron={isElectron}
        autoLaunch={autoLaunch}
        onChangeTheme={handleChangeTheme}
        onToggleSound={handleToggleSound}
        onToggleStyle={handleToggleStyle}
        onToggleAutoLaunch={handleToggleAutoLaunch}
        onResetPosition={handleResetPosition}
        onResetData={handleResetData}
        onClose={() => setSettingsOpen(false)}
      />

      <SonnerGlassToaster theme={theme} />
    </div>
  );
}

export default App;
