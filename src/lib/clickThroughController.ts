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
  getIgnored(): boolean;
  reset(): void;
}

/**
 * Deduplicated click-through state controller for transparent Electron desktop overlays.
 * Guarantees click-through stays disabled while dragging or while a modal is open,
 * and avoids redundant IPC calls when hover state does not change.
 */
export function createClickThroughController(
  setIgnore: (ignore: boolean, forward: boolean) => void,
  paddingPx = 6,
): ClickThroughController {
  let ignored = true;
  let dragging = false;
  let modalOpen = false;

  const applyIgnored = (next: boolean) => {
    if (next === ignored) return;
    ignored = next;
    setIgnore(next, true);
  };

  return {
    setDragging(active: boolean) {
      dragging = active;
      if (dragging || modalOpen) {
        applyIgnored(false);
      }
    },

    setModalOpen(open: boolean) {
      modalOpen = open;
      if (dragging || modalOpen) {
        applyIgnored(false);
      }
    },

    updatePointer(x: number, y: number, interactiveRects: readonly HitRect[]) {
      if (dragging || modalOpen) {
        applyIgnored(false);
        return;
      }
      const inside = isPointInInteractiveRects(x, y, interactiveRects, paddingPx);
      applyIgnored(!inside);
    },

    getIgnored() {
      return ignored;
    },

    reset() {
      dragging = false;
      modalOpen = false;
      applyIgnored(true);
    },
  };
}
