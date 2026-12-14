import { describe, expect, it } from 'vitest';
import { planCorrection } from './correction';
import { horodatage, sessionsVersJours } from './temps';

const at = (hhmm) => horodatage('2026-10-12', hhmm);
const session = (id, debut, fin, endReason = 'END_OF_DAY') => ({
  id,
  userId: 'u1',
  clockIn: at(debut),
  clockOut: fin ? at(fin) : null,
  endReason,
  source: 'WEB',
});

describe('planCorrection', () => {
  it('crée deux sessions autour de la pause quand rien n’a été pointé', () => {
    const ops = planCorrection({ date: '2026-10-12', sessions: [] }, { arrivee: '08:00', depart: '16:00', pause: 60 });
    expect(ops).toEqual([
      { type: 'create', corps: { clockIn: at('08:00'), clockOut: at('11:30') } },
      { type: 'create', corps: { clockIn: at('12:30'), clockOut: at('16:00') } },
    ]);
  });

  it('ne corrige que le départ oublié', () => {
    const rec = {
      date: '2026-10-12',
      sessions: [session('a', '08:00', '12:00', 'BREAK'), session('b', '13:00', null)],
    };
    const ops = planCorrection(rec, { arrivee: '08:00', depart: '17:00', pause: 60 });
    expect(ops).toEqual([{ type: 'patch', id: 'b', corps: { clockOut: at('17:00') } }]);
  });

  it('allonge la pause en décalant la reprise', () => {
    const rec = {
      date: '2026-10-12',
      sessions: [session('a', '08:00', '12:00', 'BREAK'), session('b', '13:00', '16:00')],
    };
    const ops = planCorrection(rec, { arrivee: '08:00', depart: '16:00', pause: 90 });
    expect(ops).toEqual([{ type: 'patch', id: 'b', corps: { clockIn: at('13:30') } }]);
  });

  it('ajoute une pause à une journée d’une seule session', () => {
    const rec = { date: '2026-10-12', sessions: [session('a', '08:00', '16:00')] };
    const ops = planCorrection(rec, { arrivee: '08:00', depart: '16:00', pause: 60 });
    expect(ops).toEqual([
      { type: 'patch', id: 'a', corps: { clockOut: at('11:30') } },
      { type: 'create', corps: { clockIn: at('12:30'), clockOut: at('16:00') } },
    ]);
  });

  it('n’envoie rien quand rien ne change', () => {
    const rec = {
      date: '2026-10-12',
      sessions: [session('a', '08:00', '12:00', 'BREAK'), session('b', '13:00', '16:00')],
    };
    expect(planCorrection(rec, { arrivee: '08:00', depart: '16:00', pause: 60 })).toEqual([]);
  });
});

describe('sessionsVersJours', () => {
  it('reconstitue la journée, la pause et l’état en pause', () => {
    const [jour] = sessionsVersJours([session('b', '13:00', null), session('a', '08:00', '12:00', 'BREAK')]);
    expect(jour).toMatchObject({
      userId: 'u1',
      date: '2026-10-12',
      arrivee: '08:00',
      depart: null,
      pause: 60,
      pauseDepuis: null,
    });
    const [enPause] = sessionsVersJours([session('a', '08:00', '12:00', 'BREAK')]);
    expect(enPause).toMatchObject({ depart: null, pauseDepuis: '12:00' });
  });
});
