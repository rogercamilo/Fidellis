import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SuperadminGuard } from './superadmin.guard';

/**
 * Proxy de leitura do Analytics para o super-admin. Protegido pelo SuperadminGuard
 * (só JWT typ:'superadmin'). Encaminha ao core /api/analytics/* server-side — os
 * endpoints do core não ficam expostos ao app do tenant por aqui.
 */
@Controller('superadmin/analytics')
@UseGuards(SuperadminGuard)
export class SuperadminAnalyticsController {
  private readonly coreUrl: string;

  constructor(config: ConfigService) {
    this.coreUrl = config.get<string>('CORE_URL', 'http://localhost:5080');
  }

  private async forward(path: string, query: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v) qs.set(k, v);
    const url = `${this.coreUrl}/api/analytics/${path}${qs.toString() ? `?${qs}` : ''}`;
    const res = await fetch(url, { headers: { 'cache-control': 'no-store' } });
    return res.json();
  }

  @Get('assessment')
  assessment(@Query('from') from?: string, @Query('to') to?: string) {
    return this.forward('assessment', { from, to });
  }

  @Get('tenants')
  tenants(@Query('from') from?: string, @Query('to') to?: string) {
    return this.forward('tenants', { from, to });
  }

  @Get('overview')
  overview(@Query('from') from?: string, @Query('to') to?: string, @Query('tenant') tenant?: string) {
    return this.forward('overview', { from, to, tenant });
  }

  @Get('funnel')
  funnel(@Query('funnel') funnel: string, @Query('from') from?: string, @Query('to') to?: string, @Query('tenant') tenant?: string) {
    return this.forward('funnel', { funnel, from, to, tenant });
  }

  @Get('catalog')
  catalog() {
    return this.forward('catalog', {});
  }
}
