export type CraftFeedbackKind =
  | 'tap'
  | 'complete'
  | 'milestone'
  | 'detent'
  | 'correct'
  | 'soft-error';

/** Free-free glass bar 2nd bending eigenmode ratio (~2.756× fundamental) for warm organic glass transients. */
export const GLASS_HARMONIC_RATIO = 2.76;
export const MAX_GLASS_TRANSIENT_DECAY_SEC = 0.025;
export const MAX_GLASS_TRANSIENT_GAIN = 0.018;

export const CRAFT_FEEDBACK_STORAGE_KEY = 'naiwa:craft-haptics';
const CRAFT_FEEDBACK_CHANGE_EVENT = 'naiwa:craft-haptics-change';

let sharedAudioContext: AudioContext | null = null;
let inMemoryCraftFeedbackEnabled: boolean | null = null;
let failedCraftStorageRef: Storage | null = null;

function getStorage(): Storage | null {
  try {
    if (typeof localStorage !== 'undefined' && localStorage !== null) {
      return localStorage;
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return null;
}

export function isCraftFeedbackEnabled(): boolean {
  const storage = getStorage();
  if (!storage) {
    return inMemoryCraftFeedbackEnabled ?? true;
  }
  try {
    const raw = storage.getItem(CRAFT_FEEDBACK_STORAGE_KEY);
    if (raw === null) {
      if (failedCraftStorageRef === storage && inMemoryCraftFeedbackEnabled !== null) {
        return inMemoryCraftFeedbackEnabled;
      }
      return true;
    }
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'false' || normalized === '0' || normalized === 'off') {
      return false;
    }
    return true;
  } catch {
    return inMemoryCraftFeedbackEnabled ?? true;
  }
}

export function setCraftFeedbackEnabled(enabled: boolean): void {
  inMemoryCraftFeedbackEnabled = enabled;
  const storage = getStorage();
  if (storage) {
    try {
      storage.setItem(CRAFT_FEEDBACK_STORAGE_KEY, enabled ? 'true' : 'false');
      if (failedCraftStorageRef === storage) {
        failedCraftStorageRef = null;
      }
    } catch {
      failedCraftStorageRef = storage;
    }
  }
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    try {
      window.dispatchEvent(
        new CustomEvent(CRAFT_FEEDBACK_CHANGE_EVENT, { detail: { enabled } }),
      );
    } catch {
      // Ignore event dispatch failures in non-DOM test runtimes
    }
  }
}

export function subscribeCraftFeedback(listener: (enabled: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => undefined;
  }
  const onChange = (event: Event) => {
    const detail = (event as CustomEvent<{ enabled?: boolean }>).detail;
    listener(typeof detail?.enabled === 'boolean' ? detail.enabled : isCraftFeedbackEnabled());
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === CRAFT_FEEDBACK_STORAGE_KEY) {
      listener(isCraftFeedbackEnabled());
    }
  };
  window.addEventListener(CRAFT_FEEDBACK_CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CRAFT_FEEDBACK_CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function scheduleDampedGlassTransient(
  ctx: AudioContext,
  startTime: number,
  fundamentalHz: number,
  endFundamentalHz: number,
  decaySec: number,
  fundamentalGain: number,
  harmonicGain: number,
): void {
  const safeDecay = Math.min(MAX_GLASS_TRANSIENT_DECAY_SEC, Math.max(0.008, decaySec));
  const totalGain = fundamentalGain + harmonicGain;
  const scale = totalGain > MAX_GLASS_TRANSIENT_GAIN ? MAX_GLASS_TRANSIENT_GAIN / totalGain : 1;
  const fGain = fundamentalGain * scale;
  const hGain = harmonicGain * scale;
  const attackSec = Math.min(0.0015, safeDecay * 0.14);

  const fundOsc = ctx.createOscillator();
  const fundEnv = ctx.createGain();
  fundOsc.type = 'sine';
  fundOsc.frequency.setValueAtTime(fundamentalHz, startTime);
  if (endFundamentalHz !== fundamentalHz) {
    fundOsc.frequency.exponentialRampToValueAtTime(endFundamentalHz, startTime + safeDecay);
  }
  fundEnv.gain.setValueAtTime(0.0001, startTime);
  fundEnv.gain.linearRampToValueAtTime(fGain, startTime + attackSec);
  fundEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDecay);
  fundOsc.connect(fundEnv);
  fundEnv.connect(ctx.destination);
  fundOsc.start(startTime);
  fundOsc.stop(startTime + safeDecay + 0.003);

  if (hGain > 0.0004) {
    const harmOsc = ctx.createOscillator();
    const harmEnv = ctx.createGain();
    const harmDecay = Math.max(0.006, safeDecay * 0.56);
    harmOsc.type = 'sine';
    harmOsc.frequency.setValueAtTime(fundamentalHz * GLASS_HARMONIC_RATIO, startTime);
    if (endFundamentalHz !== fundamentalHz) {
      harmOsc.frequency.exponentialRampToValueAtTime(
        endFundamentalHz * GLASS_HARMONIC_RATIO,
        startTime + harmDecay,
      );
    }
    harmEnv.gain.setValueAtTime(0.0001, startTime);
    harmEnv.gain.linearRampToValueAtTime(hGain, startTime + attackSec);
    harmEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + harmDecay);
    harmOsc.connect(harmEnv);
    harmEnv.connect(ctx.destination);
    harmOsc.start(startTime);
    harmOsc.stop(startTime + harmDecay + 0.003);
  }
}

