'use client';

import { installPreviewMock } from '../lib/dev-preview';

// Ativa o demo mode (?preview=1 em dev) o mais cedo possível — durante o render do
// client, antes dos efeitos das telas lerem a sessão. No-op em produção.
if (typeof window !== 'undefined') {
  installPreviewMock();
}

export function PreviewBootstrap() {
  return null;
}
