import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuditService } from './services/audit.service';
@Module({ imports: [DatabaseModule], controllers: [], providers: [AuditService], exports: [AuditService] })
export class AuditModule {
}
