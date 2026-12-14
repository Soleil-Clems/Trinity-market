import Head from 'next/head';
import Link from 'next/link';

export default function PageIntrouvable() {
  return (
    <main id="contenu" className="status-page" tabIndex={-1}>
      <Head>
        <title>Page introuvable · Time Manager</title>
      </Head>
      <div>
        <span className="status-code" aria-hidden="true">
          404
        </span>
        <h1>Page introuvable</h1>
        <p className="sub">Cette adresse ne correspond à aucune page. Le lien est peut-être ancien ou mal copié.</p>
        <Link className="btn primary" href="/">
          Revenir à l’accueil
        </Link>
      </div>
    </main>
  );
}
