import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AllocationsModule } from '../allocations/allocations.module';
import { AuthModule } from '../auth/auth.module';
import { CopyTradingController } from './controllers/copy-trading.controller';
import { CopyTradingService } from './services/copy-trading.service';
@Module({ imports: [DatabaseModule, AllocationsModule, AuthModule], controllers: [CopyTradingController], providers: [CopyTradingService], exports: [CopyTradingService] })
export class CopyTradingModule {
}
