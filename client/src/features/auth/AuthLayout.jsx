import Head from 'next/head';
import { ThemeBouton } from '@/shared/ui';

export default function AuthLayout({ titre, children }) {
  return (
    <main id="contenu" className="split" tabIndex={-1}>
      <Head>
        <title>{`${titre} · Time Manager`}</title>
      </Head>
      <section className="art" aria-hidden="true">
        <span />
        <svg className="clock" viewBox="0 0 500 500" fill="none">
          <circle cx="250" cy="250" r="244" stroke="rgba(249,246,240,0.14)" />
          <circle cx="250" cy="250" r="190" stroke="rgba(249,246,240,0.1)" />
          <circle
            cx="250"
            cy="250"
            r="226"
            stroke="rgba(249,246,240,0.3)"
            strokeWidth="8"
            strokeDasharray="1.5 22.17"
          />
          <circle
            cx="250"
            cy="250"
            r="226"
            stroke="rgba(249,246,240,0.6)"
            strokeWidth="16"
            strokeDasharray="3 115.33"
          />
          <line
            x1="250"
            y1="250"
            x2="250"
            y2="140"
            stroke="#f9f6f0"
            strokeWidth="8"
            strokeLinecap="round"
            transform="rotate(305 250 250)"
          />
          <line
            x1="250"
            y1="250"
            x2="250"
            y2="85"
            stroke="#f9f6f0"
            strokeWidth="5"
            strokeLinecap="round"
            transform="rotate(60 250 250)"
          />
          <g className="second">
            <line x1="250" y1="290" x2="250" y2="60" stroke="#8fc4aa" strokeWidth="2" strokeLinecap="round" />
          </g>
          <circle cx="250" cy="250" r="8" fill="#8fc4aa" />
        </svg>
        <div className="copy">
          <p className="headline">Le temps de vos équipes, orchestré avec précision.</p>
          <p>Pointages, horaires, télétravail et congés réunis dans un seul espace d&apos;administration.</p>
        </div>
        <span className="sync">
          <i className="dot" />
          Trinity Market · Time Manager
        </span>
      </section>
      <section className="panel">
        <ThemeBouton className="panel-theme" />
        {children}
      </section>
    </main>
  );
}
