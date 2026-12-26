import { newUuid7 } from './uuid';

export interface FocusSessionGuard {
  startSession(): string;
  cancelSession(): void;
  tryComplete(): string | null;
}

/**
 * Single-award completion guard preventing duplicate XP/snack awards when
 * rapid double-clicks on "finish now" race with the 1-second countdown timer.
 */
export function createFocusSessionGuard(
  idGenerator: () => string = newUuid7,
): FocusSessionGuard {
  let activeSourceId: string | null = null;

  return {
    startSession(): string {
      activeSourceId = `focus:${idGenerator()}`;
      return activeSourceId;
    },

    cancelSession(): void {
      activeSourceId = null;
    },

    tryComplete(): string | null {
      if (!activeSourceId) return null;
      const claimed = activeSourceId;
      activeSourceId = null;
      return claimed;
    },
  };
}
