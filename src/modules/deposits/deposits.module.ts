import { Module } from '@nestjs/common';
import { MailModule } from '../../infrastructure/mail/mail.module';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { DepositAddressesModule } from '../deposit-addresses/deposit-addresses.module';
import { WalletsModule } from '../wallets/wallets.module';
import { DepositsController } from './controllers/deposits.controller';
import { DepositEventsService } from './services/deposit-events.service';
import { DepositsService } from './services/deposits.service';
@Module({ imports: [MailModule, DatabaseModule, WalletsModule, DepositAddressesModule, AuditModule, AuthModule], controllers: [DepositsController], providers: [DepositsService, DepositEventsService], exports: [DepositsService, DepositEventsService] })
export class DepositsModule {
}
