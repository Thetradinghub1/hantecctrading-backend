import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../infrastructure/database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AuditModule } from '../audit/audit.module';
import { MarketTickersController } from './controllers/market-tickers.controller';
import { MarketTickersService } from './services/market-tickers.service';

@Module({
    imports: [AuthModule, DatabaseModule, AuditModule],
    controllers: [MarketTickersController],
    providers: [MarketTickersService],
    exports: [MarketTickersService],
})
export class MarketTickersModule {}
