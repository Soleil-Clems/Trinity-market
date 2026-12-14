import { dateLocale, heureLocale } from './temps';

const FENETRE = 10000;
const heure = (instant) => (instant ? heureLocale(instant) : null);
const meme = (a, b) =>
  a == null || b == null ? a == null && b == null : new Date(a).getTime() === new Date(b).getTime();

function changementsDe(log) {
  const avant = log.before || null;
  const apres = log.after || {};
  if (!avant) {
    return [
      {
        label: 'Pointage ajouté',
        ajout: true,
        avant: null,
        apres: `${heure(apres.clockIn)} - ${apres.clockOut ? heure(apres.clockOut) : 'en cours'}`,
      },
    ];
  }
  const out = [];
  if (!meme(avant.clockIn, apres.clockIn))
    out.push({ label: 'Entrée', avant: heure(avant.clockIn), apres: heure(apres.clockIn) });
  if (!meme(avant.clockOut, apres.clockOut)) {
    out.push({
      label: avant.endReason === 'BREAK' ? 'Début de pause' : 'Sortie',
      avant: heure(avant.clockOut),
      apres: heure(apres.clockOut),
    });
  }
  return out;
}

export function grouperJournal(logs) {
  const groupes = [];
  [...logs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .forEach((log) => {
      const instant = (log.after || log.before)?.clockIn || log.createdAt;
      const date = dateLocale(instant);
      const groupe = groupes.find(
        (g) =>
          g.userId === log.userId &&
          g.date === date &&
          g.actorId === log.actorId &&
          g.motif === log.reason &&
          Math.abs(new Date(g.le) - new Date(log.createdAt)) < FENETRE,
      );
      const changements = changementsDe(log);
      if (groupe) groupe.changements.push(...changements);
      else {
        groupes.push({
          id: log.id,
          userId: log.userId,
          date,
          actorId: log.actorId,
          auteur: log.actorName || 'Time Manager',
          motif: log.reason || '',
          le: log.createdAt,
          changements,
        });
      }
    });
  return groupes;
}
