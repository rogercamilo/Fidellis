import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { SuperadminAnalyticsController } from './superadmin-analytics.controller';
import { SuperadminController } from './superadmin.controller';
import { SuperadminGuard } from './superadmin.guard';
import { SuperadminService } from './superadmin.service';

/** Área privativa de super-admin do produto (subdomínio admin.*). Auth isolada da sessão de tenant. */
@Module({
  imports: [AuthModule], // reusa TokenService
  controllers: [SuperadminController, SuperadminAnalyticsController],
  providers: [SuperadminService, SuperadminGuard],
  exports: [SuperadminService, SuperadminGuard],
})
export class SuperadminModule {}
