import { useState } from 'react';
import AppShell from '@/shared/layout/AppShell';
import { useToast } from '@/shared/ui';
import PointageCarte from '@/features/clock/PointageCarte';
import DemandeForm from '@/features/clock/DemandeForm';
import MesDemandes from '@/features/clock/MesDemandes';
import Semaine from '@/features/clock/Semaine';
import { useTemps } from '@/features/clock/useTemps';
import { iso } from '@/features/clock/temps';
import { useMoi } from '@/features/users/hooks';
import { useTeams } from '@/features/teams/hooks';

export default function Pointage() {
  const { moi } = useMoi();
  const { teams } = useTeams();
  const { now, ready, recs, conges, store, pointer, presence, demander } = useTemps();
  const { notifier } = useToast();
  const [demande, setDemande] = useState(null);

  return (
    <AppShell titre="Mon pointage">
      <header className="head">
        <div>
          <h1>Mon pointage</h1>
          <p className="sub">L&apos;heure enregistrée est celle du serveur, pas celle de votre appareil.</p>
        </div>
      </header>

      {!ready || !moi ? (
        <p className="app-loading" role="status">
          Chargement…
        </p>
      ) : (
        <>
          <PointageCarte
            user={moi}
            teams={teams}
            recs={recs}
            presence={presence}
            pointer={pointer}
            onDemande={setDemande}
          />

          <section className="two">
            <div className="card pad">
              <div className="block-head">
                <h2 className="flush">Semaine en cours</h2>
                <small>Contrat {moi.duree} h</small>
              </div>
              <Semaine conges={conges} user={moi} teams={teams} recs={recs} now={now} />
            </div>

            <div className="card pad">
              <div className="block-head">
                <h2 className="flush">Mes demandes de correction</h2>
                {!demande && (
                  <button type="button" className="link" onClick={() => setDemande(iso(now))}>
                    Nouvelle demande
                  </button>
                )}
              </div>
              {demande ? (
                <DemandeForm
                  key={demande}
                  user={moi}
                  recs={recs}
                  date={demande}
                  demander={demander}
                  onClose={() => setDemande(null)}
                  onSent={() => {
                    setDemande(null);
                    notifier('Demande envoyée.');
                  }}
                />
              ) : (
                <MesDemandes demandes={store.demandes.filter((d) => d.userId === moi.id)} />
              )}
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}
