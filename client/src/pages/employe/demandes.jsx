import { useState } from 'react';
import AppShell from '@/shared/layout/AppShell';
import { useToast } from '@/shared/ui';
import DemandeForm from '@/features/clock/DemandeForm';
import MesDemandes from '@/features/clock/MesDemandes';
import { useTemps } from '@/features/clock/useTemps';
import { iso } from '@/features/clock/temps';
import { useMoi } from '@/features/users/hooks';

export default function MesDemandesPage() {
  const { moi: user, equipesMoi } = useMoi();
  const { now, ready, recs, store, demander } = useTemps();
  const { notifier } = useToast();
  const [ouvert, setOuvert] = useState(false);

  if (!ready || !user) {
    return (
      <AppShell titre="Mes demandes">
        <h1 className="sr-only">Mes demandes</h1>
        <p className="app-loading" role="status">
          Chargement…
        </p>
      </AppShell>
    );
  }

  const manager = equipesMoi.find((t) => t.id === user.equipe)?.managerNom;
  const mes = store.demandes.filter((d) => d.userId === user.id);

  return (
    <AppShell titre="Mes demandes">
      <header className="emp-head">
        <h1>Mes demandes</h1>
        <p className="sub">
          Une heure vous semble fausse ? Demandez une correction avec un motif.
          {manager ? ` ${manager} la validera.` : ''}
        </p>
      </header>

      <section className="card pad">
        <div className="block-head">
          <h2 className="flush">Nouvelle demande</h2>
          {!ouvert && (
            <button type="button" className="btn primary" onClick={() => setOuvert(true)}>
              Demander une correction
            </button>
          )}
        </div>
        {ouvert && (
          <DemandeForm
            user={user}
            recs={recs}
            date={iso(now)}
            demander={demander}
            onClose={() => setOuvert(false)}
            onSent={() => {
              setOuvert(false);
              notifier('Demande envoyée à votre manager.');
            }}
          />
        )}
      </section>

      <section className="card pad section-gap">
        <div className="block-head">
          <h2 className="flush">Suivi</h2>
          <small>{mes.filter((d) => d.statut === 'attente').length} en attente</small>
        </div>
        <MesDemandes demandes={mes} />
      </section>
    </AppShell>
  );
}
