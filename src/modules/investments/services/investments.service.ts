import { Injectable } from '@nestjs/common';
import type { Filter } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import type { Row } from '../../../common/models/base.model';
import { MarketDataService } from '../../../infrastructure/market-data/market-data.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import { AllocationsService } from '../../allocations/services/allocations.service';
import { publicPlanId } from '../../investment-plans/utils/plan-reference.util';
import type { CreateAdminInvestmentDto, CreateInvestmentDto } from '../dto/create-investment.dto';
import type { InvestmentModel } from '../models/investment.model';

@Injectable()
export class InvestmentsService {
    constructor(private readonly records: RecordsService, private readonly allocationService: AllocationsService, private readonly marketData: MarketDataService) { }
    async list(a: Actor, page: number, status?: string, search?: string, admin = false) {
        const result = await this.records.list<InvestmentModel>(a, 'investments', page, status, search, admin);
        return { ...result, data: await Promise.all(result.data.map(investment => this.toResponse(investment))) };
    }
    async get(id: string, filter: Filter<Row> = {}) {
        return this.toResponse(await this.records.get<InvestmentModel>('investments', id, filter));
    }
    async allocation(a: Actor, p: CreateInvestmentDto) {
        const result = await this.allocationService.allocation(a, 'investments', {
            targetId: p.planId,
            asset: 'USDT',
            amount: p.amount.toFixed(2),
        });
        return this.toResponse(await this.records.get<InvestmentModel>('investments', result._id, { userId: a.id }));
    }
    async openForUser(a: Actor, p: CreateAdminInvestmentDto) {
        const result = await this.allocationService.allocation(a, 'investments', {
            targetId: p.planId,
            asset: 'USDT',
            amount: p.amount.toFixed(2),
        }, p.userId);
        return this.toResponse(await this.records.get<InvestmentModel>('investments', result._id, { userId: p.userId }));
    }
    async delete(a: Actor, id: string) {
        return this.allocationService.deleteInvestment(a, id);
    }

    async close(a: Actor, id: string) {
        await this.allocationService.close(a, 'investments', id);
        const closedInvestment = await this.records.get<InvestmentModel>('investments', id);
        return this.toResponse(closedInvestment);
    }

    async toResponse(investment: InvestmentModel) {
        let quote: { price: number; fetchedAt: Date | string };
        if (investment.exitPrice !== undefined) {
            quote = { price: investment.exitPrice, fetchedAt: investment.settledAt ?? investment.updatedAt ?? investment.openedAt };
        } else {
            try {
                quote = await this.marketData.quote(investment.category);
            } catch {
                // Unknown or inactive category: fall back to the entry price instead of failing the whole dashboard.
                quote = { price: investment.entryPrice, fetchedAt: investment.updatedAt ?? investment.openedAt };
            }
        }
        const profit = this.floatingProfit(investment, quote.price);
        return {
            ...investment,
            side: investment.side,
            ticker: investment.category,
            currentMarketPrice: quote.price,
            priceUpdatedAt: quote.fetchedAt,
            ...profit,
            id: investment._id,
            planId: publicPlanId({ _id: investment.planId, name: investment.planName }),
            amount: investment.amountUSD,
            roi: investment.roiPercent,
            startDate: investment.openedAt,
            endDate: investment.maturityDate,
            maturityTarget: investment.targetPayoutUSD,
            netProfit: investment.realizedPnlUSD ?? profit.floatingProfit,
            initialPrice: investment.entryPrice,
            assets: investment.category,
            benchmark: investment.category,
            marketSymbol: investment.category,
        };
    }

    // Floating P/L is never stored: it is derived from the entry price saved when the
    // position was opened and the latest quote from Twelve Data.
    //   move%  = (current - entry) / entry          (inverted for SELL positions)
    //   profit = position size in USD x move%
    private floatingProfit(investment: InvestmentModel, currentPrice: number) {
        const entry = Number(investment.entryPrice);
        const units = Number(investment.units);
        if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(currentPrice) || !Number.isFinite(units)) {
            return { floatingProfit: null, floatingProfitPercent: null };
        }
        const direction = investment.side === 'SELL' ? -1 : 1;
        const fraction = ((currentPrice - entry) / entry) * direction;
        return {
            floatingProfit: Math.round(units * (currentPrice - entry) * direction * 100) / 100,
            floatingProfitPercent: Math.round(fraction * 10000) / 100,
        };
    }
}