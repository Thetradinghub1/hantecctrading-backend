import { MarketTickerCategory } from '../models/market-ticker.model';

export type CreateMarketTickerDto = {
    category: MarketTickerCategory;
    price: number;
    change: number;
    isActive?: boolean;
};
export type UpdateMarketTickerDto = Partial<CreateMarketTickerDto>;

export function validateCreateMarketTicker(input: unknown): CreateMarketTickerDto {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('A market category object is required');
    const value = input as Record<string, unknown>;
    if (!Object.values(MarketTickerCategory).includes(value.category as MarketTickerCategory)) throw new Error(`category must be one of: ${Object.values(MarketTickerCategory).join(', ')}`);
    if (typeof value.price !== 'number' || !Number.isFinite(value.price) || value.price <= 0) throw new Error('price must be a number greater than zero');
    if (typeof value.change !== 'number' || !Number.isFinite(value.change)) throw new Error('change must be a finite number');
    if (value.isActive !== undefined && typeof value.isActive !== 'boolean') throw new Error('isActive must be a boolean');
    return { category: value.category as MarketTickerCategory, price: value.price, change: value.change, isActive: value.isActive === undefined ? true : value.isActive };
}

export function validateUpdateMarketTicker(input: unknown): UpdateMarketTickerDto {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('A market category update object is required');
    const value = input as Record<string, unknown>;
    const result: UpdateMarketTickerDto = {};
    if (value.category !== undefined) {
        if (!Object.values(MarketTickerCategory).includes(value.category as MarketTickerCategory)) throw new Error(`category must be one of: ${Object.values(MarketTickerCategory).join(', ')}`);
        result.category = value.category as MarketTickerCategory;
    }
    if (value.price !== undefined) {
        if (typeof value.price !== 'number' || !Number.isFinite(value.price) || value.price <= 0) throw new Error('price must be a number greater than zero');
        result.price = value.price;
    }
    if (value.change !== undefined) {
        if (typeof value.change !== 'number' || !Number.isFinite(value.change)) throw new Error('change must be a finite number');
        result.change = value.change;
    }
    if (value.isActive !== undefined) {
        if (typeof value.isActive !== 'boolean') throw new Error('isActive must be a boolean');
        result.isActive = value.isActive;
    }
    if (!Object.keys(result).length) throw new Error('At least one field must be supplied');
    return result;
}
