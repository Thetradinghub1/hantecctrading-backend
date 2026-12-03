import { randomUUID } from 'node:crypto';
import { Schema } from 'mongoose';
import type { BaseModel } from '../../../common/models/base.model';

/** The five supported market groups. A category has one current quote. */
export enum MarketTickerCategory {
    FOREX = 'FOREX',
    XAUUSD = 'XAUUSD',
    BTCUSD = 'BTCUSD',
    ELITE_1 = 'ELITE 1',
    COMMODITIES = 'Commodities',
}

const FIAT_CODES = ['USD', 'EUR', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD'];

/**
 * Maps a stored plan ticker to one of the five market categories. Accepts the category itself
 * (case-insensitive) and the older instrument-style values that plans were created with
 * (e.g. 'EUR/USD', 'XAU/USD', 'BTC/USD', 'USOIL'). Returns undefined when nothing matches.
 */
export function toMarketCategory(value: unknown): MarketTickerCategory | undefined {
    if (typeof value !== 'string') return undefined;
    const v = value.trim();

    const exact = Object.values(MarketTickerCategory).find(c => c.toLowerCase() === v.toLowerCase());
    if (exact) return exact;

    const k = v.toUpperCase().replace(/[^A-Z]/g, '');
    if (k.startsWith('XAU') || k === 'GOLD') return MarketTickerCategory.XAUUSD;
    if (k.startsWith('BTC') || k === 'BITCOIN') return MarketTickerCategory.BTCUSD;
    if (/OIL|WTI|BRENT|COMMOD/.test(k)) return MarketTickerCategory.COMMODITIES;
    if (k.length === 6 && FIAT_CODES.includes(k.slice(0, 3)) && FIAT_CODES.includes(k.slice(3))) {
        return MarketTickerCategory.FOREX;
    }
    return undefined;
}

export type MarketTickerModel = BaseModel & {
    category: MarketTickerCategory;
    price: number;
    change: number;
    isActive: boolean;
    updatedBy: string;
};

export const MarketTickerSchema = new Schema<MarketTickerModel>({
    _id: { type: String, required: true, default: randomUUID },
    category: { type: String, enum: Object.values(MarketTickerCategory), required: true, unique: true },
    price: { type: Number, required: true, min: 0.00000001 },
    change: { type: Number, required: true },
    isActive: { type: Boolean, default: true, index: true },
    updatedBy: { type: String, required: true },
}, {
    collection: 'market_tickers', timestamps: true, versionKey: false,
    autoCreate: false, autoIndex: false, bufferCommands: false,
});