import assert from 'node:assert/strict';
import test from 'node:test';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { InvestmentsService } from '../src/modules/investments/services/investments.service';
import { InvestmentStatus, type InvestmentModel } from '../src/modules/investments/models/investment.model';

function serviceWithQuoteFailure(error: Error): InvestmentsService {
    const db = {
        c: () => ({
            find: () => ({ toArray: async () => [] }),
        }),
    };
    const marketData = {
        quote: async () => { throw error; },
    };
    return Object.assign(Object.create(InvestmentsService.prototype), { db, marketData }) as InvestmentsService;
}

const investment: InvestmentModel = {
    _id: 'investment-1',
    userId: 'user-1',
    planId: 'plan-1',
    planName: 'Demo plan',
    roiPercent: 10,
    durationDays: 7,
    symbol: 'XAU/USD',
    side: 'BUY',
    amountUSD: 100,
    entryPrice: 2000,
    units: 0.05,
    openedAt: new Date('2026-01-01T00:00:00.000Z'),
    maturityDate: new Date('2026-01-08T00:00:00.000Z'),
    targetPayoutUSD: 110,
    status: InvestmentStatus.ACTIVE,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

test('dashboard responses retain investments when live quotes are temporarily unavailable', async () => {
    const service = serviceWithQuoteFailure(new ServiceUnavailableException('Quote provider unavailable'));

    const result = await service.toResponse(investment, true);

    assert.equal(result.currentMarketPrice, null);
    assert.equal(result.priceUpdatedAt, null);
    assert.equal(result.floatingProfit, null);
    assert.equal(result.floatingProfitPercent, null);
    assert.equal(result.netProfit, null);
});

test('unavailable quotes still fail outside dashboard responses and invalid quote errors are not hidden', async () => {
    const unavailable = new ServiceUnavailableException('Quote provider unavailable');
    await assert.rejects(serviceWithQuoteFailure(unavailable).toResponse(investment), error => error === unavailable);

    const invalidQuote = new BadRequestException('Invalid ticker');
    await assert.rejects(serviceWithQuoteFailure(invalidQuote).toResponse(investment, true), error => error === invalidQuote);
});
