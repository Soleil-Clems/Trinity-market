import { addDays, iso, lundi, toMin } from '@/features/clock/temps';

export const COMPTES = {
  employe: 'AT-0211',
  manager: 'AT-0204',
  admin: 'AT-0001',
};

const sansAccent = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function personne(id, firstName, lastName, role, startTime, endTime, breakMinutes, remoteDays, extra = {}) {
  return {
    id,
    employeeNumber: id,
    firstName,
    lastName,
    email: `${sansAccent(firstName)}.${sansAccent(lastName[0])}@trinitymarket.fr`,
    phone: `+33 6 ${id.slice(-2)} 41 ${id.slice(-4, -2)} 18`,
    role,
    contractMinutesPerWeek: 2100,
    timezone: 'Europe/Paris',
    workPattern: { startTime, endTime, breakMinutes, remoteDays },
    createdAt: '2026-01-05T08:00:00.000Z',
    ...extra,
  };
}

export function utilisateursInitiaux() {
  return [
    personne('AT-0001', 'Alexandre', 'Garnier', 'ADMIN', '09:00', '17:00', 60, ['FRI']),
    personne('AT-0105', 'Marc', 'Dubois', 'ADMIN', '09:00', '17:00', 60, ['WED']),
    personne('AT-0204', 'Sophie', 'Lambert', 'MANAGER', '08:00', '16:00', 60, ['MON']),
    personne('AT-0211', 'Camille', 'Martin', 'EMPLOYEE', '08:00', '16:00', 60, ['MON', 'TUE', 'THU']),
    personne('AT-0218', 'Inès', 'Haddad', 'EMPLOYEE', '13:00', '21:00', 60, ['MON', 'WED', 'FRI']),
    personne('AT-0225', 'Hugo', 'Lefèvre', 'EMPLOYEE', '13:00', '21:00', 60, ['TUE', 'THU', 'FRI'], { retards: 0.3 }),
    personne('AT-0301', 'Yanis', 'Morel', 'MANAGER', '06:00', '13:20', 20, []),
    personne('AT-0312', 'Karim', 'Benali', 'EMPLOYEE', '06:00', '13:20', 20, []),
    personne('AT-0318', 'Nadia', 'Rousseau', 'EMPLOYEE', '06:00', '13:20', 20, []),
    personne('AT-0402', 'Léa', 'Nguyen', 'EMPLOYEE', '10:00', '18:00', 60, ['MON', 'THU']),
    personne('AT-0409', 'Julien', 'Petit', 'MANAGER', '09:30', '17:30', 60, ['TUE']),
    personne('AT-0503', 'Claire', 'Fontaine', 'EMPLOYEE', '09:00', '17:00', 60, ['WED']),
  ];
}

export function equipesInitiales() {
  return [
    {
      id: 'sc-a',
      name: 'Service client A',
      description: 'Service client',
      managerId: 'AT-0204',
      trackPunctuality: true,
      memberIds: ['AT-0204', 'AT-0211', 'AT-0218', 'AT-0225'],
    },
    {
      id: 'ops-matin',
      name: 'Entrepôt, poste du matin',
      description: 'Opérations',
      managerId: 'AT-0301',
      trackPunctuality: true,
      memberIds: ['AT-0301', 'AT-0312', 'AT-0318'],
    },
    {
      id: 'it-plateforme',
      name: 'Plateforme e-commerce',
      description: 'IT',
      managerId: 'AT-0409',
      trackPunctuality: true,
      memberIds: ['AT-0402', 'AT-0409'],
    },
    {
      id: 'rh-paie',
      name: 'RH et paie',
      description: 'RH',
      managerId: 'AT-0105',
      trackPunctuality: false,
      memberIds: ['AT-0001', 'AT-0105'],
    },
    {
      id: 'finance',
      name: 'Contrôle de gestion',
      description: 'Finance',
      managerId: 'AT-0105',
      trackPunctuality: false,
      memberIds: ['AT-0503'],
    },
  ];
}

