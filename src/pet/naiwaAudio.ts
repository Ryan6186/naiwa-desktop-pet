/**
 * Dedicated Web Audio engine for Naiwa's signature 「奶蛙雷霆笑声」.
 *
 * Asset: `/assets/pet/naifrog-laugh.mp3` (41 KiB, 3.4s mono loudness-normalized MP3,
 * MIT licensed via `mosterpath/pet-nailong`).
 *
 * Design guarantees (GPT-6.3-Astra Audio Architecture):
 * - Lazily created shared `AudioContext` resumed inside trusted click/keyboard gesture.
 * - Single fetch + `decodeAudioData` cached `AudioBuffer` (HTML5 `<audio>` fallback if Web Audio unavailable).
 * - Smooth 10ms attack and 80ms release gain envelope (`0.58` comfortable peak volume).
 * - Independent 3.8s monotonic cooldown reserved BEFORE async decode.
 * - Single active playback maximum; generation counter invalidates in-flight loads on stop/mute/focus/hide/unmount.
 * - 100% silent fail-safe: audio errors never throw or disrupt visual belly-pat interaction.
 */

export const NAIWA_LAUGH_AUDIO_URL = '/assets/pet/naifrog-laugh.mp3';
export const NAIWA_LAUGH_COOLDOWN_MS = 3800;
export const NAIWA_LAUGH_PEAK_GAIN = 0.58;
export const NAIWA_LAUGH_ATTACK_SEC = 0.01;
export const NAIWA_LAUGH_RELEASE_SEC = 0.08;

export interface PlayNaiwaThunderLaughOptions {
  enabled: boolean;
  quietStyle: boolean;
  focusRunning: boolean;
  hidden?: boolean;
  /** Optional monotonic timestamp (ms) override for deterministic tests. */
  now?: number;
}

interface ActiveWebAudioPlayback {
  ctx: AudioContext;
  source: AudioBufferSourceNode;
  gain: GainNode;
  gen: number;
}

let sharedAudioContext: AudioContext | null = null;
let cachedAudioBuffer: AudioBuffer | null = null;
let inflightDecodePromise: Promise<AudioBuffer | null> | null = null;
let activeWebAudio: ActiveWebAudioPlayback | null = null;
let activeHtmlAudio: HTMLAudioElement | null = null;
let cachedHtmlAudio: HTMLAudioElement | null = null;
let htmlFadeTimer: ReturnType<typeof setInterval> | null = null;
let lastTriggeredAtMs: number | null = null;
let playbackGen = 0;

