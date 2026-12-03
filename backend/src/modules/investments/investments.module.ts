import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { MarketDataModule } from '../../infrastructure/market-data/market-data.module';
import { AllocationsModule } from '../allocations/allocations.module';
import { AuthModule } from '../auth/auth.module';
import { InvestmentsController } from './controllers/investments.controller';
import { InvestmentsService } from './services/investments.service';
@Module({ imports: [DatabaseModule, MarketDataModule, AllocationsModule, AuthModule], controllers: [InvestmentsController], providers: [InvestmentsService], exports: [InvestmentsService] })
export class InvestmentsModule {
}
