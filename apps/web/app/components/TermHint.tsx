'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { TERMS, type TermKey } from '../lib/terms';

/**
 * "?" pedagógico: explica um termo do ofício SEM removê-lo (nosso diferencial de inclusão).
 * Abre no hover, no foco (teclado) e no clique (touch); fecha no Esc, no blur e no clique fora.
 */
export function TermHint({ term }: { term: TermKey }) {
  const t = TERMS[term];
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onKey); };
  }, [open]);

  if (!t) return null;
  return (
    <span className="term-hint" ref={ref} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className="term-q"
        aria-label={`O que é ${t.label}?`}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        ?
      </button>
      {open && (
        <span role="tooltip" id={id} className="term-pop">
          <strong>{t.label}</strong>
          {t.hint}
        </span>
      )}
    </span>
  );
}
