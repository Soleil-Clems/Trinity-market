import { HttpResponse, delay, http } from 'msw';
import { addDays, dateLocale, fromIso, iso, sessionsVersJours, travaille } from '@/features/clock/temps';
import { planCorrection } from '@/features/clock/correction';
import { db, modifierSession, nouvelId, sauver, toutesLesSessions } from './db';

const PREFIXE = new URL(process.env.NEXT_PUBLIC_API_URL || '/api', 'http://localhost').pathname.replace(/\/$/, '');
const route = (chemin) => `*${PREFIXE}${chemin}`;
const DUREE_JETON = 15 * 60;
const JOURS_API = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const erreur = (statusCode, message, extra = {}, headers = {}) =>
  HttpResponse.json({ statusCode, message, ...extra }, { status: statusCode, headers });
const invalide = (champs) =>
  erreur(422, 'Données invalides', { errors: champs.map(([field, message]) => ({ field, message })) });
const vide = (status = 204) => new HttpResponse(null, { status });
const nomComplet = (u) => `${u.firstName} ${u.lastName}`;
const parId = (id) => db().users.find((u) => u.id === id && !u.deletedAt);

async function corps(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

function equipesDe(userId) {
  return db().teams.filter((t) => t.memberIds.includes(userId));
}

function versApi(u) {
  const reste = { ...u };
  delete reste.retards;
  delete reste.deletedAt;
  return { ...reste, teams: equipesDe(u.id).map((t) => ({ id: t.id, name: t.name })) };
}

function session(u) {
  return {
    accessToken: `mock.${u.id}.${Date.now() + DUREE_JETON * 1000}`,
    tokenType: 'Bearer',
    expiresIn: DUREE_JETON,
    user: { id: u.id, firstName: u.firstName, lastName: u.lastName, email: u.email, role: u.role },
  };
}

function depuisJwt(jeton) {
  try {
    const charge = JSON.parse(atob(jeton.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!charge.sub || charge.exp * 1000 < Date.now()) return null;
    return parId(charge.sub) || { id: charge.sub, role: charge.role, firstName: '', lastName: '', email: '' };
  } catch {
    return null;
  }
}

function acteur(request) {
  const entete = request.headers.get('Authorization') || '';
  const m = /^Bearer mock\.(.+)\.(\d+)$/.exec(entete);
  if (m) return Number(m[2]) < Date.now() ? null : parId(m[1]) || null;
  return entete.startsWith('Bearer ') ? depuisJwt(entete.slice(7)) : null;
}

function idsVisibles(moi) {
  const d = db();
  if (moi.role === 'ADMIN') return new Set(d.users.map((u) => u.id));
  if (moi.role === 'MANAGER') {
    const ids = new Set([moi.id]);
    d.teams.filter((t) => t.managerId === moi.id).forEach((t) => t.memberIds.forEach((id) => ids.add(id)));
    return ids;
  }
  return new Set([moi.id]);
}

const equipesGerees = (moi) => db().teams.filter((t) => moi.role === 'ADMIN' || t.managerId === moi.id);

function proteger(roles, traiter) {
  return async (info) => {
    await delay();
    const moi = acteur(info.request);
    if (!moi) return erreur(401, 'Session expirée, reconnectez-vous.');
    if (roles && !roles.includes(moi.role)) return erreur(403, 'Votre rôle ne permet pas cette action.');
    const reponse = await traiter({ ...info, moi, visibles: idsVisibles(moi) });
    sauver();
    return reponse;
  };
}

function journaliser(moi, action, entityType, entityId, userId, before, after, reason) {
  db().journal.unshift({
    id: nouvelId('log'),
    actorId: moi?.id ?? null,
    actorName: moi ? nomComplet(moi) : 'Time Manager',
    action,
    entityType,
    entityId,
    userId,
    before,
    after,
    reason,
    createdAt: new Date().toISOString(),
  });
}

function notifier(userId, subject, body) {
  const d = db();
  d.messages[userId] = [
    {
      id: nouvelId('msg'),
      subject,
      body,
      sender: { id: null, name: 'Time Manager', label: 'Message automatique' },
      system: true,
      read: false,
      archived: false,
      createdAt: new Date().toISOString(),
    },
    ...(d.messages[userId] || []),
  ];
}

function sessionsVisibles(visibles) {
  return toutesLesSessions().filter((s) => visibles.has(s.userId));
}

function corrigerSession(moi, s, champs, reason) {
  const avant = { clockIn: s.clockIn, clockOut: s.clockOut, endReason: s.endReason ?? null };
  const apres = { ...avant, ...champs };
  if (apres.clockOut && apres.endReason == null) apres.endReason = 'END_OF_DAY';
  if (!apres.clockOut) apres.endReason = null;
  modifierSession(s.id, { ...apres, corrected: true });
  journaliser(moi, 'WORK_SESSION_CORRECTED', 'WorkSession', s.id, s.userId, avant, apres, reason);
  return { ...s, ...apres, corrected: true };
}

function creerSession(moi, userId, clockIn, clockOut, reason) {
  const s = {
    id: nouvelId('ws'),
    userId,
    clockIn,
    clockOut,
    source: 'MANUAL',
    endReason: clockOut ? 'END_OF_DAY' : null,
    corrected: true,
  };
  db().ajouts.push(s);
  journaliser(
    moi,
    'WORK_SESSION_CREATED',
    'WorkSession',
    s.id,
    userId,
    null,
    { clockIn, clockOut, endReason: s.endReason },
    reason,
  );
  return s;
}

function appliquer(moi, userId, date, valeurs, reason) {
  const jour = sessionsVersJours(
    toutesLesSessions().filter((s) => s.userId === userId && dateLocale(s.clockIn) === date),
  )[0];
  const rec = jour || { userId, date, sessions: [] };
  planCorrection(rec, valeurs).forEach((op) => {
    if (op.type === 'create') creerSession(moi, userId, op.corps.clockIn, op.corps.clockOut, reason);
    else
      corrigerSession(
        moi,
        rec.sessions.find((s) => s.id === op.id),
        op.corps,
        reason,
      );
  });
}

function ouverteAujourdhui(userId) {
  const aujourdhui = iso(new Date());
  return (
    toutesLesSessions().find((s) => s.userId === userId && !s.clockOut && dateLocale(s.clockIn) === aujourdhui) || null
  );
}

const heure = (instant) => new Date(instant).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const jour = (date) => fromIso(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function dansPeriode(url) {
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  return { from, to, manque: !from || !to };
}

const auth = [
  http.post(route('/auth/login'), async ({ request }) => {
    await delay();
    const d = db();
    const { email = '', password = '' } = await corps(request);
    const champs = [];
    if (!email.trim()) champs.push(['email', 'Saisissez votre email professionnel.']);
    if (!password) champs.push(['password', 'Saisissez votre mot de passe.']);
    if (champs.length) return invalide(champs);

    const cle = email.trim().toLowerCase();
    const echec = d.echecs[cle] || { n: 0, jusqua: 0 };
    if (echec.jusqua > Date.now()) {
      const attente = Math.ceil((echec.jusqua - Date.now()) / 1000);
      return erreur(429, 'Trop de tentatives.', {}, { 'Retry-After': String(attente) });
    }
    const u = d.users.find((x) => x.email.toLowerCase() === cle && !x.deletedAt);
    if (!u || password === 'incorrect') {
      echec.n += 1;
      if (echec.n >= 5) {
        echec.n = 0;
        echec.jusqua = Date.now() + 60000;
      }
      d.echecs[cle] = echec;
      sauver();
      if (echec.jusqua > Date.now()) return erreur(429, 'Trop de tentatives.', {}, { 'Retry-After': '60' });
      return erreur(401, 'Email ou mot de passe incorrect.');
    }
    delete d.echecs[cle];
    d.refresh = u.id;
    sauver();
    return HttpResponse.json(session(u));
  }),

  http.get(
    route('/auth/microsoft'),
    () => new HttpResponse(null, { status: 302, headers: { Location: '/connexion-microsoft/' } }),
  ),

  http.get(route('/auth/microsoft/callback'), async ({ request }) => {
    await delay();
    const d = db();
    const code = new URL(request.url).searchParams.get('code') || '';
    const email = code.startsWith('demo:') ? code.slice(5).toLowerCase() : '';
    const u = d.users.find((x) => x.email.toLowerCase() === email && !x.deletedAt);
    if (!u) return erreur(403, 'Ce compte Microsoft n’est rattaché à aucun collaborateur de Trinity Market.');
    d.refresh = u.id;
    sauver();
    return HttpResponse.json(session(u));
  }),

  http.post(route('/auth/refresh'), async () => {
    await delay();
    const u = db().refresh ? parId(db().refresh) : null;
    if (!u) return erreur(401, 'Aucune session à renouveler.');
    return HttpResponse.json(session(u));
  }),

  http.post(route('/auth/logout'), async () => {
    await delay();
    db().refresh = null;
    sauver();
    return vide();
  }),

  http.post(route('/auth/forgot-password'), async ({ request }) => {
    await delay();
    const d = db();
    const { email = '' } = await corps(request);
    if (!email.trim()) return invalide([['email', 'Saisissez votre email professionnel.']]);
    const recentes = d.oublis.filter((t) => t > Date.now() - 60000);
    if (recentes.length >= 3) {
      const attente = Math.ceil((recentes[0] + 60000 - Date.now()) / 1000);
      return erreur(429, 'Trop de demandes.', {}, { 'Retry-After': String(attente) });
    }
    d.oublis = [...recentes, Date.now()];
    sauver();
    return vide(202);
  }),

  http.post(route('/auth/reset-password'), async ({ request }) => {
    await delay();
    const { token = '', password = '' } = await corps(request);
    if (!token || token === 'expire') return erreur(400, 'Ce lien est expiré ou a déjà servi.');
    if (password.length < 12) return invalide([['password', '12 caractères minimum.']]);
    return vide();
  }),
];

const utilisateurs = [
  http.get(
    route('/me'),
    proteger(null, ({ moi }) =>
      HttpResponse.json({
        ...versApi(moi),
        teams: equipesDe(moi.id).map((t) => ({
          id: t.id,
          name: t.name,
          department: t.description,
          managerName: parId(t.managerId) ? nomComplet(parId(t.managerId)) : '',
          trackPunctuality: t.trackPunctuality,
        })),
      }),
    ),
  ),

  http.patch(
    route('/me'),
    proteger(null, async ({ request, moi }) => {
      const { phone } = await corps(request);
      if (phone != null && String(phone).length > 30) return invalide([['phone', '30 caractères maximum.']]);
      moi.phone = phone ? String(phone).trim() : null;
      return HttpResponse.json(versApi(moi));
    }),
  ),

  http.delete(
    route('/me'),
    proteger(null, ({ moi }) => {
      Object.assign(moi, {
        firstName: 'Compte',
        lastName: 'supprimé',
        email: `supprime-${moi.id}@anonyme.invalid`,
        phone: null,
        deletedAt: new Date().toISOString(),
      });
      db().refresh = null;
      return vide();
    }),
  ),

  http.get(
    route('/me/export'),
    proteger(null, ({ moi }) => {
      const d = db();
      return HttpResponse.json({
        exportedAt: new Date().toISOString(),
        profile: versApi(moi),
        workSessions: toutesLesSessions().filter((s) => s.userId === moi.id),
        absences: d.absences.filter((a) => a.userId === moi.id),
        correctionRequests: d.demandes.filter((r) => r.userId === moi.id),
        auditLogs: d.journal.filter((l) => l.userId === moi.id),
      });
    }),
  ),

  http.get(
    route('/users'),
    proteger(['MANAGER', 'ADMIN'], ({ request, visibles }) => {
      const url = new URL(request.url);
      const teamId = url.searchParams.get('teamId');
      const role = url.searchParams.get('role');
      const q = (url.searchParams.get('search') || '').toLowerCase();
      const page = Number(url.searchParams.get('page')) || 1;
      const pageSize = Number(url.searchParams.get('pageSize')) || 20;
      const liste = db().users.filter(
        (u) =>
          !u.deletedAt &&
          visibles.has(u.id) &&
          (!teamId || equipesDe(u.id).some((t) => t.id === teamId)) &&
          (!role || u.role === role) &&
          (!q || `${nomComplet(u)} ${u.email}`.toLowerCase().includes(q)),
      );
      return HttpResponse.json({
        items: liste.slice((page - 1) * pageSize, page * pageSize).map(versApi),
        page,
        pageSize,
        total: liste.length,
      });
    }),
  ),

  http.post(
    route('/users'),
    proteger(['MANAGER', 'ADMIN'], async ({ request, moi }) => {
      const d = db();
      const b = await corps(request);
      const champs = [];
      if (!b.firstName?.trim()) champs.push(['firstName', 'Prénom obligatoire.']);
      if (!b.lastName?.trim()) champs.push(['lastName', 'Nom obligatoire.']);
      if (!/^\S+@\S+\.\S+$/.test(b.email || '')) champs.push(['email', 'Email invalide.']);
      if (!['EMPLOYEE', 'MANAGER', 'ADMIN'].includes(b.role)) champs.push(['role', 'Rôle inconnu.']);
      if (!(b.contractMinutesPerWeek >= 60 && b.contractMinutesPerWeek <= 2880))
        champs.push(['contractMinutesPerWeek', 'Durée hebdomadaire invalide.']);
      if (champs.length) return invalide(champs);
      if (d.users.some((u) => u.email.toLowerCase() === b.email.toLowerCase()))
        return erreur(409, 'Cet email est déjà utilisé.');
      const teamIds = b.teamIds || [];
      const gerees = new Set(equipesGerees(moi).map((t) => t.id));
      if (moi.role === 'MANAGER' && (b.role !== 'EMPLOYEE' || teamIds.some((id) => !gerees.has(id)))) {
        return erreur(403, 'Un manager ne peut créer que des employés de ses équipes.');
      }
      const numero = Math.max(0, ...d.users.map((u) => parseInt(u.id.replace(/\D/g, ''), 10) || 0)) + 1;
      const id = `AT-${String(numero).padStart(4, '0')}`;
      const u = {
        id,
        employeeNumber: id,
        firstName: b.firstName.trim(),
        lastName: b.lastName.trim(),
        email: b.email.trim(),
        phone: b.phone || null,
        role: b.role,
        contractMinutesPerWeek: b.contractMinutesPerWeek,
        timezone: 'Europe/Paris',
        workPattern: b.workPattern || { startTime: '09:00', endTime: '17:00', breakMinutes: 60, remoteDays: [] },
        createdAt: new Date().toISOString(),
      };
      d.users.push(u);
      d.teams.forEach((t) => {
        if (teamIds.includes(t.id)) t.memberIds.push(id);
      });
      journaliser(moi, 'USER_CREATED', 'User', id, id, null, versApi(u), null);
      return HttpResponse.json(versApi(u), { status: 201 });
    }),
  ),

  http.get(
    route('/users/:userId'),
    proteger(null, ({ params, visibles }) => {
      const u = parId(params.userId);
      if (!u) return erreur(404, 'Collaborateur introuvable.');
      if (!visibles.has(u.id)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      return HttpResponse.json(versApi(u));
    }),
  ),

  http.patch(
    route('/users/:userId'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi, visibles }) => {
      const u = parId(params.userId);
      if (!u) return erreur(404, 'Collaborateur introuvable.');
      if (!visibles.has(u.id)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      const b = await corps(request);
      if (moi.role === 'MANAGER' && b.role && b.role !== u.role)
        return erreur(403, 'Seul un administrateur peut changer un rôle.');
      if (b.email && !/^\S+@\S+\.\S+$/.test(b.email)) return invalide([['email', 'Email invalide.']]);
      const avant = versApi(u);
      ['firstName', 'lastName', 'email', 'phone', 'role', 'contractMinutesPerWeek'].forEach((k) => {
        if (b[k] !== undefined) u[k] = b[k];
      });
      if (Array.isArray(b.teamIds)) {
        const gerees = new Set(equipesGerees(moi).map((t) => t.id));
        db().teams.forEach((t) => {
          if (!gerees.has(t.id)) return;
          const membre = t.memberIds.includes(u.id);
          if (b.teamIds.includes(t.id) && !membre) t.memberIds.push(u.id);
          if (!b.teamIds.includes(t.id) && membre) t.memberIds = t.memberIds.filter((x) => x !== u.id);
        });
      }
      journaliser(moi, 'USER_UPDATED', 'User', u.id, u.id, avant, versApi(u), null);
      return HttpResponse.json(versApi(u));
    }),
  ),

  http.get(
    route('/users/:userId/shifts'),
    proteger(null, ({ params, request, visibles }) => {
      const u = parId(params.userId);
      if (!u) return erreur(404, 'Collaborateur introuvable.');
      if (!visibles.has(u.id)) return erreur(403, 'Accès refusé.');
      const { from, to, manque } = dansPeriode(new URL(request.url));
      if (manque) return invalide([['from', 'Période obligatoire.']]);
      const shifts = [];
      for (let d = fromIso(from); iso(d) <= to; d = addDays(d, 1)) {
        const date = iso(d);
        const absent = db().absences.some((a) => a.userId === u.id && a.startDate <= date && a.endDate >= date);
        if ((d.getDay() + 6) % 7 < 5 && !absent) {
          shifts.push({
            id: `sh-${u.id}-${date}`,
            userId: u.id,
            date,
            startTime: u.workPattern.startTime,
            endTime: u.workPattern.endTime,
          });
        }
      }
      return HttpResponse.json(shifts);
    }),
  ),

  http.put(
    route('/users/:userId/shifts'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi, visibles }) => {
      const u = parId(params.userId);
      if (!u) return erreur(404, 'Collaborateur introuvable.');
      if (!visibles.has(u.id)) return erreur(403, 'Accès refusé.');
      const b = await corps(request);
      const hhmm = /^\d{2}:\d{2}$/;
      const champs = [];
      if (!hhmm.test(b.startTime || '')) champs.push(['startTime', 'Heure de début invalide.']);
      if (!hhmm.test(b.endTime || '')) champs.push(['endTime', 'Heure de fin invalide.']);
      if ((b.remoteDays || []).some((j) => !JOURS_API.includes(j))) champs.push(['remoteDays', 'Jour inconnu.']);
      if (champs.length) return invalide(champs);
      const avant = u.workPattern;
      u.workPattern = {
        startTime: b.startTime,
        endTime: b.endTime,
        breakMinutes: b.breakMinutes ?? 60,
        remoteDays: b.remoteDays || [],
      };
      journaliser(moi, 'WORK_PATTERN_UPDATED', 'User', u.id, u.id, avant, u.workPattern, null);
      return vide();
    }),
  ),
];

const equipes = [
  http.get(
    route('/teams'),
    proteger(['MANAGER', 'ADMIN'], ({ moi }) => HttpResponse.json(equipesGerees(moi))),
  ),

  http.post(
    route('/teams'),
    proteger(['ADMIN'], async ({ request, moi }) => {
      const b = await corps(request);
      const champs = [];
      if (!b.name || b.name.trim().length < 2) champs.push(['name', '2 caractères minimum.']);
      if (!parId(b.managerId)) champs.push(['managerId', 'Manager inconnu.']);
      if (champs.length) return invalide(champs);
      const t = {
        id: nouvelId('team'),
        name: b.name.trim(),
        description: b.description ?? null,
        managerId: b.managerId,
        trackPunctuality: b.trackPunctuality ?? true,
        memberIds: [b.managerId],
      };
      db().teams.push(t);
      journaliser(moi, 'TEAM_CREATED', 'Team', t.id, b.managerId, null, t, null);
      return HttpResponse.json(t, { status: 201 });
    }),
  ),

  http.patch(
    route('/teams/:teamId'),
    proteger(['ADMIN'], async ({ params, request }) => {
      const t = db().teams.find((x) => x.id === params.teamId);
      if (!t) return erreur(404, 'Équipe introuvable.');
      const b = await corps(request);
      if (b.name !== undefined && b.name.trim().length < 2) return invalide([['name', '2 caractères minimum.']]);
      ['name', 'description', 'managerId', 'trackPunctuality'].forEach((k) => {
        if (b[k] !== undefined) t[k] = b[k];
      });
      if (!t.memberIds.includes(t.managerId)) t.memberIds.push(t.managerId);
      return HttpResponse.json(t);
    }),
  ),

  http.delete(
    route('/teams/:teamId'),
    proteger(['ADMIN'], ({ params }) => {
      const d = db();
      d.teams = d.teams.filter((t) => t.id !== params.teamId);
      return vide();
    }),
  ),

  http.post(
    route('/teams/:teamId/members'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi }) => {
      const t = equipesGerees(moi).find((x) => x.id === params.teamId);
      if (!t) return erreur(403, 'Vous ne gérez pas cette équipe.');
      const { userId } = await corps(request);
      if (!parId(userId)) return invalide([['userId', 'Collaborateur inconnu.']]);
      if (t.memberIds.includes(userId)) return erreur(409, 'Déjà membre de l’équipe.');
      t.memberIds.push(userId);
      return vide();
    }),
  ),

  http.delete(
    route('/teams/:teamId/members/:userId'),
    proteger(['MANAGER', 'ADMIN'], ({ params, moi }) => {
      const t = equipesGerees(moi).find((x) => x.id === params.teamId);
      if (!t) return erreur(403, 'Vous ne gérez pas cette équipe.');
      t.memberIds = t.memberIds.filter((x) => x !== params.userId);
      return vide();
    }),
  ),
];

