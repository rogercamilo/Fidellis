'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import TenantReport from '../../TenantReport';

export default function TenantDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = decodeURIComponent(params.slug);
  return (
    <div>
      <p className="page-sub" style={{ margin: 0 }}><Link href="/dashboard/analytics/tenants">← Todos os tenants</Link></p>
      <h1 className="page-title">Tenant: {slug}</h1>
      <p className="page-sub">Números específicos desta instituição. Últimos 30 dias.</p>
      <TenantReport tenant={slug} />
    </div>
  );
}
