'use client';

import { getToken } from './session';

const BFF = process.env.NEXT_PUBLIC_BFF_URL ?? 'http://localhost:4000';

export interface SuperadminMe {
  sub: string;
  email: string;
  typ: string;
  iat: number;
  exp: number;
}

export async function superadminLogin(email: string, password: string): Promise<{ accessToken: string; user: { email: string } }> {
  const res = await fetch(`${BFF}/superadmin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { message?: string }).message ?? 'Falha no login.');
  }
  return res.json();
}

export async function superadminMe(): Promise<SuperadminMe> {
  const token = getToken();
  const res = await fetch(`${BFF}/superadmin/me`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Sessão inválida.');
  return res.json();
}

function authHeaders(): HeadersInit {
  const token = getToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}

export interface Overview {
  totalEvents: number;
  distinctActors: number;
  byEvent: { event: string; label: string; total: number; actors: number }[];
  bySection: { screen: string; label: string; views: number; actors: number }[];
}

export interface Funnel {
  funnel: string;
  label: string;
  steps: { step: string; event: string; label: string; actors: number; conversionFromFirst: number; dropoffFromPrev: number }[];
}

export async function getOverview(tenant?: string): Promise<Overview> {
  const qs = tenant ? `?tenant=${encodeURIComponent(tenant)}` : '';
  const res = await fetch(`${BFF}/superadmin/analytics/overview${qs}`, { headers: authHeaders() });
  if (!res.ok) throw new Error('Falha ao carregar overview.');
  return res.json();
}

export async function getFunnel(funnel: string, tenant?: string): Promise<Funnel> {
  const qs = new URLSearchParams({ funnel });
  if (tenant) qs.set('tenant', tenant);
  const res = await fetch(`${BFF}/superadmin/analytics/funnel?${qs}`, { headers: authHeaders() });
  if (!res.ok) throw new Error('Falha ao carregar funil.');
  return res.json();
}

export interface Finding { severity: 'good' | 'warn' | 'bad' | 'info'; area: string; message: string; }
export interface Assessment {
  status: string;
  score: number;
  headline: string;
  totalEvents: number;
  distinctActors: number;
  activeTenants: number;
  findings: Finding[];
}

export interface TenantSummary {
  slug: string;
  name: string;
  events: number;
  actors: number;
  lastActivity: string | null;
}

export async function getAssessment(): Promise<Assessment> {
  const res = await fetch(`${BFF}/superadmin/analytics/assessment`, { headers: authHeaders() });
  if (!res.ok) throw new Error('Falha ao carregar o parecer.');
  return res.json();
}

export async function getTenants(): Promise<TenantSummary[]> {
  const res = await fetch(`${BFF}/superadmin/analytics/tenants`, { headers: authHeaders() });
  if (!res.ok) throw new Error('Falha ao carregar tenants.');
  return res.json();
}
