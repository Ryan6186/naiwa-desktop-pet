import { describe, expect, it } from 'vitest';
import { createFocusSessionGuard } from '../focusSessionGuard';

describe('focusSessionGuard (Review Fix #5: single-award completion mutex)', () => {
  it('mints one stable sourceId per session and rejects duplicate rapid completions', () => {
    const guard = createFocusSessionGuard(() => 'uuid-1');

    // No active session -> cannot complete
    expect(guard.tryComplete()).toBeNull();

    guard.startSession();
    const first = guard.tryComplete();
    expect(first).toBe('focus:uuid-1');

    // Second rapid click or simultaneous timer tick must be rejected
    expect(guard.tryComplete()).toBeNull();
    expect(guard.tryComplete()).toBeNull();
  });

  it('cancels cleanly and mints a fresh id on subsequent session', () => {
    let seq = 0;
    const guard = createFocusSessionGuard(() => `uuid-${++seq}`);

    guard.startSession();
    guard.cancelSession();
    expect(guard.tryComplete()).toBeNull();

    guard.startSession();
    expect(guard.tryComplete()).toBe('focus:uuid-2');
  });
});