function getMonotonicNowMs(override?: number): number {
  if (typeof override === 'number' && Number.isFinite(override)) {
    return override;
  }
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function isDocumentCurrentlyHidden(explicitHidden?: boolean): boolean {
  if (typeof explicitHidden === 'boolean') {
    return explicitHidden;
  }
  if (typeof document === 'undefined') {
    return false;
  }
  return document.hidden === true || document.visibilityState === 'hidden';
}

function getAudioContextCtor(): (new () => AudioContext) | null {
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
  const g = globalThis as unknown as Record<string, unknown>;
  const ctor =
    (win?.AudioContext as (new () => AudioContext) | undefined) ??
    (win?.webkitAudioContext as (new () => AudioContext) | undefined) ??
    (g.AudioContext as (new () => AudioContext) | undefined) ??
    (g.webkitAudioContext as (new () => AudioContext) | undefined);
  return typeof ctor === 'function' ? ctor : null;
}

function getHtmlAudioCtor(): (new (src?: string) => HTMLAudioElement) | null {
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
  const g = globalThis as unknown as Record<string, unknown>;
  const ctor =
    (win?.Audio as (new (src?: string) => HTMLAudioElement) | undefined) ??
    (g.Audio as (new (src?: string) => HTMLAudioElement) | undefined);
  return typeof ctor === 'function' ? ctor : null;
}

function getOrCreateSharedAudioContext(): AudioContext | null {
  if (sharedAudioContext && sharedAudioContext.state !== 'closed') {
    return sharedAudioContext;
  }
  const AudioCtx = getAudioContextCtor();
  if (!AudioCtx) {
    return null;
  }
  try {
    sharedAudioContext = new AudioCtx();
    return sharedAudioContext;
  } catch {
    return null;
  }
}

function fadeOutAndStopActivePlayback(): void {
  if (activeWebAudio) {
    const current = activeWebAudio;
    activeWebAudio = null;
    const disconnectNodes = () => {
      try {
        current.source.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      try {
        current.gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };
    try {
      if ((current.ctx.state as string) !== 'running') {
        current.source.onended = null;
        try {
          current.source.stop();
        } catch {
          // Ignore already-stopped source
        }
        disconnectNodes();
      } else {
        const now = Number.isFinite(current.ctx.currentTime) ? current.ctx.currentTime : 0;
        const gainParam = current.gain.gain;
        if (typeof gainParam.cancelScheduledValues === 'function') {
          gainParam.cancelScheduledValues(now);
        }
        const currentValue =
          typeof gainParam.value === 'number' && Number.isFinite(gainParam.value)
            ? Math.max(0.0001, gainParam.value)
            : NAIWA_LAUGH_PEAK_GAIN;
        if (typeof gainParam.setValueAtTime === 'function') {
          gainParam.setValueAtTime(currentValue, now);
        }
        if (typeof gainParam.linearRampToValueAtTime === 'function') {
          gainParam.linearRampToValueAtTime(0.0001, now + NAIWA_LAUGH_RELEASE_SEC);
        }
        // Preserve onended cleanup so source & gain disconnect cleanly after the 80ms fade-out
        current.source.onended = () => {
          if (activeWebAudio?.source === current.source) {
            activeWebAudio = null;
          }
          disconnectNodes();
        };
        current.source.stop(now + NAIWA_LAUGH_RELEASE_SEC + 0.005);
      }
    } catch {
      current.source.onended = null;
      try {
        current.source.stop();
      } catch {
        // Ignore already-stopped source
      }
      disconnectNodes();
    }
  }

  if (htmlFadeTimer !== null) {
    clearInterval(htmlFadeTimer);
    htmlFadeTimer = null;
  }

  if (activeHtmlAudio) {
    const audio = activeHtmlAudio;
    activeHtmlAudio = null;
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore media pause failures
    }
  }
}

function loadAndDecodeLaughBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (cachedAudioBuffer) {
    return Promise.resolve(cachedAudioBuffer);
  }
  if (inflightDecodePromise) {
    return inflightDecodePromise;
  }
  if (typeof fetch !== 'function') {
    return Promise.resolve(null);
  }

  const pending = (async (): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(NAIWA_LAUGH_AUDIO_URL);
      if (!response || !response.ok) {
        return null;
      }
      const rawBuffer = await response.arrayBuffer();
      if (!rawBuffer || rawBuffer.byteLength === 0) {
        return null;
      }
      const copy = typeof rawBuffer.slice === 'function' ? rawBuffer.slice(0) : rawBuffer;
      const decoded = await ctx.decodeAudioData(copy);
      if (!decoded) {
        return null;
      }
      cachedAudioBuffer = decoded;
      return decoded;
    } catch {
      return null;
    } finally {
      inflightDecodePromise = null;
    }
  })();

  inflightDecodePromise = pending;
  return pending;
}

function startDecodedBufferPlayback(ctx: AudioContext, buffer: AudioBuffer, myGen: number): boolean {
  if (myGen !== playbackGen) {
    return false;
  }
  // Bail cleanly unless AudioContext is actively running so audio never queues onto a
  // suspended or iOS Safari 'interrupted' context and bursts unexpectedly later.
  if ((ctx.state as string) !== 'running') {
    return false;
  }
  if (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')) {
    return false;
  }

  // Enforce single active laugh maximum
  fadeOutAndStopActivePlayback();

  try {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;

    const startTime = Number.isFinite(ctx.currentTime) ? ctx.currentTime : 0;
    const duration =
      typeof buffer.duration === 'number' && Number.isFinite(buffer.duration) && buffer.duration > 0
        ? buffer.duration
        : 3.4;

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(NAIWA_LAUGH_PEAK_GAIN, startTime + NAIWA_LAUGH_ATTACK_SEC);

    if (duration > NAIWA_LAUGH_ATTACK_SEC + NAIWA_LAUGH_RELEASE_SEC) {
      const releaseStart = startTime + duration - NAIWA_LAUGH_RELEASE_SEC;
      gain.gain.setValueAtTime(NAIWA_LAUGH_PEAK_GAIN, releaseStart);
      gain.gain.linearRampToValueAtTime(0.0001, startTime + duration);
    } else {
      gain.gain.linearRampToValueAtTime(
        0.0001,
        startTime + Math.max(NAIWA_LAUGH_ATTACK_SEC + 0.01, duration),
      );
    }

    source.connect(gain);
    gain.connect(ctx.destination);

    const record: ActiveWebAudioPlayback = { ctx, source, gain, gen: myGen };
    activeWebAudio = record;

    source.onended = () => {
      if (activeWebAudio?.source === source) {
        activeWebAudio = null;
      }
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    };

    source.start(startTime);
    return true;
  } catch {
    // Silent fail-safe: visual laugh never breaks
    return false;
  }
}

