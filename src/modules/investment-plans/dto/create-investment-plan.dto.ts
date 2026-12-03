import { z } from 'zod';
import { text } from '../../../common/validation/validation';
import { MarketTickerCategory } from '../../market-tickers/models/market-ticker.model';
export class CreateInvestmentPlanDto {
    static readonly schema = z.strictObject({
        name: text(),
        durationDays: z.number().int().min(1).max(3650),
        roiPercent: z.number().finite().min(0).max(10000)
            .refine(value => /^\d+(\.\d{1,2})?$/.test(String(value)), { message: 'ROI supports at most two decimal places' }),
        minAmountUSD: z.number().finite().min(0).max(1000000000)
            .refine(value => /^\d+(\.\d{1,2})?$/.test(String(value)), { message: 'Minimum amount supports at most two decimal places' }),
        maxAmountUSD: z.number().finite().positive().max(1000000000)
            .refine(value => /^\d+(\.\d{1,2})?$/.test(String(value)), { message: 'Maximum amount supports at most two decimal places' }),
        assets: z.array(text(40)).min(1).max(10),
        ticker: z.enum(Object.values(MarketTickerCategory) as [MarketTickerCategory, ...MarketTickerCategory[]]),
        side: z.enum(['BUY', 'SELL']),
        isActive: z.boolean(),
    }).refine(p => p.maxAmountUSD >= p.minAmountUSD, { message: 'Maximum amount must be >= minimum amount' });
    declare name: string;
    declare durationDays: number;
    declare roiPercent: number;
    declare minAmountUSD: number;
    declare maxAmountUSD: number;
    declare assets: string[];
    declare ticker: string;
    declare side: 'BUY' | 'SELL';
    declare isActive: boolean;
}
