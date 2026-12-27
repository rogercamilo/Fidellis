'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { BFF_URL } from '../lib/api';

/**
 * Beacon de telas (telemetria de uso). A cada navegação no dashboard, envia o NOME da tela
 * ao BFF (que valida o token, pseudonimiza e encaminha ao core). Best-effort, sem PII.
 * Derivação do nome: segmento após /dashboard (ex.: /dashboard/caixa -> "caixa").
 */
export function ScreenTracker() {
  const pathname = usePathname();
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (!pathname || last.current === pathname) return;
    last.current = pathname;

    let token: string | undefined;
    try {
      const raw = sessionStorage.getItem('fidellis.session');
      if (raw) token = JSON.parse(raw).accessToken;
    } catch {
      /* ignore */
    }
    if (!token) return;

    const seg = pathname.replace(/^\/dashboard\/?/, '').split('/')[0];
    const screen = seg || 'dashboard';

    void fetch(`${BFF_URL}/analytics/screen`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ screen }),
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
