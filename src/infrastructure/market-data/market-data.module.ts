import { Module } from '@nestjs/common';
import { MarketTickersModule } from '../../modules/market-tickers/market-tickers.module';
import { MarketDataController } from './market-data.controller';
import { MarketDataService } from './market-data.service';
@Module({ imports: [MarketTickersModule], controllers: [MarketDataController], providers: [MarketDataService], exports: [MarketDataService] })
export class MarketDataModule {}
