export interface DaySession {
  id: string;
  clockIn: Date;
  clockOut: Date | null;
}

export interface Span {
  clockIn: Date;
  clockOut: Date;
}

export interface SessionChange {
  id: string;
  before: { clockIn: Date; clockOut: Date | null };
  after: { clockIn: Date; clockOut: Date | null };
}

export type ApprovalPlan =
  { kind: 'create'; span: Span } | { kind: 'update'; changes: SessionChange[] };

export function planApproval(sessions: DaySession[], span: Span): ApprovalPlan {
  if (span.clockOut <= span.clockIn) {
    throw new RangeError('clockOut must be after clockIn');
  }

  if (sessions.length === 0) {
    return { kind: 'create', span };
  }

  const first = sessions[0];
  const last = sessions[sessions.length - 1];

  if (sessions.length === 1) {
    return {
      kind: 'update',
      changes: [change(first, span.clockIn, span.clockOut)],
    };
  }

  if (first.clockOut && span.clockIn >= first.clockOut) {
    throw new RangeError('The new arrival is after the first departure');
  }

  if (span.clockOut <= last.clockIn) {
    throw new RangeError('The new departure is before the last arrival');
  }

  return {
    kind: 'update',
    changes: [
      change(first, span.clockIn, first.clockOut),
      change(last, last.clockIn, span.clockOut),
    ],
  };
}

function change(
  session: DaySession,
  clockIn: Date,
  clockOut: Date | null,
): SessionChange {
  return {
    id: session.id,
    before: { clockIn: session.clockIn, clockOut: session.clockOut },
    after: { clockIn, clockOut },
  };
}