const pointages = [
  http.get(
    route('/me/clock'),
    proteger(null, ({ moi }) => HttpResponse.json(etatPointage(ouverteAujourdhui(moi.id)))),
  ),

  http.post(
    route('/me/clock'),
    proteger(null, ({ moi }) => {
      const ouverte = ouverteAujourdhui(moi.id);
      if (ouverte) {
        modifierSession(ouverte.id, { clockOut: new Date().toISOString() });
        return HttpResponse.json(etatPointage(null));
      }
      const s = {
        id: nouvelId('ws'),
        userId: moi.id,
        clockIn: new Date().toISOString(),
        clockOut: null,
        source: 'WEB',
      };
      db().ajouts.push(s);
      return HttpResponse.json(etatPointage(s));
    }),
  ),

  http.get(
    route('/users/:userId/sessions'),
    proteger(null, ({ params, request, visibles }) => {
      if (!visibles.has(params.userId)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      const url = new URL(request.url);
      const to = url.searchParams.get('to') || new Date().toISOString();
      const from = url.searchParams.get('from') || new Date(new Date(to).getTime() - 31 * 86400000).toISOString();
      const sessions = toutesLesSessions().filter(
        (s) =>
          s.userId === params.userId &&
          new Date(s.clockIn) < new Date(to) &&
          (!s.clockOut || new Date(s.clockOut) > new Date(from)),
      );
      return HttpResponse.json({ from, to, sessions });
    }),
  ),

  http.post(
    route('/work-sessions'),
    proteger(['MANAGER', 'ADMIN'], async ({ request, moi, visibles }) => {
      const b = await corps(request);
      if (!visibles.has(b.userId)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      const champs = [];
      if (!b.clockIn) champs.push(['clockIn', 'Heure d’arrivée obligatoire.']);
      if (b.clockOut && new Date(b.clockOut) <= new Date(b.clockIn))
        champs.push(['clockOut', 'Le départ doit suivre l’arrivée.']);
      if (!b.reason || b.reason.trim().length < 5) champs.push(['reason', 'Motif de 5 caractères minimum.']);
      if (champs.length) return invalide(champs);
      return HttpResponse.json(creerSession(moi, b.userId, b.clockIn, b.clockOut ?? null, b.reason.trim()), {
        status: 201,
      });
    }),
  ),

  http.patch(
    route('/sessions/:sessionId'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi, visibles }) => {
      const s = toutesLesSessions().find((x) => x.id === params.sessionId);
      if (!s) return erreur(404, 'Pointage introuvable.');
      if (!visibles.has(s.userId)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      const b = await corps(request);
      if (!b.reason || b.reason.trim().length < 5) return invalide([['reason', 'Motif de 5 caractères minimum.']]);
      const champs = {};
      if (b.clockIn !== undefined) champs.clockIn = b.clockIn;
      if (b.clockOut !== undefined) champs.clockOut = b.clockOut;
      const entree = champs.clockIn ?? s.clockIn;
      const sortie = champs.clockOut !== undefined ? champs.clockOut : s.clockOut;
      if (sortie && new Date(sortie) <= new Date(entree))
        return invalide([['clockOut', 'Le départ doit suivre l’arrivée.']]);
      return HttpResponse.json(corrigerSession(moi, s, champs, b.reason.trim()));
    }),
  ),

  http.get(
    route('/audit-logs'),
    proteger(['MANAGER', 'ADMIN'], ({ request, visibles }) => {
      const url = new URL(request.url);
      const { from, to } = dansPeriode(url);
      const entityType = url.searchParams.get('entityType');
      const userId = url.searchParams.get('userId');
      const liste = db().journal.filter((l) => {
        const date = dateLocale(l.createdAt);
        return (
          visibles.has(l.userId) &&
          (!entityType || l.entityType === entityType) &&
          (!userId || l.userId === userId) &&
          (!from || date >= from) &&
          (!to || date <= to)
        );
      });
      return HttpResponse.json(liste);
    }),
  ),
];

const demandes = [
  http.get(
    route('/correction-requests'),
    proteger(null, ({ request, visibles }) => {
      const url = new URL(request.url);
      const status = url.searchParams.get('status');
      const teamId = url.searchParams.get('teamId');
      const membres = teamId ? new Set(db().teams.find((t) => t.id === teamId)?.memberIds || []) : null;
      return HttpResponse.json(
        db().demandes.filter(
          (r) => visibles.has(r.userId) && (!status || r.status === status) && (!membres || membres.has(r.userId)),
        ),
      );
    }),
  ),

  http.post(
    route('/correction-requests'),
    proteger(null, async ({ request, moi }) => {
      const b = await corps(request);
      const champs = [];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) champs.push(['date', 'Date invalide.']);
      if (!b.clockIn || !b.clockOut || new Date(b.clockOut) <= new Date(b.clockIn))
        champs.push(['clockOut', 'Le départ doit suivre l’arrivée.']);
      if (!b.reason || b.reason.trim().length < 5) champs.push(['reason', 'Motif de 5 caractères minimum.']);
      if (champs.length) return invalide(champs);
      const r = {
        id: nouvelId('cr'),
        userId: moi.id,
        date: b.date,
        clockIn: b.clockIn,
        clockOut: b.clockOut,
        reason: b.reason.trim(),
        status: 'PENDING',
        decisionComment: null,
        decidedById: null,
        decidedAt: null,
        createdAt: new Date().toISOString(),
      };
      db().demandes.unshift(r);
      return HttpResponse.json(r, { status: 201 });
    }),
  ),

  http.post(
    route('/correction-requests/:requestId/approve'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi, visibles }) => {
      const r = db().demandes.find((x) => x.id === params.requestId);
      if (!r || !visibles.has(r.userId)) return erreur(404, 'Demande introuvable.');
      if (r.status !== 'PENDING') return erreur(409, 'Demande déjà traitée.');
      const { comment = null } = await corps(request);
      const enCours = sessionsVersJours(
        toutesLesSessions().filter((s) => s.userId === r.userId && dateLocale(s.clockIn) === r.date),
      )[0];
      appliquer(
        moi,
        r.userId,
        r.date,
        { arrivee: heure(r.clockIn), depart: heure(r.clockOut), pause: enCours?.pause ?? 0 },
        `Demande de l’employé : ${r.reason}`,
      );
      Object.assign(r, {
        status: 'APPROVED',
        decisionComment: comment,
        decidedById: moi.id,
        decidedAt: new Date().toISOString(),
      });
      notifier(
        r.userId,
        'Votre demande de correction a été appliquée',
        `${nomComplet(moi)} a appliqué votre correction du ${jour(r.date)} : ${heure(r.clockIn)} - ${heure(r.clockOut)}.${comment ? `\n\n« ${comment} »` : ''}`,
      );
      return HttpResponse.json(r);
    }),
  ),

  http.post(
    route('/correction-requests/:requestId/reject'),
    proteger(['MANAGER', 'ADMIN'], async ({ params, request, moi, visibles }) => {
      const r = db().demandes.find((x) => x.id === params.requestId);
      if (!r || !visibles.has(r.userId)) return erreur(404, 'Demande introuvable.');
      if (r.status !== 'PENDING') return erreur(409, 'Demande déjà traitée.');
      const { comment = '' } = await corps(request);
      if (comment.trim().length < 5) return invalide([['comment', 'Motif du refus de 5 caractères minimum.']]);
      Object.assign(r, {
        status: 'REJECTED',
        decisionComment: comment.trim(),
        decidedById: moi.id,
        decidedAt: new Date().toISOString(),
      });
      notifier(
        r.userId,
        'Votre demande de correction a été refusée',
        `${nomComplet(moi)} a refusé votre correction du ${jour(r.date)}.\n\n« ${comment.trim()} »`,
      );
      return HttpResponse.json(r);
    }),
  ),
];

