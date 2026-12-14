import { planApproval } from './correction-plan.js';

const at = (time: string) => new Date(`2026-12-11T${time}:00.000Z`);
const span = { clockIn: at('08:00'), clockOut: at('17:00') };

describe('planApproval', () => {
  it('creates a session when the day has none', () => {
    expect(planApproval([], span)).toEqual({ kind: 'create', span });
  });

  it('closes a forgotten open session', () => {
    const open = { id: 'a', clockIn: at('08:10'), clockOut: null };

    expect(planApproval([open], span)).toEqual({
      kind: 'update',
      changes: [
        {
          id: 'a',
          before: { clockIn: at('08:10'), clockOut: null },
          after: { clockIn: at('08:00'), clockOut: at('17:00') },
        },
      ],
    });
  });

  it('moves the first arrival and the last departure and keeps the break', () => {
    const morning = { id: 'a', clockIn: at('08:30'), clockOut: at('12:00') };
    const afternoon = { id: 'b', clockIn: at('13:00'), clockOut: at('16:00') };

    expect(planApproval([morning, afternoon], span)).toEqual({
      kind: 'update',
      changes: [
        {
          id: 'a',
          before: { clockIn: at('08:30'), clockOut: at('12:00') },
          after: { clockIn: at('08:00'), clockOut: at('12:00') },
        },
        {
          id: 'b',
          before: { clockIn: at('13:00'), clockOut: at('16:00') },
          after: { clockIn: at('13:00'), clockOut: at('17:00') },
        },
      ],
    });
  });

  it('closes the open afternoon session of a day with a break', () => {
    const morning = { id: 'a', clockIn: at('08:00'), clockOut: at('12:00') };
    const afternoon = { id: 'b', clockIn: at('13:00'), clockOut: null };

    const plan = planApproval([morning, afternoon], span);

    expect(plan.kind === 'update' && plan.changes[1].after).toEqual({
      clockIn: at('13:00'),
      clockOut: at('17:00'),
    });
  });

  it('rejects an arrival after the first departure', () => {
    const morning = { id: 'a', clockIn: at('08:00'), clockOut: at('12:00') };
    const afternoon = { id: 'b', clockIn: at('13:00'), clockOut: at('16:00') };

    expect(() =>
      planApproval([morning, afternoon], { ...span, clockIn: at('12:30') }),
    ).toThrow(RangeError);
  });

  it('rejects a departure before the last arrival', () => {
    const morning = { id: 'a', clockIn: at('08:00'), clockOut: at('12:00') };
    const afternoon = { id: 'b', clockIn: at('13:00'), clockOut: at('16:00') };

    expect(() =>
      planApproval([morning, afternoon], { ...span, clockOut: at('12:30') }),
    ).toThrow(RangeError);
  });

  it('rejects a departure before the arrival', () => {
    expect(() =>
      planApproval([], { clockIn: at('17:00'), clockOut: at('08:00') }),
    ).toThrow(RangeError);
  });
});
