import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { MarketDataModule } from '../../infrastructure/market-data/market-data.module';
import { AuditModule } from '../audit/audit.module';
import { WalletsModule } from '../wallets/wallets.module';
import { AllocationsService } from './services/allocations.service';
@Module({ imports: [DatabaseModule, MarketDataModule, WalletsModule, AuditModule], controllers: [], providers: [AllocationsService], exports: [AllocationsService] })
export class AllocationsModule {
}
