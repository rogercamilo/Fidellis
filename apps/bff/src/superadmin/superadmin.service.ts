import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verify as argonVerify } from '@node-rs/argon2';
import { TokenService } from '../auth/token.service';

/**
 * Auth do super-admin do PRODUTO (um único operador: o CEO/PO).
 * Credencial semeada por ENV (sem store/signup): SUPERADMIN_EMAIL + SUPERADMIN_PASSWORD_HASH (Argon2).
 * Decisão/spec: vault "Super-admin (área privativa em subdomínio)".
 */
@Injectable()
export class SuperadminService {
  private readonly email: string;
  private readonly passwordHash: string;

  // Throttle simples em memória (dependency-free): trava tentativas por janela.
  private readonly maxAttempts = 5;
  private readonly windowMs = 5 * 60 * 1000;
  private attempts = 0;
  private windowStart = Date.now();

  constructor(
    private readonly tokens: TokenService,
    config: ConfigService,
  ) {
    this.email = (config.get<string>('SUPERADMIN_EMAIL', '') ?? '').trim().toLowerCase();
    this.passwordHash = config.get<string>('SUPERADMIN_PASSWORD_HASH', '') ?? '';
  }

  private throttle(): void {
    const now = Date.now();
    if (now - this.windowStart > this.windowMs) {
      this.windowStart = now;
      this.attempts = 0;
    }
    if (this.attempts >= this.maxAttempts) {
      throw new UnauthorizedException('Muitas tentativas. Aguarde alguns minutos.');
    }
    this.attempts += 1;
  }

  async login(email: string, password: string): Promise<{ accessToken: string; user: { email: string } }> {
    this.throttle();
    if (!this.email || !this.passwordHash) {
      throw new UnauthorizedException('Super-admin não configurado.');
    }
    const candidate = (email ?? '').trim().toLowerCase();
    const emailOk = candidate === this.email;
    const passwordOk = await argonVerify(this.passwordHash, password).catch(() => false);
    if (!emailOk || !passwordOk) {
      throw new UnauthorizedException('Credenciais inválidas.');
    }
    this.attempts = 0; // sucesso zera o contador
    return { accessToken: this.tokens.signSuperAdmin(this.email), user: { email: this.email } };
  }
}
