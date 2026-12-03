import { Injectable } from '@nestjs/common';
import { MarketTickersService } from '../../modules/market-tickers/services/market-tickers.service';

export interface MarketQuote { ticker: string; price: number; fetchedAt: Date; }
export interface MarketPriceTicker { category: string; price: number; change: number; updatedAt?: Date; }
export interface MarketPriceSnapshot { prices: Record<string, number>; changes: Record<string, number>; ticker: MarketPriceTicker[]; }

/** Compatibility facade used by existing controllers and investment services. Prices now come from MongoDB market_tickers, never Twelve Data. */
@Injectable()
export class MarketDataService {
    constructor(private readonly tickers: MarketTickersService) {}
    marketPrices(): Promise<MarketPriceSnapshot> { return this.tickers.getMarketData(); }
    quote(category: string): Promise<MarketQuote> { return this.tickers.getQuote(category); }
}
