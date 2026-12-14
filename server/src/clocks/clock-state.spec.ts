import {
  describeClock,
  DOUBLE_CLICK_WINDOW_MS,
  FORGOTTEN_SESSION_MS,
  isDoubleClick,
  isForgotten,
} from './clock-state.js';

const NOW = new Date('2026-12-14T09:00:00.000Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms);

describe('describeClock', () => {
  it('is OUT without an open session', () => {
    expect(describeClock(null, NOW)).toEqual({ status: 'OUT' });
  });

  it('is IN since the clock-in of the open session', () => {
    const since = ago(2 * 60 * 60 * 1000);

    expect(describeClock({ id: 'session', clockIn: since }, NOW)).toEqual({
      status: 'IN',
      sessionId: 'session',
      since,
      forgotten: false,
    });
  });

  it('flags an open session as forgotten after 13 hours', () => {
    const state = describeClock(
      { id: 'session', clockIn: ago(FORGOTTEN_SESSION_MS) },
      NOW,
    );

    expect(state).toMatchObject({ status: 'IN', forgotten: true });
  });
});

describe('isForgotten', () => {
  it('never flags a closed session', () => {
    expect(
      isForgotten(
        { clockIn: ago(FORGOTTEN_SESSION_MS * 2), clockOut: NOW },
        NOW,
      ),
    ).toBe(false);
  });

  it('does not flag an open session just under 13 hours', () => {
    expect(
      isForgotten(
        { clockIn: ago(FORGOTTEN_SESSION_MS - 1), clockOut: null },
        NOW,
      ),
    ).toBe(false);
  });
});

describe('isDoubleClick', () => {
  it('is false for a first clock', () => {
    expect(isDoubleClick(null, NOW)).toBe(false);
  });

  it('is true within 10 seconds of the last change', () => {
    expect(isDoubleClick(ago(DOUBLE_CLICK_WINDOW_MS - 1), NOW)).toBe(true);
  });

  it('is false once 10 seconds have passed', () => {
    expect(isDoubleClick(ago(DOUBLE_CLICK_WINDOW_MS), NOW)).toBe(false);
  });
});
