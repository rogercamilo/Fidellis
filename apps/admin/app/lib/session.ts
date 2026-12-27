'use client';

// Sessão do super-admin guardada em localStorage — escopo por ORIGEM (admin.localhost:3001),
// portanto naturalmente isolada do app do tenant (localhost:3000). Ver vault
// "Super-admin (área privativa em subdomínio)". Endurecimento futuro: cookie httpOnly no host admin.*.

const KEY = 'fidellis.superadmin.token';

export function saveToken(token: string): void {
  if (typeof window !== 'undefined') window.localStorage.setItem(KEY, token);
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(KEY);
}

export function clearToken(): void {
  if (typeof window !== 'undefined') window.localStorage.removeItem(KEY);
}
