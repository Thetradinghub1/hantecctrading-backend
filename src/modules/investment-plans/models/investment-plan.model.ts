import { randomUUID } from 'node:crypto';
import { Schema } from 'mongoose';
import type { BaseModel } from '../../../common/models/base.model';

export type InvestmentPlanModel = BaseModel & {
    name: string;
    roiPercent: number;
    durationDays: number;
    minAmountUSD: number;
    maxAmountUSD: number;
    assets: string[];
    ticker: string;
    side: 'BUY' | 'SELL';
    isActive: boolean;
    updatedBy: string;
};

export const InvestmentPlanSchema = new Schema<InvestmentPlanModel>({
    _id: { type: String, required: true, default: randomUUID },
    name: { type: String, required: true, trim: true, unique: true, maxlength: 120 },
    roiPercent: { type: Number, required: true, min: 0 },
    durationDays: { type: Number, required: true, min: 1 },
    minAmountUSD: { type: Number, required: true, min: 0 },
    maxAmountUSD: {
        type: Number,
        required: true,
        min: 0.01,
        validate: {
            validator(this: InvestmentPlanModel, value: number) {
                return value >= this.minAmountUSD;
            },
            message: 'maxAmountUSD must be >= minAmountUSD',
        },
    },
    assets: { type: [String], required: true, validate: (value: string[]) => value.length > 0 },
    ticker: { type: String, required: true, trim: true, maxlength: 40 },
    side: { type: String, enum: ['BUY', 'SELL'], required: true },
    isActive: { type: Boolean, default: true, index: true },
    updatedBy: { type: String, required: true },
}, {
    collection: 'plans',
    timestamps: true,
    versionKey: false,
    autoCreate: false,
    autoIndex: false,
    bufferCommands: false,
});