export function absencesInitiales(now) {
  const lun = lundi(now);
  const d = (n) => iso(addDays(lun, n));
  return [
    { id: 'ab-1', userId: 'AT-0218', type: 'PAID_LEAVE', startDate: d(7), endDate: d(11) },
    { id: 'ab-2', userId: 'AT-0312', type: 'RTT', startDate: d(2), endDate: d(2) },
    { id: 'ab-3', userId: 'AT-0402', type: 'SICK_LEAVE', startDate: d(-3), endDate: d(-2) },
    { id: 'ab-4', userId: 'AT-0503', type: 'PAID_LEAVE', startDate: d(14), endDate: d(18) },
    { id: 'ab-5', userId: 'AT-0204', type: 'PAID_LEAVE', startDate: d(21), endDate: d(25) },
    { id: 'ab-6', userId: 'AT-0105', type: 'RTT', startDate: d(4), endDate: d(4) },
    { id: 'ab-7', userId: 'AT-0225', type: 'UNPAID', startDate: d(9), endDate: d(10) },
  ].map((a) => ({ ...a, createdById: 'AT-0105', createdAt: new Date(now).toISOString() }));
}

const msg = (id, jours, heure, sujet, sender, corps, system = false) => ({
  id,
  jours,
  heure,
  sujet,
  sender,
  corps,
  system,
});
const systeme = { id: null, name: 'Time Manager', label: 'Message automatique' };

