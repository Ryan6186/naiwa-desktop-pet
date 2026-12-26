export interface HitRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function isPointInInteractiveRects(
  x: number,
  y: number,
  rects: readonly HitRect[],
  paddingPx = 6,
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || rects.length === 0) {
    return false;
  }
  const pad = Math.max(0, paddingPx);
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (
      r.right > r.left &&
      r.bottom > r.top &&
      x >= r.left - pad &&
      x <= r.right + pad &&
      y >= r.top - pad &&
      y <= r.bottom + pad
    ) {
      return true;
    }
  }
  return false;
}

export interface ClickThroughController {
  setDragging(active: boolean): void;
  setModalOpen(open: boolean): void;
  updatePointer(x: number, y: number, interactiveRects: readonly HitRect[]): void;
  reevaluate(interactiveRects?: readonly HitRect[]): void;
  getIgnored(): boolean;
  reset(): void;
}

/**
 * Deduplicated click-through state controller for transparent Electron desktop overlays.
 * Guarantees click-through stays disabled while dragging or while a modal is open,
 * immediately re-evaluates against the last known pointer position when locks release or UI unmounts,
 * and avoids redundant IPC calls when hover state does not change.
 */
export function createClickThroughController(
  setIgnore: (ignore: boolean, forward: boolean) => void,
  paddingPx = 6,
  getRects?: () => readonly HitRect[],
): ClickThroughController {
  let ignored = true;
  let dragging = false;
  let modalOpen = false;
  let lastPointer: { x: number; y: number } | null = null;

  const applyIgnored = (next: boolean) => {
    if (next === ignored) return;
    ignored = next;
    setIgnore(next, true);
  };

  const evaluateCurrent = (explicitRects?: readonly HitRect[]) => {
    if (dragging || modalOpen) {
      applyIgnored(false);
      return;
    }
    const rects = explicitRects ?? getRects?.();
    if (!rects) return;
    if (!lastPointer) {
      applyIgnored(true);
      return;
    }
    const inside = isPointInInteractiveRects(lastPointer.x, lastPointer.y, rects, paddingPx);
    applyIgnored(!inside);
  };

  return {
    setDragging(active: boolean) {
      dragging = active;
      evaluateCurrent();
    },

    setModalOpen(open: boolean) {
      modalOpen = open;
      evaluateCurrent();
    },

    updatePointer(x: number, y: number, interactiveRects: readonly HitRect[]) {
      lastPointer = { x, y };
      evaluateCurrent(interactiveRects);
    },

    reevaluate(interactiveRects?: readonly HitRect[]) {
      evaluateCurrent(interactiveRects);
    },

    getIgnored() {
      return ignored;
    },

    reset() {
      dragging = false;
      modalOpen = false;
      lastPointer = null;
      applyIgnored(true);
    },
  };
}
