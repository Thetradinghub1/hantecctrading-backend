import { randomUUID } from 'node:crypto';
import { Schema } from 'mongoose';
import type { BaseModel } from '../../../common/models/base.model';
import type { Asset } from '../../../common/utils/money.util';
import { MarketTickerCategory } from '../../market-tickers/models/market-ticker.model';

export type InvestmentModel = BaseModel & {
    userId: string;
    planId: string;
    planName: string;
    roiPercent: number;
    durationDays: number;
    category: MarketTickerCategory;
    side: TradeSide;
    amountUSD: number;
    entryPrice: number;
    units: number;
    openedAt: Date;
    maturityDate: Date;
    targetPayoutUSD: number;
    status: InvestmentStatus;
    exitPrice?: number;
    realizedPnlUSD?: number;
    settledAt?: Date;
    /** Wallets that funded this investment (atomic units). Absent on older records, which used the USDT wallet. */
    funding?: { asset: Asset; units: string }[];
};

export enum TradeSide {
    BUY = 'BUY',
    SELL = 'SELL',
}

export enum InvestmentStatus {
    ACTIVE = 'active',
    MATURED = 'matured',
    CLOSED = 'closed',
    CANCELLED = 'cancelled',
}

export const InvestmentSchema = new Schema<InvestmentModel>({
    _id: { type: String, required: true, default: randomUUID },
    userId: { type: String, required: true, index: true },
    planId: { type: String, required: true },
    planName: { type: String, required: true, maxlength: 120 },
    roiPercent: { type: Number, required: true, min: 0 },
    durationDays: { type: Number, required: true, min: 1 },
    category: { type: String, enum: Object.values(MarketTickerCategory), required: true },
    side: { type: String, enum: Object.values(TradeSide), required: true, default: TradeSide.BUY },
    amountUSD: { type: Number, required: true, min: 0.01 },
    entryPrice: { type: Number, required: true, min: 0 },
    units: { type: Number, required: true, min: 0 },
    openedAt: { type: Date, default: () => new Date() },
    maturityDate: { type: Date, required: true },
    targetPayoutUSD: { type: Number, required: true, min: 0 },
    status: { type: String, enum: Object.values(InvestmentStatus), default: InvestmentStatus.ACTIVE, required: true },
    exitPrice: { type: Number, min: 0 },
    realizedPnlUSD: { type: Number },
    settledAt: { type: Date },
    funding: { type: [{ _id: false, asset: { type: String, required: true }, units: { type: String, required: true } }], default: undefined },
}, {
    collection: 'investments',
    timestamps: true,
    versionKey: false,
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
});

InvestmentSchema.index({ userId: 1, status: 1 });
InvestmentSchema.index({ status: 1, maturityDate: 1 });