/**
 * Ultra-subtle Apple-like Web Audio dual-partial damped glass transient
 * (fundamental + 2.76× harmonic, <=25ms decay, <=0.018 peak gain).
 */
export function playQuietCraftFeedback(kind: CraftFeedbackKind): void {
  if (!isCraftFeedbackEnabled()) return;
  if (typeof window === 'undefined') return;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      if (kind === 'milestone') {
        navigator.vibrate([8, 35, 10]);
      } else if (kind === 'correct') {
        navigator.vibrate([6, 22, 8]);
      } else if (kind === 'soft-error') {
        navigator.vibrate([10, 26, 12]);
      } else if (kind === 'detent') {
        navigator.vibrate(7);
      } else {
        navigator.vibrate(6);
      }
    }
  } catch {
    // Ignore unsupported vibration APIs
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const trigger = () => {
      if (!isCraftFeedbackEnabled()) return;
      try {
        const now = ctx.currentTime + 0.002;
        if (kind === 'tap') {
          scheduleDampedGlassTransient(ctx, now, 920, 880, 0.018, 0.011, 0.004);
        } else if (kind === 'detent') {
          scheduleDampedGlassTransient(ctx, now, 1180, 1090, 0.014, 0.012, 0.0045);
        } else if (kind === 'correct') {
          scheduleDampedGlassTransient(ctx, now, 880, 880, 0.02, 0.0105, 0.0035);
          scheduleDampedGlassTransient(ctx, now + 0.036, 1318, 1318, 0.024, 0.012, 0.004);
        } else if (kind === 'soft-error') {
          scheduleDampedGlassTransient(ctx, now, 310, 276, 0.024, 0.013, 0.0025);
          scheduleDampedGlassTransient(ctx, now + 0.042, 255, 228, 0.025, 0.011, 0.002);
        } else if (kind === 'complete') {
          scheduleDampedGlassTransient(ctx, now, 988, 960, 0.022, 0.012, 0.004);
        } else {
          scheduleDampedGlassTransient(ctx, now, 880, 860, 0.022, 0.011, 0.004);
          scheduleDampedGlassTransient(ctx, now + 0.048, 1318, 1290, 0.025, 0.013, 0.0045);
        }
      } catch {
        // Silent no-op
      }
    };

    if (ctx.state === 'suspended') {
      void ctx.resume().then(trigger).catch(() => undefined);
    } else if (ctx.state === 'running') {
      trigger();
    }
  } catch {
    // Silent no-op
  }
}
