import { useState } from 'react';
import Link from 'next/link';
import AppShell from '@/shared/layout/AppShell';
import { useToast } from '@/shared/ui';
import PointageCarte from '@/features/clock/PointageCarte';
import DemandeForm from '@/features/clock/DemandeForm';
import Semaine from '@/features/clock/Semaine';
import { useTemps } from '@/features/clock/useTemps';
import { useMoi } from '@/features/users/hooks';
import { JOURS } from '@/features/users/modele';

export default function EspaceEmploye() {
  const { moi: user, equipesMoi: teams } = useMoi();
  const { now, ready, recs, conges, pointer, presence, demander } = useTemps();
  const { notifier } = useToast();
  const [demande, setDemande] = useState(null);

  if (!ready || !user) {
    return (
      <AppShell titre="Pointer">
        <h1 className="sr-only">Pointer</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const jourSemaine = (now.getDay() + 6) % 7;
  const travaille = jourSemaine < 5;
  const domicile = travaille && user.teletravail.includes(JOURS[jourSemaine]);

  return (
    <AppShell titre="Pointer">
      <header className="emp-head">
        <h1>Bonjour {user.prenom}</h1>
        <p className="sub">
          {travaille
            ? `Votre créneau aujourd'hui : ${user.debut} - ${user.fin}, ${domicile ? 'en télétravail' : 'sur site'}.`
            : 'Pas de créneau prévu aujourd’hui. Vous pouvez quand même pointer si vous travaillez.'}
        </p>
      </header>

      <PointageCarte
        user={user}
        teams={teams}
        recs={recs}
        presence={presence}
        pointer={pointer}
        onDemande={setDemande}
      />

      {demande && (
        <section className="card pad section-gap">
          <h2 className="flush">Demander une correction</h2>
          <DemandeForm
            key={demande}
            user={user}
            recs={recs}
            date={demande}
            demander={demander}
            onClose={() => setDemande(null)}
            onSent={() => {
              setDemande(null);
              notifier('Demande envoyée à votre manager.');
            }}
          />
        </section>
      )}

      <section className="card pad section-gap">
        <div className="block-head">
          <h2 className="flush">Ma semaine</h2>
          <Link className="link" href="/employe/heures">
            Voir le détail
          </Link>
        </div>
        <Semaine conges={conges} user={user} teams={teams} recs={recs} now={now} onCorriger={setDemande} />
      </section>
    </AppShell>
  );
}