export function messagesInitiaux(now) {
  const brut = {
    'AT-0001': [
      msg(
        'a1',
        0,
        '08:12',
        'Renforts Black Friday : 6 comptes à créer',
        { id: 'AT-0204', name: 'Sophie Lambert', label: 'Manager, Service client A' },
        [
          'Bonjour Alexandre,',
          'Les 6 renforts saisonniers arrivent le lundi 2 novembre. Pour qu’ils puissent pointer dès le premier jour, il faudrait que leurs comptes soient créés d’ici jeudi.',
          'Je t’envoie leurs noms et créneaux dans la journée. Ils seront tous sur le créneau 13h-21h.',
          'Merci,\nSophie',
        ],
      ),
      msg(
        'a2',
        0,
        '07:00',
        'Clôture de la paie vendredi à 18h00',
        systeme,
        [
          'La paie hebdomadaire sera clôturée vendredi à 18h00.',
          'Avant cette heure, pensez à traiter les demandes de correction en attente et les départs non pointés. Le bloc « Clôture de la paie » de la page Supervision liste ce qui reste à régler.',
        ],
        true,
      ),
      msg(
        'a3',
        1,
        '17:46',
        'Karim au-delà de 10 h lundi dernier',
        { id: 'AT-0301', name: 'Yanis Morel', label: 'Manager, Entrepôt' },
        [
          'Bonjour,',
          'Tu as dû voir l’alerte : Karim a fait plus de 10 h lundi dernier. C’était le pic de commandes après la promotion du week-end, deux préparateurs étaient absents.',
          'Je lui ai demandé de partir plus tôt le lendemain. Je reste vigilant sur le reste de la semaine.',
          'Yanis',
        ],
      ),
      msg(
        'a4',
        2,
        '11:20',
        'Contrôle de l’inspection du travail en novembre',
        { id: 'AT-0105', name: 'Marc Dubois', label: 'Responsable RH et paie' },
        [
          'Bonjour Alexandre,',
          'L’inspection du travail nous a annoncé une visite courant novembre. Elle demandera les relevés d’heures des 12 derniers mois et l’historique des corrections.',
          'Peux-tu vérifier que le journal des corrections est bien complet pour l’entrepôt ? C’est l’équipe la plus exposée aux dépassements.',
          'Bonne journée,\nMarc',
        ],
      ),
      msg(
        'a5',
        4,
        '16:05',
        'Astreinte du week-end',
        { id: 'AT-0409', name: 'Julien Petit', label: 'Manager, Plateforme e-commerce' },
        [
          'Salut,',
          'Léa sera d’astreinte samedi et dimanche pour la mise en production du nouveau tunnel de paiement. Elle pointera ses interventions si elle est appelée.',
          'Julien',
        ],
      ),
    ],
    'AT-0204': [
      msg(
        's1',
        0,
        '07:00',
        'Clôture de la paie vendredi à 18h00',
        systeme,
        [
          'La paie hebdomadaire sera clôturée vendredi à 18h00.',
          'Traitez les demandes de correction de votre équipe avant cette heure.',
        ],
        true,
      ),
      msg(
        's2',
        1,
        '15:10',
        'Renforts Black Friday',
        { id: 'AT-0001', name: 'Alexandre Garnier', label: 'Administrateur' },
        [
          'Bonjour Sophie,',
          'Envoie-moi la liste des 6 renforts dès que tu l’as, je crée les comptes dans la foulée.',
          'Alexandre',
        ],
      ),
    ],
    'AT-0211': [
      msg(
        'e1',
        0,
        '07:00',
        'Votre départ de vendredi n’a pas été pointé',
        systeme,
        [
          'Bonjour Camille,',
          'Votre départ de vendredi dernier n’a pas été enregistré. Il ne sera pas compté dans vos heures tant qu’il n’est pas corrigé.',
          'Envoyez une demande de correction depuis la page Pointer avant vendredi 18h00, date de clôture de la paie.',
        ],
        true,
      ),
      msg(
        'e2',
        1,
        '18:02',
        'Vos créneaux de novembre',
        { id: 'AT-0204', name: 'Sophie Lambert', label: 'Votre manager' },
        [
          'Bonjour Camille,',
          'Pour novembre, tu restes sur le créneau 8h-16h. Pendant la semaine du Black Friday, je te demanderai peut-être deux soirs en renfort, je te confirme d’ici la fin du mois.',
          'Tes jours de télétravail ne changent pas.',
          'Sophie',
        ],
      ),
      msg(
        'e3',
        3,
        '10:15',
        'Récapitulatif de vos heures supplémentaires',
        { id: 'AT-0105', name: 'Marc Dubois', label: 'Ressources humaines' },
        [
          'Bonjour,',
          'Vos heures supplémentaires de septembre ont été intégrées à la paie du mois. Le détail semaine par semaine est consultable dans Mes heures.',
          'Pour toute question, répondez à ce message.',
          'Marc Dubois, service RH',
        ],
      ),
      msg(
        'e4',
        6,
        '09:30',
        'Formation au nouvel outil de tickets jeudi',
        { id: 'AT-0204', name: 'Sophie Lambert', label: 'Votre manager' },
        [
          'Petit rappel : formation jeudi de 14h à 15h en salle 2, ou en visio pour ceux qui sont en télétravail.',
          'Sophie',
        ],
      ),
      msg(
        'e5',
        12,
        '08:00',
        'Bienvenue sur Time Manager',
        systeme,
        [
          'Bienvenue Camille.',
          'Pointez votre arrivée et votre départ en un geste depuis la page Pointer, sur ordinateur ou sur téléphone. Vos heures et votre écart au contrat se mettent à jour en direct.',
          'Une heure vous semble fausse ? Contestez-la depuis Mes heures : votre manager la corrige avec un motif, et tout reste tracé.',
        ],
        true,
      ),
    ],
  };

  const out = {};
  Object.entries(brut).forEach(([userId, liste]) => {
    out[userId] = liste.map((m) => {
      const [h, mi] = m.heure.split(':').map(Number);
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - m.jours, h, mi);
      return {
        id: m.id,
        subject: m.sujet,
        body: m.corps.join('\n\n'),
        sender: m.sender,
        system: m.system,
        read: false,
        archived: false,
        createdAt: date.toISOString(),
      };
    });
  });
  return out;
}

