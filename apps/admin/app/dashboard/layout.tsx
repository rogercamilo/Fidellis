'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { superadminMe } from '../lib/api';
import { clearToken, getToken } from '../lib/session';
import { UtilityCluster, type UtilNotice } from '../components/UtilityCluster';

// Notificações do super-admin (data-driven). Alerta da conformidade com a reforma tributária.
const ADMIN_NOTICES: UtilNotice[] = [
  {
    id: 'reforma-tributaria',
    title: 'Conformidade com a Reforma Tributária',
    body: 'Ação pendente (RT-01..RT-07). Prazo crítico jan/2027 — ver Visão geral.',
    href: '/dashboard',
  },
];

const NAV = [
  { href: '/dashboard', label: 'Visão geral' },
  { href: '/dashboard/analytics', label: 'Analytics' },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    superadminMe()
      .then((me) => {
        setEmail(me.email);
        setReady(true);
      })
      .catch(() => {
        clearToken();
        router.replace('/login');
      });
  }, [router]);

  function logout() {
    clearToken();
    router.replace('/login');
  }

  if (!ready) return null;

  return (
    <div className="shell">
      <aside className="sidenav">
        <div className="brand"><span className="dot">F</span> Fidellis Admin</div>
        <nav>
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`navlink${pathname === n.href ? ' active' : ''}`}>
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <span className="pill">super-admin</span>
          <div className="topbar-right">
            <UtilityCluster notifications={ADMIN_NOTICES} />
            <span className="who">{email}</span>
            <button className="linkbtn" onClick={logout}>Sair</button>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  );
}
