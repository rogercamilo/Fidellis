// Fixtures que representam os estados-chave das telas, para mockar `**/api/public/**`
// sem precisar do backend. Ajuste/estenda conforme a tela sob análise.

export const tenant = 'demo';

export const portalMe = {
  donor: { name: 'Ivina Souza', email: 'ivina@paroquia.org.br', isMember: true },
  donations: [
    { id: 'd1', amount: 150, status: 'paid', method: 'pix', createdAt: '2026-12-05T10:00:00Z', paidAt: '2026-12-05T10:02:00Z' },
    { id: 'd2', amount: 150, status: 'pending', method: 'boleto', createdAt: '2026-12-20T10:00:00Z' },
  ],
  receipts: [
    { id: 'r1', number: '2026/000123', amount: 150, issuedAt: '2026-12-05T10:05:00Z' },
  ],
};

export const organizations = [
  { id: 'org1', name: 'Paróquia São João', parentId: null },
];

export const checkoutPix = {
  donationId: 'd3',
  status: 'pending',
  method: 'pix',
  qrCode: '00020126580014br.gov.bcb.pix0136a1b2c3d4-e5f6-7890-abcd-ef1234567890520400005303986540510.005802BR5913PAROQUIA SJ6009SAO PAULO62070503***6304AB12',
  qrCodeUrl: null,
  expiresAt: '2026-12-27T23:59:00Z',
};

export const checkoutBoleto = {
  donationId: 'd4',
  status: 'pending',
  method: 'boleto',
  qrCode: '',
  boletoLine: '34191.79001 01043.510047 91020.150008 1 99999000015000',
  boletoUrl: 'https://example.com/boleto.pdf',
};

/** Instala as rotas mockadas na página do Playwright. */
export async function mockApi(page, { me = portalMe, orgs = organizations } = {}) {
  await page.route('**/api/public/**', (route) => {
    // Ordem importa: rotas mais específicas primeiro. "/member" contém "me",
    // então o give/pledge precisam ser testados ANTES do /me.
    const url = route.request().url();
    if (url.includes('/member/give')) return route.fulfill({ json: checkoutPix });
    if (url.includes('/member/pledge')) return route.fulfill({ json: { id: 'p1', amount: 150, dayOfMonth: 10, status: 'active', nextChargeAt: '2027-01-10T00:00:00Z', method: 'pix' } });
    if (url.includes('/organizations')) return route.fulfill({ json: orgs });
    if (url.includes('/magic-link')) return route.fulfill({ status: 204, body: '' });
    if (/\/me(\?|$)/.test(url)) return route.fulfill({ json: me });
    return route.fulfill({ json: {} });
  });
}
