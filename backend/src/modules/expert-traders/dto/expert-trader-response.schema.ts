import { traderRiskLevels } from '../models/expert-trader.model';

const uuid = { type: 'string' as const, format: 'uuid' };
const dateTime = { type: 'string' as const, format: 'date-time' };
const integer = { type: 'integer' as const };
const boolean = { type: 'boolean' as const };

export const expertTraderSchema = {
    type: 'object' as const,
    required: ['_id', 'createdAt', 'name', 'description', 'specialization', 'active', 'tradeStyle', 'percentageChange', 'winRate', 'copiers', 'risk'],
    properties: {
        _id: uuid,
        createdAt: dateTime,
        updatedAt: dateTime,
        name: { type: 'string' as const },
        description: { type: 'string' as const },
        specialization: { type: 'string' as const },
        active: boolean,
        updatedBy: uuid,
        mode: { type: 'string' as const, enum: ['simulation'] },
        tradeStyle: { type: 'string' as const, nullable: true, example: 'Trend following' },
        percentageChange: { type: 'number' as const, nullable: true, example: 18.5 },
        winRate: { type: 'number' as const, nullable: true, minimum: 0, maximum: 100, example: 71 },
        copiers: { ...integer, minimum: 0, description: 'Distinct users with an active copy allocation.' },
        risk: { type: 'string' as const, nullable: true, enum: [...traderRiskLevels, null] },
    },
};

export const expertTraderPageSchema = {
    type: 'object' as const,
    required: ['data', 'pagination'],
    properties: {
        data: { type: 'array' as const, items: expertTraderSchema },
        pagination: {
            type: 'object' as const,
            required: ['page', 'limit', 'total', 'totalPages', 'hasNextPage', 'hasPreviousPage'],
            properties: { page: integer, limit: integer, total: integer, totalPages: integer, hasNextPage: boolean, hasPreviousPage: boolean },
        },
    },
};
