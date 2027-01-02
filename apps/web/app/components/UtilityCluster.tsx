'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  IconBell, IconBook, IconDocument, IconMail, IconMoon, IconScale, IconSearch, IconShield, IconSparkle, IconSun,
} from './icons';

export type UtilNotice = { id: string; title: string; body: string; href?: string };

type Theme = 'light' | 'dark';

/**
 * Cluster de utilidades do shell bar: alternância de tema (claro/escuro), Ajuda e Notificações.
 * O tema é aplicado em <html data-theme> por um script inline no layout (sem flash); aqui só
 * refletimos/alteramos. Notificações são data-driven (vazio = estado "sem pendências").
 */
export function UtilityCluster({ notifications = [] }: { notifications?: UtilNotice[] }) {
  const [theme, setTheme] = useState<Theme>('light');
  const [open, setOpen] = useState<null | 'help' | 'notif'>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = (document.documentElement.dataset.theme as Theme) || 'light';
    setTheme(t);
  }, []);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null);
    }
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(null);
    }
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  function applyTheme(t: Theme) {
    document.documentElement.dataset.theme = t;
    try {
      localStorage.setItem('fidellis.theme', t);
    } catch {
      /* storage indisponível: tema fica só na sessão atual */
    }
    setTheme(t);
  }

  return (
    <div className="util-cluster" ref={ref}>
      <div className="theme-toggle" role="group" aria-label="Tema da interface">
        <button
          type="button"
          className={`theme-opt${theme === 'light' ? ' active' : ''}`}
          aria-label="Tema claro"
          aria-pressed={theme === 'light'}
          onClick={() => applyTheme('light')}
        >
          <IconSun size={16} aria-hidden />
        </button>
        <button
          type="button"
          className={`theme-opt${theme === 'dark' ? ' active' : ''}`}
          aria-label="Tema escuro"
          aria-pressed={theme === 'dark'}
          onClick={() => applyTheme('dark')}
        >
          <IconMoon size={16} aria-hidden />
        </button>
      </div>

      <div className="util-pop-wrap">
        <button
          type="button"
          className="icon-btn"
          aria-label="Ajuda"
          aria-haspopup="menu"
          aria-expanded={open === 'help'}
          onClick={() => setOpen(open === 'help' ? null : 'help')}
        >
          ?
        </button>
        {open === 'help' && (
          <div className="util-pop" role="menu" aria-label="Ajuda">
            <div className="util-pop-head">Ajuda</div>
            <button
              type="button"
              className="util-item accent"
              role="menuitem"
              onClick={() => {
                setOpen(null);
                // Mira = assistente de IA da plataforma; feature futura. Evento já disponível p/ wiring.
                window.dispatchEvent(new CustomEvent('fidellis:open-mira'));
              }}
            >
              <span className="util-ico" aria-hidden><IconSparkle size={16} /></span> Falar com a Mira
              <span className="util-soon">em breve</span>
            </button>
            <Link className="util-item" role="menuitem" href="/dashboard/ajuda/reforma-tributaria" onClick={() => setOpen(null)}>
              <span className="util-ico" aria-hidden><IconScale size={16} /></span> Entenda a Reforma Tributária
            </Link>
            <Link className="util-item" role="menuitem" href="/ajuda/manual" onClick={() => setOpen(null)}>
              <span className="util-ico" aria-hidden><IconBook size={16} /></span> Manual de uso
            </Link>
            <button
              type="button"
              className="util-item"
              role="menuitem"
              onClick={() => {
                setOpen(null);
                window.dispatchEvent(new CustomEvent('fidellis:open-search'));
              }}
            >
              <span className="util-ico" aria-hidden><IconSearch size={16} /></span> Buscar na plataforma
              <kbd>Ctrl K</kbd>
            </button>
            <a className="util-item" role="menuitem" href="mailto:suporte@fidellis.com.br" onClick={() => setOpen(null)}>
              <span className="util-ico" aria-hidden><IconMail size={16} /></span> Falar com o suporte
            </a>
            <div className="util-sep" />
            <Link className="util-item" role="menuitem" href="/termos" onClick={() => setOpen(null)}>
              <span className="util-ico" aria-hidden><IconDocument size={16} /></span> Termos de uso
            </Link>
            <Link className="util-item" role="menuitem" href="/privacidade" onClick={() => setOpen(null)}>
              <span className="util-ico" aria-hidden><IconShield size={16} /></span> Política de privacidade
            </Link>
          </div>
        )}
      </div>

      <div className="util-pop-wrap">
        <button
          type="button"
          className="icon-btn"
          aria-label={notifications.length ? `Notificações (${notifications.length})` : 'Notificações'}
          aria-haspopup="menu"
          aria-expanded={open === 'notif'}
          onClick={() => setOpen(open === 'notif' ? null : 'notif')}
        >
          <IconBell size={17} aria-hidden />
          {notifications.length > 0 && <span className="util-badge" aria-hidden>{notifications.length}</span>}
        </button>
        {open === 'notif' && (
          <div className="util-pop util-pop-notif" role="menu" aria-label="Notificações">
            <div className="util-pop-head">Notificações</div>
            {notifications.length === 0 ? (
              <div className="util-empty">
                <span className="util-empty-ico" aria-hidden><IconBell size={22} /></span>
                <span>Sem notificações pendentes</span>
              </div>
            ) : (
              notifications.map((n) =>
                n.href ? (
                  <Link key={n.id} className="util-notice" href={n.href} onClick={() => setOpen(null)}>
                    <strong>{n.title}</strong>
                    <span>{n.body}</span>
                  </Link>
                ) : (
                  <div key={n.id} className="util-notice">
                    <strong>{n.title}</strong>
                    <span>{n.body}</span>
                  </div>
                ),
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
