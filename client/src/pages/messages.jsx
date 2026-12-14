import AppShell from '@/shared/layout/AppShell';
import Boite from '@/features/messages/Boite';

export default function Messages() {
  return (
    <AppShell titre="Messages">
      <header className="head">
        <div>
          <h1>Messages</h1>
          <p className="sub">Les messages de vos équipes, de la RH et les rappels de Time Manager.</p>
        </div>
      </header>
      <Boite />
    </AppShell>
  );
}
