import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { TokenService } from '../auth/token.service';

/** Protege endpoints do super-admin: só aceita JWT com claim `typ: 'superadmin'`. */
@Injectable()
export class SuperadminGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = req.headers['authorization'] as string | undefined;
    const token = header?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException('Sem token.');
    try {
      const claims = this.tokens.verify<{ typ?: string; email?: string }>(token);
      if (claims.typ !== 'superadmin') throw new Error('typ inválido');
      req.superadmin = claims;
      return true;
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado.');
    }
  }
}
