
import {
    ConflictException,
    Injectable,
    NotFoundException,
    OnModuleDestroy,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';

import type { Actor } from '../../../common/interfaces/actor.interface';
import { newRow, now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { AuditService } from '../../audit/services/audit.service';

import type {
    CreateMarketTickerDto,
    UpdateMarketTickerDto,
} from '../dto/market-ticker.dto';

import {
    MarketTickerCategory,
    toMarketCategory,
    type MarketTickerModel,
} from '../models/market-ticker.model';

@Injectable()
export class MarketTickersService implements OnModuleDestroy {
    constructor(
        private readonly db: DatabaseService,
        private readonly audit: AuditService,
    ) {}

    private timer?: NodeJS.Timeout;

    private simulationRunning = false;

    /**
     * Simulation settings.
     *
     * Base hourly growth: 0.75%
     * Additional growth per elapsed hour: 0.02%
     * Update interval: 60 seconds
     *
     * A $2,000 investment should generate approximately
     * $15 profit during its first hour.
     */
    private readonly tickSeconds = 60;
    private readonly baseHourlyGrowth = 0.0075;
    private readonly hourlyAcceleration = 0.0002;

    /**
     * Original market prices.
     */
    private readonly anchors = new Map<string, number>();

    /**
     * Simulation start time for each market.
     */
    private readonly startedAt = new Map<string, number>();

    /**
     * Start the market simulation.
     */
    startSimulation() {
        if (this.timer) return;

        void this.simulateTick().catch((error) => {
            console.error('Market simulation error:', error);
        });

        this.timer = setInterval(() => {
            void this.simulateTick().catch((error) => {
                console.error('Market simulation error:', error);
            });
        }, this.tickSeconds * 1000);

        this.timer.unref?.();
    }

    /**
     * Stop simulation when module is destroyed.
     */
    onModuleDestroy() {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = undefined;
        }
    }

    /**
     * Round market prices to 8 decimal places.
     */
    private roundPrice(price: number): number {
        return Math.round(price * 100000000) / 100000000;
    }

    /**
     * Calculate progressive market growth.
     *
     * Growth compounds over time.
     *
     * Hour 1: approximately 0.76%
     * Hour 2: approximately 1.55% cumulative
     * Hour 4: approximately 3.25% cumulative
     * Hour 8: approximately 7.4% cumulative
     *
     * Growth continues without a maximum price limit.
     */
    private calculateExpectedPrice(
        anchor: number,
        elapsedSeconds: number,
    ): number {
        const elapsedHours = Math.max(0, elapsedSeconds / 3600);

        /**
         * Progressive compound growth:
         *
         * The growth rate increases gradually with time.
         */
        const exponent =
            this.baseHourlyGrowth * elapsedHours +
            (this.hourlyAcceleration * elapsedHours * elapsedHours) / 2;

        const growthMultiplier = Math.exp(exponent);

        return this.roundPrice(anchor * growthMultiplier);
    }

    /**
     * Run one market simulation cycle.
     */
    private async simulateTick() {
        if (this.simulationRunning) return;

        this.simulationRunning = true;

        try {
            const rows = await this.db
                .c<MarketTickerModel>('market_tickers')
                .find({ isActive: true })
                .toArray();

            const currentTime = Date.now();

            for (const row of rows) {
                const currentPrice = row.price;

                if (
                    !Number.isFinite(currentPrice) ||
                    currentPrice <= 0
                ) {
                    continue;
                }

                /**
                 * Initialize simulation for a market.
                 */
                if (!this.anchors.has(row.category)) {
                    this.anchors.set(row.category, currentPrice);
                    this.startedAt.set(row.category, currentTime);
                }

                const anchor = this.anchors.get(row.category)!;
                const startTime = this.startedAt.get(row.category)!;

                const elapsedSeconds = Math.max(
                    0,
                    (currentTime - startTime) / 1000,
                );

                /**
                 * Calculate the expected price.
                 */
                const expectedPrice = this.calculateExpectedPrice(
                    anchor,
                    elapsedSeconds,
                );

                /**
                 * Never allow simulated prices to decrease.
                 */
                const nextPrice = Math.max(
                    currentPrice,
                    expectedPrice,
                );

                if (
                    !Number.isFinite(nextPrice) ||
                    nextPrice <= currentPrice
                ) {
                    continue;
                }

                const change = this.roundPrice(
                    nextPrice - currentPrice,
                );

                /**
                 * Persist the updated market price.
                 *
                 * The price condition protects against overwriting
                 * another update made after the market was read.
                 */
                await this.db
                    .c<MarketTickerModel>('market_tickers')
                    .updateOne(
                        {
                            _id: row._id,
                            price: currentPrice,
                            isActive: true,
                        },
                        {
                            $set: {
                                price: nextPrice,
                                change,
                                updatedAt: now(),
                                updatedBy: 'system:sim',
                            },
                        },
                    );
            }
        } finally {
            this.simulationRunning = false;
        }
    }

    /**
     * Get all active market prices.
     */
    async getMarketData() {
        const rows = await this.db
            .c<MarketTickerModel>('market_tickers')
            .find({ isActive: true })
            .sort({ category: 1 })
            .toArray();

        const prices: Record<string, number> = {};
        const changes: Record<string, number> = {};

        const ticker = rows.map((row) => {
            prices[row.category] = row.price;
            changes[row.category] = row.change;

            return {
                category: row.category,
                price: row.price,
                change: row.change,
                updatedAt: row.updatedAt ?? row.createdAt,
            };
        });

        return {
            prices,
            changes,
            ticker,
        };
    }

    /**
     * Get a market quote.
     */
    async getQuote(category: string) {
        const normalized = this.normalizeCategory(category);

        const row = await this.db
            .c<MarketTickerModel>('market_tickers')
            .findOne({
                category: normalized,
                isActive: true,
            });

        if (!row) {
            throw new NotFoundException(
                `No active market price for ${normalized}`,
            );
        }

        return {
            ticker: normalized,
            price: row.price,
            fetchedAt: row.updatedAt ?? row.createdAt ?? new Date(),
        };
    }

    /**
     * Get all markets.
     */
    async getAll() {
        return this.db
            .c<MarketTickerModel>('market_tickers')
            .find({})
            .sort({ category: 1 })
            .toArray();
    }

    /**
     * Get one market.
     */
    async getOne(id: string) {
        const item = await this.db
            .c<MarketTickerModel>('market_tickers')
            .findOne({ _id: id });

        if (!item) {
            throw new NotFoundException('Market category not found');
        }

        return item;
    }

    /**
     * Create market category.
     */
    async create(actor: Actor, input: CreateMarketTickerDto) {
        const existing = await this.db
            .c('market_tickers')
            .findOne({ category: input.category });

        if (existing) {
            throw new ConflictException(
                'This market category already exists',
            );
        }

        const record: MarketTickerModel = {
            ...newRow({
                ...input,
                isActive: input.isActive ?? true,
                updatedBy: actor.id,
            }),
            _id: randomUUID(),
        };

        await this.db
            .c<MarketTickerModel>('market_tickers')
            .insertOne(record);

        await this.audit.audit(
            actor,
            'market_tickers.create',
            record._id,
        );

        return record;
    }

    /**
     * Update market category.
     */
    async update(
        actor: Actor,
        id: string,
        input: UpdateMarketTickerDto,
    ) {
        const current = await this.getOne(id);

        if (
            input.category &&
            input.category !== current.category
        ) {
            const existing = await this.db
                .c('market_tickers')
                .findOne({ category: input.category });

            if (existing) {
                throw new ConflictException(
                    'This market category already exists',
                );
            }

            this.anchors.delete(current.category);
            this.startedAt.delete(current.category);
        }

        await this.db
            .c<MarketTickerModel>('market_tickers')
            .updateOne(
                { _id: id },
                {
                    $set: {
                        ...input,
                        updatedAt: now(),
                        updatedBy: actor.id,
                    },
                },
            );

        await this.audit.audit(
            actor,
            'market_tickers.update',
            id,
        );

        return this.getOne(id);
    }

    /**
     * Manually update market price.
     *
     * The new price becomes the starting point
     * for the next growth cycle.
     */
    async updatePrice(
        actor: Actor,
        categoryName: string,
        price: number,
    ) {
        const category = this.normalizeCategory(categoryName);

        if (!Number.isFinite(price) || price <= 0) {
            throw new ConflictException(
                'Price must be a valid positive number',
            );
        }

        const current = await this.db
            .c<MarketTickerModel>('market_tickers')
            .findOne({ category });

        if (!current) {
            throw new NotFoundException(
                'Market category not found',
            );
        }

        if (price < current.price) {
            throw new ConflictException(
                'Market price cannot be lower than the current price',
            );
        }

        const change = this.roundPrice(
            price - current.price,
        );

        const updatedAt = now();

        /**
         * Reset the growth schedule using the new admin price.
         */
        this.anchors.set(category, price);
        this.startedAt.set(category, Date.now());

        await this.db
            .c<MarketTickerModel>('market_tickers')
            .updateOne(
                { _id: current._id },
                {
                    $set: {
                        price,
                        change,
                        updatedAt,
                        updatedBy: actor.id,
                    },
                },
            );

        await this.audit.audit(
            actor,
            'market_tickers.price',
            current._id,
        );

        return {
            category,
            price,
            change,
            updatedAt,
        };
    }

    /**
     * Delete market category.
     */
    async delete(actor: Actor, id: string) {
        const current = await this.getOne(id);

        const result = await this.db
            .c<MarketTickerModel>('market_tickers')
            .deleteOne({ _id: id });

        if (!result.deletedCount) {
            throw new NotFoundException(
                'Market category not found',
            );
        }

        this.anchors.delete(current.category);
        this.startedAt.delete(current.category);

        await this.audit.audit(
            actor,
            'market_tickers.delete',
            id,
        );

        return {
            success: true,
            id,
        };
    }

    /**
     * Normalize market category.
     */
    private normalizeCategory(
        value: string,
    ): MarketTickerCategory {
        const category = toMarketCategory(value);

        if (!category) {
            throw new NotFoundException(
                'Unknown market category',
            );
        }

        return category;
    }
}
