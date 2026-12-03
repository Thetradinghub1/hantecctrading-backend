import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Actor } from '../../../common/interfaces/actor.interface';
import type { Row } from '../../../common/models/base.model';
import type { ClientSession } from 'mongodb';
import type { Model } from 'mongoose';
import type { Asset } from '../../../common/utils/money.util';
import { display, usdCents } from '../../../common/utils/money.util';
import { newRow, now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { MarketDataService, type MarketQuote } from '../../../infrastructure/market-data/market-data.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import { AuditService } from '../../audit/services/audit.service';
import { InvestmentSchema, InvestmentStatus, type InvestmentModel } from '../../investments/models/investment.model';
import type { InvestmentPlanModel } from '../../investment-plans/models/investment-plan.model';
import { toMarketCategory } from '../../market-tickers/models/market-ticker.model';
import { planReferenceKey } from '../../investment-plans/utils/plan-reference.util';
import { WalletsService } from '../../wallets/services/wallets.service';

type AllocationRequest = { targetId: string; asset: Asset; amount: string };
type FundingPart = { asset: Asset; units: bigint };

@Injectable()
export class AllocationsService {
    private readonly investments: Model<InvestmentModel>;

    constructor(private readonly db: DatabaseService, private readonly records: RecordsService, private readonly marketData: MarketDataService, private readonly walletService: WalletsService, private readonly auditService: AuditService) {
        this.investments = db.mongoose.model('Investment', InvestmentSchema);
    }

    /** Wallets that funded a position. Older records have no `funding` and used a single wallet. */
    private fundingParts(record: Row, fallback: FundingPart): FundingPart[] {
        const funding = record.funding as { asset: Asset; units: string }[] | undefined;
        return funding?.length
            ? funding.map(part => ({ asset: part.asset, units: BigInt(part.units) }))
            : [fallback];
    }

    /**
     * Releases the locked (invested) amount from every wallet that funded the position and, depending on
     * the caller, returns the principal to the same wallets and/or credits a USD payout to the USDT wallet
     * (the user never sees wallets: everything is one USD balance).
     */
    private async release(
        s: ClientSession, userId: string, parts: FundingPart[],
        opts: { returnPrincipal: boolean; payoutUnits?: bigint },
        operation: string, kind: string, ref: string,
    ) {
        const deltas = new Map<Asset, { available: bigint; invested: bigint }>();
        const slot = (asset: Asset) => {
            let d = deltas.get(asset);
            if (!d) deltas.set(asset, d = { available: 0n, invested: 0n });
            return d;
        };
        for (const part of parts) {
            const d = slot(part.asset);
            d.invested -= part.units;
            if (opts.returnPrincipal) d.available += part.units;
        }
        if (opts.payoutUnits && opts.payoutUnits > 0n) slot('USDT').available += opts.payoutUnits;
        for (const [asset, d] of deltas) {
            if (d.available === 0n && d.invested === 0n) continue;
            const abs = (v: bigint) => (v < 0n ? -v : v);
            await this.walletService.changeWallet(
                s, userId, asset, { available: d.available, invested: d.invested },
                `${operation}:${asset}`, kind, ref, abs(d.invested) > abs(d.available) ? abs(d.invested) : abs(d.available),
            );
        }
    }

    async allocation(a: Actor, name: 'investments' | 'copies', p: AllocationRequest, forUserId?: string) {
        if (forUserId !== undefined && a.role !== 'admin') {
            throw new ForbiddenException('Administrator required');
        }
        const userId = forUserId ?? a.id;
        const allocationAsset: Asset = name === 'copies' ? 'USDT' : p.asset;
        const n = this.walletService.money(p.amount, allocationAsset);
        let targetId = p.targetId;
        let quote: MarketQuote | undefined;
        let amountUSD: number | undefined;
        if (name === 'investments') {
            const plans = await this.db.c<InvestmentPlanModel>('plans').find({ isActive: true }).toArray();
            const exactPlan = plans.find(candidate => candidate._id === targetId);
            const matchingPlans = exactPlan
                ? [exactPlan]
                : plans.filter(candidate => planReferenceKey(candidate.name) === planReferenceKey(targetId));
            if (matchingPlans.length > 1) throw new ConflictException('Plan alias is ambiguous; use the plan ID');
            const plan = matchingPlans[0];
            if (!plan) throw new NotFoundException('Investment plan not found');
            targetId = plan._id;
            const usd = usdCents(n, p.asset);
            amountUSD = Number(usd) / 100;
            if (amountUSD < plan.minAmountUSD || amountUSD > plan.maxAmountUSD)
                throw new BadRequestException('Amount is outside plan limits');
            quote = await this.marketData.quote(plan.ticker);
        }
        return this.db.tx(async (s) => {
            if (forUserId !== undefined) {
                await this.records.get('users', userId, { status: 'active' }, s);
            }
            const target = await this.records.get(name === 'investments' ? 'plans' : 'traders', targetId, name === 'investments' ? { isActive: true } : { active: true }, s);
            if (name === 'investments') {
                const usd = usdCents(n, p.asset);
                amountUSD = Number(usd) / 100;
                if (amountUSD < target.minAmountUSD || amountUSD > target.maxAmountUSD)
                    throw new BadRequestException('Amount is outside plan limits');
                if (!quote || toMarketCategory(target.ticker) !== quote.ticker)
                    throw new ConflictException('Plan ticker changed while opening investment; retry the request');
                if (!Number.isFinite(target.roiPercent) || target.roiPercent < 0 || target.roiPercent > 10000)
                    throw new BadRequestException('Investment plan has an invalid ROI');
                if (!Number.isFinite(target.durationDays) || target.durationDays < 1)
                    throw new BadRequestException('Investment plan has an invalid duration');
                if (target.side !== 'BUY' && target.side !== 'SELL')
                    throw new BadRequestException('Investment plan has an invalid trade side');
            }
            if (name === 'copies') {
                // Copy trades draw on the shared USD balance (1 USDT = 1 USD), spread across the user's wallets.
                const funding = await this.walletService.planFunding(s, userId, 'USDT', usdCents(n, 'USDT'));
                const row = newRow({
                    userId,
                    targetId,
                    targetName: target.name,
                    targetSnapshot: target,
                    asset: 'USDT',
                    amount: display(n, 'USDT'),
                    amountUSD: display(n, 'USDT'),
                    status: 'active',
                    mode: 'simulation',
                    funding: funding.map(part => ({ asset: part.asset, units: part.units.toString() })),
                });
                for (const part of funding) {
                    await this.walletService.changeWallet(
                        s, userId, part.asset,
                        { available: -part.units, invested: part.units },
                        `${name}:${row._id}:open:${part.asset}`, 'demo_allocation', row._id, part.units,
                    );
                }
                await this.db.c(name).insertOne(row, { session: s });
                return row;
            }
            if (!quote || amountUSD === undefined)
                throw new ConflictException('Unable to determine investment quote and amount');
            const openedAt = now();
            // Investments draw on the shared USD balance, spread across the user's wallets.
            const funding = await this.walletService.planFunding(s, userId, 'USDT', BigInt(Math.round(amountUSD * 100)));
            const investment = new this.investments({
                userId,
                planId: targetId,
                planName: target.name,
                roiPercent: target.roiPercent,
                durationDays: target.durationDays,
                category: quote.ticker,
                side: target.side,
                amountUSD,
                entryPrice: quote.price,
                units: amountUSD / quote.price,
                openedAt,
                maturityDate: new Date(openedAt.getTime() + target.durationDays * 86400000),
                targetPayoutUSD: Math.round(amountUSD * (1 + target.roiPercent / 100) * 100) / 100,
                status: InvestmentStatus.ACTIVE,
                funding: funding.map(part => ({ asset: part.asset, units: part.units.toString() })),
            });
            for (const part of funding) {
                await this.walletService.changeWallet(
                    s, userId, part.asset, { available: -part.units, invested: part.units },
                    `investments:${investment._id}:open:${part.asset}`, 'demo_allocation', investment._id, part.units,
                );
            }
            await investment.save({ session: s });
            if (forUserId !== undefined) {
                await this.auditService.audit(a, 'investments.open', investment._id, s);
            }
            return investment.toObject();
        });
    }

    async deleteInvestment(a: Actor, id: string) {
        if (a.role !== 'admin') throw new ForbiddenException('Administrator required');
        return this.db.tx(async (s) => {
            const investment = await this.records.get<InvestmentModel>('investments', id, {}, s);
            if (investment.status === InvestmentStatus.ACTIVE) {
                const principal = this.walletService.money(Number(investment.amountUSD).toFixed(2), 'USDT');
                // Deleting an open position releases its locked principal without applying P/L.
                await this.release(
                    s, investment.userId,
                    this.fundingParts(investment, { asset: 'USDT', units: principal }),
                    { returnPrincipal: true },
                    `investments:${id}:delete`, 'investment_admin_delete_return', id,
                );
            }
            const result = await this.db.c<InvestmentModel>('investments').deleteOne({ _id: id }, { session: s });
            if (!result.deletedCount) throw new NotFoundException('Investment not found');
            await this.auditService.audit(a, 'investments.delete', id, s);
            return { deleted: true, id };
        });
    }

    async close(a: Actor, name: 'investments' | 'copies', id: string) {
        if (name === 'investments' && a.role !== 'admin')
            throw new ForbiddenException('Admin closes investment');
        const filter = a.role === 'admin' ? {} : { userId: a.id };
        const current = await this.records.get(name, id, filter);
        const exitQuote = name === 'investments'
            ? await this.marketData.quote(current.category)
            : undefined;
        return this.db.tx(async (s) => {
            const r = await this.records.get(name, id, filter, s);
            if (r.status !== 'active')
                throw new ConflictException('Already closed');
            const asset = name === 'investments' ? 'USDT' : r.asset;
            const n = name === 'investments'
                ? this.walletService.money(Number(r.amountUSD).toFixed(2), asset)
                : this.walletService.money(r.amount, asset);
            const closedAt = now();
            const realizedPnlUSD = name === 'investments'
                ? Math.round((exitQuote!.price - r.entryPrice) * r.units * (r.side === 'SELL' ? -1 : 1) * 100) / 100
                : 0;
            // The principal was moved from available to invested when the position opened.
            // On close, release that principal and settle the realized P/L into available.
            // A fully-funded position cannot lose more than its principal.
            const settledPnlUSD = name === 'investments'
                ? Math.max(-Number(r.amountUSD), realizedPnlUSD)
                : 0;
            const payoutUSD = name === 'investments'
                ? Math.max(0, Math.round((Number(r.amountUSD) + settledPnlUSD) * 100) / 100)
                : undefined;
            const payoutUnits = name === 'investments'
                ? (payoutUSD! > 0 ? this.walletService.money(payoutUSD!.toFixed(2), asset) : 0n)
                : n;
            const changes = name === 'investments'
                ? {
                    status: InvestmentStatus.CLOSED,
                    exitPrice: exitQuote?.price,
                    realizedPnlUSD: settledPnlUSD,
                    settledAt: closedAt,
                    updatedAt: closedAt,
                }
                : { status: 'closed', closedAt };
            await this.db.c(name).updateOne({ _id: id }, { $set: changes }, { session: s });
            const parts = this.fundingParts(r, { asset: asset as Asset, units: n });
            await this.release(
                s, r.userId, parts,
                name === 'investments'
                    // Principal is released from wherever it was locked; the settled payout (principal +/- P/L) goes to the balance.
                    ? { returnPrincipal: false, payoutUnits }
                    : { returnPrincipal: true },
                `${name}:${id}:close`,
                name === 'investments'
                    ? settledPnlUSD > 0 ? 'investment_profit_settlement' : settledPnlUSD < 0 ? 'investment_loss_settlement' : 'demo_allocation_return'
                    : 'demo_allocation_return',
                id,
            );
            if (a.role === 'admin')
                await this.auditService.audit(a, name + '.close', id, s);
            return { ...r, ...changes };
        });
    }
}
