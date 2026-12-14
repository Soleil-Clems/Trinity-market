import AppShell from '@/shared/layout/AppShell';
import Boite from '@/features/messages/Boite';

export default function MessagesEmploye() {
  return (
    <AppShell titre="Messages">
      <header className="emp-head">
        <h1>Messages</h1>
        <p className="sub">Les messages de votre manager, de la RH et les rappels de Time Manager.</p>
      </header>
      <Boite />
    </AppShell>
  );
}