function playHtmlAudioFallback(myGen: number): boolean {
  const AudioCtor = getHtmlAudioCtor();
  if (!AudioCtor) {
    return false;
  }
  try {
    fadeOutAndStopActivePlayback();
    if (!cachedHtmlAudio) {
      cachedHtmlAudio = new AudioCtor(NAIWA_LAUGH_AUDIO_URL);
      cachedHtmlAudio.preload = 'auto';
    }
    const audio = cachedHtmlAudio;
    audio.currentTime = 0;
    audio.volume = NAIWA_LAUGH_PEAK_GAIN;
    activeHtmlAudio = audio;
    audio.onended = () => {
      if (activeHtmlAudio === audio) {
        activeHtmlAudio = null;
      }
    };
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.then === 'function') {
      void playPromise
        .then(() => {
          if (myGen !== playbackGen && activeHtmlAudio === audio) {
            fadeOutAndStopActivePlayback();
          }
        })
        .catch(() => {
          if (activeHtmlAudio === audio) {
            activeHtmlAudio = null;
          }
        });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Triggers Naiwa's signature Thunder Laugh with strict library-safe silent guards,
 * monotonic 3.8s cooldown reserved prior to async decode, and 10ms/80ms envelope.
 * Returns `true` when playback was accepted/initiated, `false` when silenced/cooled-down/unavailable.
 */
export function playNaiwaThunderLaugh(options: PlayNaiwaThunderLaughOptions): boolean {
  const isHidden = isDocumentCurrentlyHidden(options.hidden);
  if (!options.enabled || options.quietStyle || options.focusRunning || isHidden) {
    return false;
  }

  const now = getMonotonicNowMs(options.now);
  if (lastTriggeredAtMs !== null && now - lastTriggeredAtMs < NAIWA_LAUGH_COOLDOWN_MS) {
    return false;
  }

  const prevTriggeredAtMs = lastTriggeredAtMs;
  const ctx = getOrCreateSharedAudioContext();
  if (!ctx) {
    // Clean HTML5 <audio> fallback when Web Audio API is unavailable
    if (!getHtmlAudioCtor()) {
      return false;
    }
    // Reserve cooldown BEFORE playback attempt
    lastTriggeredAtMs = now;
    const myGen = ++playbackGen;
    const ok = playHtmlAudioFallback(myGen);
    if (!ok && myGen === playbackGen) {
      lastTriggeredAtMs = prevTriggeredAtMs;
    }
    return ok;
  }

  // Reserve monotonic cooldown BEFORE async fetch/decode/resume
  lastTriggeredAtMs = now;
  const myGen = ++playbackGen;

  // Resume AudioContext synchronously inside the user gesture callstack for BOTH
  // 'suspended' and iOS/iPadOS Safari 'interrupted' states.
  let resumePromise: Promise<void> | null = null;
  if ((ctx.state as string) !== 'running' && typeof ctx.resume === 'function') {
    try {
      resumePromise = ctx.resume().catch(() => undefined);
    } catch {
      resumePromise = null;
    }
  }

  // Fast path: already decoded & actively running -> start immediately with 0ms delay
  if (cachedAudioBuffer && (ctx.state as string) === 'running' && !resumePromise) {
    if (!startDecodedBufferPlayback(ctx, cachedAudioBuffer, myGen) && myGen === playbackGen) {
      lastTriggeredAtMs = prevTriggeredAtMs;
    }
    return true;
  }

  void (async () => {
    try {
      const [buffer] = await Promise.all([
        loadAndDecodeLaughBuffer(ctx),
        resumePromise ?? Promise.resolve(),
      ]);
      if (myGen !== playbackGen) {
        return;
      }
      if (!buffer) {
        // Reset cooldown on fetch/decode failure so the user can retry immediately
        lastTriggeredAtMs = prevTriggeredAtMs;
        return;
      }
      if (isDocumentCurrentlyHidden(options.hidden)) {
        return;
      }
      if (!startDecodedBufferPlayback(ctx, buffer, myGen) && myGen === playbackGen) {
        lastTriggeredAtMs = prevTriggeredAtMs;
      }
    } catch {
      if (myGen === playbackGen) {
        lastTriggeredAtMs = prevTriggeredAtMs;
      }
    }
  })();

  return true;
}

/**
 * Immediately invalidates any pending async laugh decode and smoothly fades out
 * any currently playing Thunder Laugh within 80ms.
 */
export function stopNaiwaThunderLaugh(): void {
  playbackGen += 1;
  fadeOutAndStopActivePlayback();
}

/**
 * Deterministic test helper to clear cached AudioContext, AudioBuffer, cooldown, and active playback.
 */
export function resetNaiwaAudioForTest(): void {
  playbackGen += 1;
  fadeOutAndStopActivePlayback();
  if (sharedAudioContext && typeof sharedAudioContext.close === 'function') {
    try {
      void sharedAudioContext.close().catch(() => undefined);
    } catch {
      // Ignore close failures
    }
  }
  sharedAudioContext = null;
  cachedAudioBuffer = null;
  inflightDecodePromise = null;
  activeWebAudio = null;
  activeHtmlAudio = null;
  cachedHtmlAudio = null;
  lastTriggeredAtMs = null;
  playbackGen = 0;
}
