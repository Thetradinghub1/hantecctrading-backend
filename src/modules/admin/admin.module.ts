import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { MailModule } from '../../infrastructure/mail/mail.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { CopyTradingModule } from '../copy-trading/copy-trading.module';
import { DepositAddressesModule } from '../deposit-addresses/deposit-addresses.module';
import { DepositsModule } from '../deposits/deposits.module';
import { ExpertTradersModule } from '../expert-traders/expert-traders.module';
import { InvestmentPlansModule } from '../investment-plans/investment-plans.module';
import { InvestmentsModule } from '../investments/investments.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { SettingsModule } from '../settings/settings.module';
import { UsersModule } from '../users/users.module';
import { WithdrawalsModule } from '../withdrawals/withdrawals.module';
import { AdminAuditController } from './controllers/admin-audit.controller';
import { AdminCopyTradingController } from './controllers/admin-copy-trading.controller';
import { AdminDepositAddressesController } from './controllers/admin-deposit-addresses.controller';
import { AdminDepositsController } from './controllers/admin-deposits.controller';
import { AdminExpertTradersController } from './controllers/admin-expert-traders.controller';
import { AdminInvestmentPlansController } from './controllers/admin-investment-plans.controller';
import { AdminInvestmentsController } from './controllers/admin-investments.controller';
import { AdminTransactionsController } from './controllers/admin-transactions.controller';
import { AdminSettingsController } from './controllers/admin-settings.controller';
import { AdminUsersController } from './controllers/admin-users.controller';
import { AdminWithdrawalsController } from './controllers/admin-withdrawals.controller';
import { AdminController } from './controllers/admin.controller';
import { AdminService } from './services/admin.service';
@Module({ imports: [DatabaseModule, MailModule, SettingsModule, AuthModule, UsersModule, DepositsModule, WithdrawalsModule, DepositAddressesModule, InvestmentPlansModule, InvestmentsModule, ExpertTradersModule, CopyTradingModule, TransactionsModule, AuditModule], controllers: [AdminController, AdminUsersController, AdminDepositsController, AdminWithdrawalsController, AdminDepositAddressesController, AdminInvestmentPlansController, AdminInvestmentsController, AdminExpertTradersController, AdminCopyTradingController, AdminTransactionsController, AdminAuditController, AdminSettingsController], providers: [AdminService] })
export class AdminModule {
}
