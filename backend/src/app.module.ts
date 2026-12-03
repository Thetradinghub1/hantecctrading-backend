import { Module } from '@nestjs/common';
import { DatabaseModule } from './infrastructure/database/database.module';
import { SeedModule } from './infrastructure/seed/seed.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { CardsModule } from './modules/cards/cards.module';
import { CopyTradingModule } from './modules/copy-trading/copy-trading.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DepositsModule } from './modules/deposits/deposits.module';
import { ExpertTradersModule } from './modules/expert-traders/expert-traders.module';
import { HealthModule } from './modules/health/health.module';
import { InvestmentPlansModule } from './modules/investment-plans/investment-plans.module';
import { InvestmentsModule } from './modules/investments/investments.module';
import { MarketTickersModule } from './modules/market-tickers/market-tickers.module';
import { TransactionsModule } from './modules/transactions/transactions.module';
import { UsersModule } from './modules/users/users.module';
import { WalletsModule } from './modules/wallets/wallets.module';
import { WithdrawalsModule } from './modules/withdrawals/withdrawals.module';
@Module({ imports: [DatabaseModule, SeedModule, AuthModule, HealthModule, UsersModule, DashboardModule, WalletsModule, DepositsModule, CardsModule, WithdrawalsModule, InvestmentPlansModule, InvestmentsModule, MarketTickersModule, ExpertTradersModule, CopyTradingModule, TransactionsModule, AdminModule] })
export class AppModule {
}
