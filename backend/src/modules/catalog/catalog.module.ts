import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { RedisModule } from '../../infrastructure/redis/redis.module';
import { AuditModule } from '../audit/audit.module';
import { CatalogService } from './services/catalog.service';
@Module({ imports: [DatabaseModule, RedisModule, AuditModule], controllers: [], providers: [CatalogService], exports: [CatalogService] })
export class CatalogModule {
}