function aleatoire(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function joursOuvresPasses(now, n) {
  const out = [];
  let d = addDays(now, -1);
  while (out.length < n) {
    if ((d.getDay() + 6) % 7 < 5) out.push(iso(d));
    d = addDays(d, -1);
  }
  return out;
}

const minutesNow = (now) => now.getHours() * 60 + now.getMinutes();
const enConge = (absences, userId, date) =>
  absences.some((a) => a.userId === userId && a.startDate <= date && a.endDate >= date);

function journees(users, now, absences) {
  const today = iso(now);
  const debutPeriode = addDays(lundi(now), -21);
  const sansGeneration = Object.values(COMPTES);
  const jours = [];
  users.forEach((u) => {
    const debut = toMin(u.workPattern.startTime) ?? 540;
    const fin = toMin(u.workPattern.endTime) ?? 1020;
    const pause = u.workPattern.breakMinutes ?? 60;
    const r = aleatoire(u.id);
    for (let d = debutPeriode; iso(d) <= today; d = addDays(d, 1)) {
      const date = iso(d);
      const weekend = (d.getDay() + 6) % 7 > 4;
      const a0 = r();
      const a1 = r();
      const a2 = r();
      const a3 = r();
      if (
        weekend ||
        date < u.createdAt.slice(0, 10) ||
        (sansGeneration.includes(u.id) && date === today) ||
        enConge(absences, u.id, date)
      )
        continue;
      let arrivee = debut + Math.round(a0 * 9) - 6;
      if (a1 < (u.retards || 0.06)) arrivee = debut + 7 + Math.round(a2 * 16);
      const depart = arrivee + fin - debut + Math.round(a3 * 20) - 6;
      const jour = { userId: u.id, date, arrivee, depart, pause };
      if (date === today) {
        if (minutesNow(now) < arrivee) continue;
        if (minutesNow(now) < depart) jour.depart = null;
      }
      jours.push(jour);
    }
  });

  const [d1, d2, d3, d4, d5] = joursOuvresPasses(now, 5);
  const regler = (userId, date, valeurs) => {
    const j = jours.find((x) => x.userId === userId && x.date === date);
    if (j) Object.assign(j, valeurs);
  };
  regler('AT-0312', d5, { arrivee: toMin('05:58'), depart: toMin('16:50'), pause: 20 });
  regler('AT-0312', d4, { depart: toMin('15:40') });
  regler('AT-0312', d3, { depart: toMin('15:35') });
  regler('AT-0312', d2, { depart: toMin('15:20') });
  regler('AT-0225', d3, { arrivee: toMin('13:00'), depart: toMin('22:40'), pause: 60 });
  regler('AT-0225', d2, { arrivee: toMin('08:05'), depart: toMin('16:00'), pause: 60 });
  regler('AT-0318', d2, { arrivee: toMin('06:02'), depart: toMin('13:25'), pause: 0 });
  regler('AT-0211', d4, { depart: toMin('17:30') });
  regler('AT-0211', d2, { depart: toMin('17:35') });
  regler('AT-0211', d3, { arrivee: toMin('08:11') });
  regler('AT-0402', d1, { depart: null, ouverte: true });
  regler('AT-0001', d1, { depart: null, ouverte: true });
  regler('AT-0211', d1, { depart: null, ouverte: true });
  return jours;
}

const instant = (date, minutes) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, Math.floor(minutes / 60), minutes % 60).toISOString();
};

export function sessionsGenerees(users, now, absences) {
  const sessions = [];
  journees(users, now, absences).forEach((j) => {
    const id = (n) => `ws-${j.userId}-${j.date}-${n}`;
    const base = { userId: j.userId, source: 'WEB', corrected: false };
    if (j.depart == null && !j.ouverte) {
      sessions.push({ ...base, id: id(1), clockIn: instant(j.date, j.arrivee), clockOut: null, endReason: null });
      return;
    }
    const finJour = j.depart ?? j.arrivee + 480;
    if (!j.pause) {
      sessions.push({
        ...base,
        id: id(1),
        clockIn: instant(j.date, j.arrivee),
        clockOut: j.depart == null ? null : instant(j.date, j.depart),
        endReason: j.depart == null ? null : 'END_OF_DAY',
      });
      return;
    }
    const milieu = j.arrivee + Math.round((finJour - j.arrivee - j.pause) / 2);
    sessions.push({
      ...base,
      id: id(1),
      clockIn: instant(j.date, j.arrivee),
      clockOut: instant(j.date, milieu),
      endReason: 'BREAK',
    });
    sessions.push({
      ...base,
      id: id(2),
      clockIn: instant(j.date, milieu + j.pause),
      clockOut: j.depart == null ? null : instant(j.date, j.depart),
      endReason: j.depart == null ? null : 'END_OF_DAY',
    });
  });
  return sessions;
}
