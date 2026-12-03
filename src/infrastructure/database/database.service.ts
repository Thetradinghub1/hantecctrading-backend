import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ClientSession, Db, Document, Filter, MongoClient } from 'mongodb';
import { randomUUID } from 'node:crypto';
import { Mongoose } from 'mongoose';
import type { Row } from '../../common/models/base.model';
import { pagination } from '../../common/pagination/pagination.util';
import { config } from '../../config/config';
import { MarketTickerCategory, toMarketCategory } from '../../modules/market-tickers/models/market-ticker.model';
@Injectable()
export class DatabaseService implements OnModuleDestroy {
    client = new MongoClient(config().mongo, { maxPoolSize: 8, serverSelectionTimeoutMS: 8000 });
    db: Db = this.client.db(config().db);
    private readonly mongooseRoot = new Mongoose().createConnection();
    readonly mongoose = this.mongooseRoot.useDb(this.db.databaseName);
    private ready?: Promise<void>;
    c<T extends Row = Row>(name: string) { return this.db.collection<T>(name); }
    init() {
        return this.ready ??= (async () => {
            await this.client.connect();
            const indexes: [string, Document, any][] = [
                ['password_resets', { expiresAt: 1 }, { expireAfterSeconds: 0 }],
                ['password_resets', { userId: 1 }, {}],
                ['users', { email: 1 }, { unique: true }],
                ['users', { phraseKey: 1 }, { unique: true, sparse: true }],
                ['wallets', { userId: 1, asset: 1 }, { unique: true }],
                ['sessions', { expiresAt: 1 }, { expireAfterSeconds: 0 }],
                ['sessions', { userId: 1 }, {}],
                ['deposits', { demoReference: 1 }, { unique: true, partialFilterExpression: { demoReference: { $type: 'string' } } }],
                ['addresses', { asset: 1 }, { unique: true }],
                ['followers', { userId: 1, traderId: 1 }, { unique: true }],
                ['transactions', { operation: 1 }, { unique: true }],
                ['plans', { isActive: 1, createdAt: -1 }, {}],
                ['market_tickers', { category: 1 }, { unique: true }],
                ['traders', { active: 1, createdAt: -1 }, {}],
                ['audit', { createdAt: -1 }, {}],
            ];
            indexes.push(
                ['users', { recoveryPhrase: 1 }, { unique: true, sparse: true }],
                ['investments', { planId: 1 }, {}],
                ['investments', { userId: 1, status: 1 }, {}],
                ['investments', { status: 1, maturityDate: 1 }, {}],
                ['copies', { targetId: 1, status: 1, userId: 1 }, {}],
                ['cards', { userId: 1, createdAt: 1 }, {}],
            );
            for (const col of ['deposits', 'withdrawals', 'investments', 'copies', 'transactions']) {
                indexes.push([col, { userId: 1, createdAt: -1, _id: -1 }, {}], [col, { status: 1, createdAt: -1 }, {}]);
            }
            await Promise.all(indexes.map(([n, k, o]) => this.c(n).createIndex(k, o)));
            // Seed all five investment-plan market categories in the requested
            // 3,000–3,900 range, with decimals. Existing prices outside that range are reseeded
            // once; prices already in range (including admin edits) are preserved
            const seedPrices: Record<MarketTickerCategory, number> = {
                [MarketTickerCategory.FOREX]: 3214.37,
                [MarketTickerCategory.XAUUSD]: 3487.62,
                [MarketTickerCategory.BTCUSD]: 3485.31,
                [MarketTickerCategory.ELITE_1]: 3891.45,
                [MarketTickerCategory.COMMODITIES]: 3712.83,
            };
            for (const category of Object.values(MarketTickerCategory)) {
                const existing = await this.c('market_tickers').findOne({ category });
                const now = new Date();
                if (!existing) {
                    await this.c('market_tickers').insertOne({
                        _id: randomUUID(), category, price: seedPrices[category], change: 0,
                        isActive: true, updatedBy: 'system:seed', createdAt: now, updatedAt: now,
                    } as Row);
                } else if (
                    typeof existing.price !== 'number' || existing.price < 3000 || existing.price > 3900
                    // Whole-number prices left by an earlier seed are replaced with decimal ones;
                    // prices edited by an admin (updatedBy is a user id) are never touched.
                    || (Number.isInteger(existing.price) && String(existing.updatedBy ?? '').startsWith('system:'))
                ) {
                    await this.c('market_tickers').updateOne(
                        { category },
                        { $set: { price: seedPrices[category], change: 0, isActive: true, updatedBy: 'system:reseed', updatedAt: now } },
                    );
                }
            }
            // Seed the four demo expert-trader profiles during application startup.
            // This is idempotent: existing profile values are preserved, while missing
            // display fields are filled in. No fake follower records are created.
            const expertTraderSeeds = [
                {
                    name: 'Carol Ace', specialization: 'Multi-asset',
                    description: 'A multi-asset trader focused on trend direction, disciplined entries, and measured position sizing.',
                    percentageChange: 22.5, winRate: 71, risk: 'low',
                    tradeStyle: 'Trend following',
                },
                {
                    name: 'Alice Pro', specialization: 'Crypto',
                    description: 'A crypto specialist focused on momentum setups and shorter-term market moves.',
                    percentageChange: 20.3, winRate: 68, risk: 'high',
                    tradeStyle: 'Momentum trading',
                },
                {
                    name: 'Bob Master', specialization: 'Forex',
                    description: 'A forex trader focused on swing opportunities and multi-session technical setups.',
                    percentageChange: 18.7, winRate: 74, risk: 'medium',
                    tradeStyle: 'Swing trading',
                },
                {
                    name: 'David Quant', specialization: 'Stocks',
                    description: 'An equities trader using quantitative signals and diversified exposure.',
                    percentageChange: 16.1, winRate: 65, risk: 'medium',
                    tradeStyle: 'Quantitative',
                },
            ];
            for (const seed of expertTraderSeeds) {
                const existing = await this.c('traders').findOne({
                    name: seed.name,
                });
                const now = new Date();
                if (!existing) {
                    await this.c('traders').insertOne({
                        ...seed,
                        _id: randomUUID(),
                        active: true,
                        mode: 'simulation',
                        updatedBy: 'system:seed',
                        createdAt: now,
                        updatedAt: now,
                    } as Row);
                } else {
                    const missingFields: Record<string, unknown> = {};
                    for (const [key, value] of Object.entries(seed)) {
                        if (existing[key] === undefined || existing[key] === null) {
                            missingFields[key] = value;
                        }
                        // jojij?
                    }
                    if (existing.active === undefined) missingFields.active = true;
                    if (existing.mode === undefined) missingFields.mode = 'simulation';
                    if (Object.keys(missingFields).length > 0) {
                        await this.c('traders').updateOne(
                            { _id: existing._id },
                            { $set: { ...missingFields, updatedAt: now } },
                        );
                    }
                }
            }
            // Seed the five default investment plans. Idempotent: a plan is only inserted when no
            // plan with that name exists, so admin edits (and deletions of other plans) are never overwritten.
            const planSeeds = [
                { name: 'Bronze', roiPercent: 12, durationDays: 7, minAmountUSD: 1000, maxAmountUSD: 4999, assets: ['Stocks', 'Forex'], ticker: MarketTickerCategory.FOREX },
                { name: 'ELITE 1', roiPercent: 10.5, durationDays: 7, minAmountUSD: 0, maxAmountUSD: 100000, assets: ['XAUUSD'], ticker: MarketTickerCategory.XAUUSD },
                { name: 'Gold', roiPercent: 28.25, durationDays: 21, minAmountUSD: 25000, maxAmountUSD: 80000, assets: ['Crypto', 'Oil', 'Gold'], ticker: MarketTickerCategory.COMMODITIES },
                { name: 'Pro IV', roiPercent: 35, durationDays: 30, minAmountUSD: 100000, maxAmountUSD: 500000, assets: ['Diversified Portfolio'], ticker: MarketTickerCategory.COMMODITIES },
                { name: 'Silver', roiPercent: 15.25, durationDays: 5, minAmountUSD: 0, maxAmountUSD: 12000, assets: ['BTCUSD', 'ETHUSD', 'GBPUSD'], ticker: MarketTickerCategory.BTCUSD },
            ];
            
            
            
            for (const plan of planSeeds) {
                if (await this.c('plans').findOne({ name: plan.name })) continue;
                const now = new Date();
                await this.c('plans').insertOne({
                    ...plan, _id: randomUUID(), side: 'BUY', isActive: true,
                    updatedBy: 'system:seed', createdAt: now, updatedAt: now,
                } as Row);
            }
            // Remove the old symbol property from records created by the first ticker model.
            await this.c('market_tickers').updateMany({}, { $unset: { symbol: '' } });
            // Plans created before market categories existed stored an instrument (e.g. 'EUR/USD') as the ticker.
            for (const plan of await this.c('plans').find({}, { projection: { ticker: 1 } }).toArray()) {
                const category = toMarketCategory(plan.ticker);
                if (category && category !== plan.ticker)
                    await this.c('plans').updateOne({ _id: plan._id }, { $set: { ticker: category, updatedAt: new Date() } });
            }
            this.mongooseRoot.setClient(this.client);
        })().catch(e => { this.ready = undefined; throw e; });
    }
    async tx<T>(fn: (s: ClientSession) => Promise<T>): Promise<T> {
        const s = this.client.startSession();
        try {
            return await s.withTransaction(() => fn(s));
        }
        finally {
            await s.endSession();
        }
    }
    async page<T extends Row = Row>(name: string, filter: Filter<Row>, page: number, projection?: Document) { const col = this.c<T>(name); const [data, total] = await Promise.all([col.find(filter as Filter<T>, { projection }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).toArray(), col.countDocuments(filter as Filter<T>)]); return { data, pagination: pagination(page, total) }; }
    async onModuleDestroy() { await this.client.close(); }
}
