import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuditModule } from '../audit/audit.module';
import { SettingsService } from './services/settings.service';
@Module({ imports: [DatabaseModule, AuditModule], providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {
}
