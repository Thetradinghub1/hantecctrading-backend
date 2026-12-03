import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { MarketDataModule } from '../../infrastructure/market-data/market-data.module';
import { InvestmentsModule } from '../investments/investments.module';
import { AuthModule } from '../auth/auth.module';
import { WalletsModule } from '../wallets/wallets.module';
import { DashboardController } from './controllers/dashboard.controller';
import { DashboardService } from './services/dashboard.service';
@Module({ imports: [DatabaseModule, MarketDataModule, WalletsModule, InvestmentsModule, AuthModule], controllers: [DashboardController], providers: [DashboardService], exports: [DashboardService] })
export class DashboardModule {
}
