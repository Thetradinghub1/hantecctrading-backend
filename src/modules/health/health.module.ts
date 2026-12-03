import { Module } from '@nestjs/common';
import { BackendPingService } from './backend-ping.service';
import { HealthController } from './controllers/health.controller';
@Module({ controllers: [HealthController], providers: [BackendPingService] })
export class HealthModule {
}
