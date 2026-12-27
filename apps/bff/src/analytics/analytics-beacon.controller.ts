import { createHmac } from 'node:crypto';
import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TokenService } from '../auth/token.service';

interface ScreenBody {
  screen?: string;
}

/**
 * Beacon de telas (nav.screen_viewed) vindo do app do tenant (apps/web).
 * Valida o token de tenant, pseudonimiza o ator IGUAL ao core (HMAC-SHA256 de `tenant:sub`
 * com JWT_SECRET, hex[..16]) e encaminha ao core. Best-effort: nunca falha o cliente.
 * Sem PII — só o nome da tela.
 */
@Controller('analytics')
export class AnalyticsBeaconController {
  private readonly secret: string;
  private readonly coreUrl: string;

  constructor(
    private readonly tokens: TokenService,
    config: ConfigService,
  ) {
    this.secret = config.get<string>('JWT_SECRET', 'change-me-in-prod-please-use-a-long-random-secret');
    this.coreUrl = config.get<string>('CORE_URL', 'http://localhost:5080');
  }

  @Post('screen')
  @HttpCode(204)
  async screen(@Headers('authorization') authorization: string | undefined, @Body() body: ScreenBody): Promise<void> {
    const token = authorization?.replace(/^Bearer\s+/i, '').trim();
    if (!token) return;
    let claims: { sub?: string; tenant?: string };
    try {
      claims = this.tokens.verify<{ sub?: string; tenant?: string }>(token);
    } catch {
      return;
    }
    const tenant = claims.tenant;
    const sub = claims.sub;
    if (!tenant || !sub) return; // só rastreia sessões já dentro de um tenant

    const screen = (body?.screen ?? '').toString().slice(0, 64) || 'dashboard';
    const actor = createHmac('sha256', this.secret).update(`${tenant}:${sub}`).digest('hex').slice(0, 16);

    try {
      await fetch(`${this.coreUrl}/api/analytics/events`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify([{ event: 'nav.screen_viewed', tenant, actorPseudoId: actor, source: 'web', props: { screen } }]),
      });
    } catch {
      // best-effort
    }
  }
}
