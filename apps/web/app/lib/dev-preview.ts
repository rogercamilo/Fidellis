// Modo de PREVIEW apenas em desenvolvimento, ativado por ?preview=1 na URL.
// Permite navegar telas autenticadas (ex.: portal do membro) localmente SEM
// backend e SEM link mágico — patcha window.fetch para responder com dados de
// exemplo às rotas /api/public/**. Em produção (NODE_ENV=production) é um no-op,
// e o bundler elimina o código morto.

const portalMe = {
  donor: { name: 'Ivina Souza', email: 'ivina@paroquia.org.br', isMember: true },
  donations: [
    { id: 'd1', amount: 150, status: 'paid', method: 'pix', createdAt: '2026-12-05T10:00:00Z', paidAt: '2026-12-05T10:02:00Z' },
    { id: 'd2', amount: 150, status: 'pending', method: 'boleto', createdAt: '2026-12-20T10:00:00Z' },
  ],
  receipts: [
    { id: 'r1', number: '2026/000123', amount: 150, issuedAt: '2026-12-05T10:05:00Z' },
  ],
};

const organizations = [{ id: 'org1', name: 'Paróquia São João', parentId: null }];

const checkoutPix = {
  donationId: 'd3', status: 'pending', method: 'pix',
  qrCode: '00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6-7890-abcd-ef1234567890520400005303986540510.005802BR5913PAROQUIA SJ6009SAO PAULO62070503***6304AB12',
  qrCodeUrl: null, expiresAt: '2026-12-27T23:59:00Z',
};

let installed = false;

/** Ativa o mock de preview (idempotente). Só age em dev + ?preview=1. */
export function installPreviewMock(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).get('preview') !== '1') return false;
  if (installed) return true;
  installed = true;

  const real = window.fetch.bind(window);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/api/public/')) {
      // Ordem importa: "/member" contém "me"; testar give/pledge antes de /me.
      if (url.includes('/member/give')) return json(checkoutPix);
      if (url.includes('/member/pledge')) return json({ id: 'p1', amount: 150, dayOfMonth: 10, status: 'active', nextChargeAt: '2027-01-10T00:00:00Z', method: 'pix' });
      if (url.includes('/organizations')) return json(organizations);
      if (url.includes('/magic-link')) return new Response('', { status: 204 });
      if (/\/me(\?|$)/.test(url)) return json(portalMe);
    }
    return real(input, init);
  };
  return true;
}
