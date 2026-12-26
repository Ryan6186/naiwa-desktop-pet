import { describe, expect, it, vi } from 'vitest';
import {
  createClickThroughController,
  isPointInInteractiveRects,
  type HitRect,
} from '../clickThroughController';

describe('clickThroughController (Review Focus #3: drag-lock, modal-lock & deduped pass-through)', () => {
  const PET_RECT: HitRect = { left: 1000, top: 600, right: 1100, bottom: 700 };

  it('detects hit rects with configurable padding and rejects empty space', () => {
    expect(isPointInInteractiveRects(1050, 650, [PET_RECT], 4)).toBe(true);
    expect(isPointInInteractiveRects(997, 650, [PET_RECT], 4)).toBe(true);
    expect(isPointInInteractiveRects(200, 200, [PET_RECT], 4)).toBe(false);
    expect(isPointInInteractiveRects(1050, 650, [], 4)).toBe(false);
  });

  it('starts ignored=true, switches once on enter/leave, and deduplicates redundant IPC calls', () => {
    const setIgnore = vi.fn();
    const ctrl = createClickThroughController(setIgnore);

    expect(ctrl.getIgnored()).toBe(true);

    // Move over empty desktop -> already ignored, 0 calls
    ctrl.updatePointer(100, 100, [PET_RECT]);
    expect(setIgnore).not.toHaveBeenCalled();

    // Enter pet bounds -> switches to interactive (ignore=false) once
    ctrl.updatePointer(1050, 650, [PET_RECT]);
    ctrl.updatePointer(1060, 660, [PET_RECT]);
    expect(setIgnore).toHaveBeenCalledTimes(1);
    expect(setIgnore).toHaveBeenLastCalledWith(false, true);
    expect(ctrl.getIgnored()).toBe(false);

    // Leave pet bounds -> switches back to pass-through (ignore=true) once
    ctrl.updatePointer(50, 50, [PET_RECT]);
    ctrl.updatePointer(60, 60, [PET_RECT]);
    expect(setIgnore).toHaveBeenCalledTimes(2);
    expect(setIgnore).toHaveBeenLastCalledWith(true, true);
    expect(ctrl.getIgnored()).toBe(true);
  });

  it('keeps click-through disabled while dragging even if fast pointer sweep leaves hit rects', () => {
    const setIgnore = vi.fn();
    const ctrl = createClickThroughController(setIgnore);

    ctrl.setDragging(true);
    expect(ctrl.getIgnored()).toBe(false);
    expect(setIgnore).toHaveBeenLastCalledWith(false, true);

    // Fast sweep far away from PET_RECT must NEVER re-enable click-through mid-drag
    ctrl.updatePointer(10, 10, [PET_RECT]);
    ctrl.updatePointer(20, 20, []);
    expect(ctrl.getIgnored()).toBe(false);
    expect(setIgnore).toHaveBeenCalledTimes(1);

    // Releasing drag restores normal hit-testing on next pointer move
    ctrl.setDragging(false);
    ctrl.updatePointer(10, 10, [PET_RECT]);
    expect(ctrl.getIgnored()).toBe(true);
    expect(setIgnore).toHaveBeenLastCalledWith(true, true);
  });

  it('locks click-through disabled whenever a modal (growth/settings) is open', () => {
    const setIgnore = vi.fn();
    const ctrl = createClickThroughController(setIgnore);

    ctrl.setModalOpen(true);
    expect(ctrl.getIgnored()).toBe(false);

    ctrl.updatePointer(5, 5, []);
    expect(ctrl.getIgnored()).toBe(false);

    ctrl.setModalOpen(false);
    ctrl.updatePointer(5, 5, []);
    expect(ctrl.getIgnored()).toBe(true);
  });

  it('re-evaluates hit-testing immediately on setModalOpen(false), setDragging(false), and reevaluate() without waiting for pointer move (Review Fix #1)', () => {
    const setIgnore = vi.fn();
    let currentRects: HitRect[] = [PET_RECT];
    const ctrl = createClickThroughController(setIgnore, 6, () => currentRects);

    // Pointer sits over empty desktop (50, 50) while modal opens, then modal closes via Escape without moving pointer
    ctrl.updatePointer(50, 50, currentRects);
    ctrl.setModalOpen(true);
    expect(ctrl.getIgnored()).toBe(false);

    ctrl.setModalOpen(false);
    // Must immediately return to ignored=true without another updatePointer call
    expect(ctrl.getIgnored()).toBe(true);
    expect(setIgnore).toHaveBeenLastCalledWith(true, true);

    // Drag ends with pointer outside PET_RECT -> immediately restores ignored=true
    ctrl.setDragging(true);
    ctrl.updatePointer(20, 20, currentRects);
    expect(ctrl.getIgnored()).toBe(false);
    ctrl.setDragging(false);
    expect(ctrl.getIgnored()).toBe(true);

    // Pet hides while pointer rests on where pet used to be -> reevaluate() restores ignored=true
    ctrl.updatePointer(1050, 650, currentRects);
    expect(ctrl.getIgnored()).toBe(false);
    currentRects = [];
    ctrl.reevaluate();
    expect(ctrl.getIgnored()).toBe(true);
  });
});