const absences = [
  http.get(
    route('/absences'),
    proteger(null, ({ request, visibles }) => {
      const url = new URL(request.url);
      const { from, to, manque } = dansPeriode(url);
      if (manque) return invalide([['from', 'Période obligatoire.']]);
      const userId = url.searchParams.get('userId');
      const teamId = url.searchParams.get('teamId');
      const membres = teamId ? new Set(db().teams.find((t) => t.id === teamId)?.memberIds || []) : null;
      return HttpResponse.json(
        db().absences.filter(
          (a) =>
            visibles.has(a.userId) &&
            a.endDate >= from &&
            a.startDate <= to &&
            (!userId || a.userId === userId) &&
            (!membres || membres.has(a.userId)),
        ),
      );
    }),
  ),

  http.post(
    route('/absences'),
    proteger(['MANAGER', 'ADMIN'], async ({ request, moi, visibles }) => {
      const b = await corps(request);
      if (!visibles.has(b.userId)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      const champs = [];
      if (!b.startDate || !b.endDate) champs.push(['startDate', 'Dates obligatoires.']);
      else if (b.endDate < b.startDate) champs.push(['endDate', 'La fin doit suivre le début.']);
      if (!['PAID_LEAVE', 'RTT', 'SICK_LEAVE', 'UNPAID', 'OTHER'].includes(b.type))
        champs.push(['type', 'Type inconnu.']);
      if (champs.length) return invalide(champs);
      if (db().absences.some((a) => a.userId === b.userId && a.startDate <= b.endDate && a.endDate >= b.startDate)) {
        return erreur(409, 'Cette absence chevauche une absence existante.');
      }
      const a = {
        id: nouvelId('ab'),
        userId: b.userId,
        type: b.type,
        startDate: b.startDate,
        endDate: b.endDate,
        createdById: moi.id,
        createdAt: new Date().toISOString(),
      };
      db().absences.push(a);
      journaliser(moi, 'ABSENCE_CREATED', 'Absence', a.id, a.userId, null, a, null);
      return HttpResponse.json(a, { status: 201 });
    }),
  ),

  http.delete(
    route('/absences/:absenceId'),
    proteger(['MANAGER', 'ADMIN'], ({ params, moi, visibles }) => {
      const d = db();
      const a = d.absences.find((x) => x.id === params.absenceId);
      if (!a) return erreur(404, 'Absence introuvable.');
      if (!visibles.has(a.userId)) return erreur(403, 'Ce collaborateur ne fait pas partie de vos équipes.');
      d.absences = d.absences.filter((x) => x.id !== a.id);
      journaliser(moi, 'ABSENCE_DELETED', 'Absence', a.id, a.userId, a, null, null);
      return vide();
    }),
  ),
];

const messages = [
  http.get(
    route('/me/messages'),
    proteger(null, ({ request, moi }) => {
      const nonLus = new URL(request.url).searchParams.get('unread') === 'true';
      const liste = (db().messages[moi.id] || [])
        .filter((m) => !m.archived && (!nonLus || !m.read))
        .map((m) => {
          const copie = { ...m };
          delete copie.archived;
          return copie;
        });
      return HttpResponse.json(liste.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    }),
  ),

  http.post(
    route('/me/messages/read-all'),
    proteger(null, ({ moi }) => {
      (db().messages[moi.id] || []).forEach((m) => {
        m.read = true;
      });
      return vide();
    }),
  ),

  http.patch(
    route('/me/messages/:messageId'),
    proteger(null, async ({ params, request, moi }) => {
      const m = (db().messages[moi.id] || []).find((x) => x.id === params.messageId);
      if (!m) return erreur(404, 'Message introuvable.');
      const { read } = await corps(request);
      if (typeof read !== 'boolean') return invalide([['read', 'Valeur attendue : vrai ou faux.']]);
      m.read = read;
      return vide();
    }),
  ),

  http.delete(
    route('/me/messages/:messageId'),
    proteger(null, ({ params, moi }) => {
      const m = (db().messages[moi.id] || []).find((x) => x.id === params.messageId);
      if (!m) return erreur(404, 'Message introuvable.');
      m.archived = true;
      return vide();
    }),
  ),
];

const rapports = [
  http.get(
    route('/reports/timesheets'),
    proteger(['ADMIN'], ({ request, visibles }) => {
      const url = new URL(request.url);
      const { from, to, manque } = dansPeriode(url);
      if (manque) return invalide([['from', 'Période obligatoire.']]);
      const teamId = url.searchParams.get('teamId');
      const membres = teamId ? new Set(db().teams.find((t) => t.id === teamId)?.memberIds || []) : null;
      const maintenant = new Date();
      const lignes = sessionsVersJours(sessionsVisibles(visibles).filter((s) => !membres || membres.has(s.userId)))
        .filter((j) => j.date >= from && j.date <= to)
        .map((j) => {
          const u = db().users.find((x) => x.id === j.userId);
          return [
            u?.employeeNumber || j.userId,
            u ? nomComplet(u) : '',
            j.date,
            j.arrivee,
            j.depart || '',
            j.pause,
            travaille(j, maintenant) ?? '',
          ].join(';');
        });
      const csv = ['matricule;nom;date;arrivee;depart;pause_min;travaille_min', ...lignes].join('\n');
      return new HttpResponse(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
    }),
  ),
];

function etatPointage(ouverte) {
  return ouverte
    ? { status: 'IN', sessionId: ouverte.id, since: ouverte.clockIn, forgotten: false }
    : { status: 'OUT' };
}

const ROUTES_SANS_BACKEND = [
  'PUT /users/:userId/shifts',
  'GET /users/:userId/shifts',
  'GET /me/export',
  'POST /work-sessions',
  'GET /audit-logs',
  'GET /teams',
  'POST /teams',
  'PATCH /teams/:teamId',
  'DELETE /teams/:teamId',
  'POST /teams/:teamId/members',
  'DELETE /teams/:teamId/members/:userId',
  'GET /correction-requests',
  'POST /correction-requests',
  'POST /correction-requests/:requestId/approve',
  'POST /correction-requests/:requestId/reject',
  'GET /absences',
  'POST /absences',
  'DELETE /absences/:absenceId',
  'GET /me/messages',
  'POST /me/messages/read-all',
  'PATCH /me/messages/:messageId',
  'DELETE /me/messages/:messageId',
  'GET /reports/timesheets',
];

export const handlers = [
  ...auth,
  ...utilisateurs,
  ...equipes,
  ...pointages,
  ...demandes,
  ...absences,
  ...messages,
  ...rapports,
];

export const handlersManquants = handlers.filter(({ info }) =>
  ROUTES_SANS_BACKEND.includes(`${info.method} ${String(info.path).slice(route('').length)}`),
);
