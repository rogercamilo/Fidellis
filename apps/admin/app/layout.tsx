import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Fidellis Admin',
  description: 'Área privativa de super-admin do Fidellis',
  robots: { index: false, follow: false },
};

// Aplica o tema salvo (ou a preferência do SO) antes do paint, evitando flash de tema errado.
const THEME_INIT = `(function(){try{var t=localStorage.getItem('fidellis.theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
