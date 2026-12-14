export const FORGOTTEN_SESSION_MS = 13 * 60 * 60 * 1000;
export const DOUBLE_CLICK_WINDOW_MS = 10 * 1000;

export interface SessionTimes {
  clockIn: Date;
  clockOut: Date | null;
}

export interface OpenSession {
  id: string;
  clockIn: Date;
}

export type ClockState =
  | { status: 'OUT' }
  | { status: 'IN'; sessionId: string; since: Date; forgotten: boolean };

export function isForgotten(session: SessionTimes, now: Date): boolean {
  return (
    session.clockOut === null &&
    now.getTime() - session.clockIn.getTime() >= FORGOTTEN_SESSION_MS
  );
}

export function describeClock(open: OpenSession | null, now: Date): ClockState {
  if (!open) {
    return { status: 'OUT' };
  }

  return {
    status: 'IN',
    sessionId: open.id,
    since: open.clockIn,
    forgotten: isForgotten({ ...open, clockOut: null }, now),
  };
}

export function isDoubleClick(lastChange: Date | null, now: Date): boolean {
  return (
    lastChange !== null &&
    now.getTime() - lastChange.getTime() < DOUBLE_CLICK_WINDOW_MS
  );
}
