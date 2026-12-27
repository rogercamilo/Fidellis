import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnalyticsBeaconController } from './analytics-beacon.controller';

/** Beacon de telas do app do tenant → encaminha ao core (telemetria de uso, sem PII). */
@Module({
  imports: [AuthModule], // reusa TokenService
  controllers: [AnalyticsBeaconController],
})
export class AnalyticsModule {}
