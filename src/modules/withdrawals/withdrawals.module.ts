import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { WalletsModule } from '../wallets/wallets.module';
import { WithdrawalsController } from './controllers/withdrawals.controller';
import { WithdrawalEventsService } from './services/withdrawal-events.service';
import { WithdrawalsService } from './services/withdrawals.service';
@Module({ imports: [DatabaseModule, WalletsModule, AuditModule, AuthModule], controllers: [WithdrawalsController], providers: [WithdrawalsService, WithdrawalEventsService], exports: [WithdrawalsService, WithdrawalEventsService] })
export class WithdrawalsModule {
}
