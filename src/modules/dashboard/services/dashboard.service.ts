import { Injectable, NotFoundException } from '@nestjs/common';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { assets, type Asset, units, usdCents } from '../../../common/utils/money.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import type { DepositAddressModel } from '../../deposit-addresses/models/deposit-address.model';
import type { DepositModel } from '../../deposits/models/deposit.model';
import { InvestmentStatus, type InvestmentModel } from '../../investments/models/investment.model';
import { InvestmentsService } from '../../investments/services/investments.service';
import { publicPlanId } from '../../investment-plans/utils/plan-reference.util';
import type { InvestmentPlanModel } from '../../investment-plans/models/investment-plan.model';
import type { UserModel } from '../../users/models/user.model';
import type { WalletModel } from '../../wallets/models/wallet.model';
import { MarketDataService } from '../../../infrastructure/market-data/market-data.service';
import type { WithdrawalModel } from '../../withdrawals/models/withdrawal.model';
import { WalletsService } from '../../wallets/services/wallets.service';

const walletNames: Record<Asset, string> = { BTC: 'Bitcoin', ETH: 'Ethereum', USDT: 'USDT' };
const walletNetworks: Record<Asset, string> = { BTC: 'BTC', ETH: 'ERC20', USDT: 'TRC20' };

function cents(value: string | number): bigint {
    const [whole, fraction = ''] = String(value).split('.');
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
}

// For decimal strings such as deposit/withdrawal amounts. Returns 0 for zero or invalid values instead of throwing.
function usdAmount(amount: string, asset: typeof assets[number]): number {
    try {
        return Number(usdCents(units(amount, asset), asset)) / 100;
    } catch {
        return 0;
    }
}

// For wallet balances, which are stored as atomic-unit integer strings (e.g. "500000" = 0.5 USDT).
function atomicToUsdCents(atomic: string, asset: Asset): bigint {
    return usdCents(BigInt(atomic), asset);
}

const centsToUsd = (value: bigint): number => Number(value) / 100;

@Injectable()
export class DashboardService {
    constructor(
        private readonly db: DatabaseService,
        private readonly walletService: WalletsService,
        private readonly investmentsService: InvestmentsService,
        private readonly marketData: MarketDataService,
    ) { }

    async investmentSummary(a: Actor) {
        const [active, walletRows] = await Promise.all([
            this.db.c<InvestmentModel>('investments')
                .find({ userId: a.id, status: InvestmentStatus.ACTIVE })
                .toArray(),
            this.db.c<WalletModel>('wallets').find({ userId: a.id }).toArray(),
        ]);
        const availableCents = walletRows.reduce(
            (sum, wallet) => sum + atomicToUsdCents(wallet.available, wallet.asset), 0n);
        const availableUsd = centsToUsd(availableCents);
        const results = await Promise.allSettled(active.map(investment =>
            this.investmentsService.toResponse(investment)));
        const successful = results
            .filter((result): result is PromiseFulfilledResult<Awaited<ReturnType<InvestmentsService['toResponse']>>> => result.status === 'fulfilled')
            .map(result => result.value);
        const hasIncompleteQuotes = successful.length !== active.length ||
            successful.some(investment => typeof investment.floatingProfit !== 'number');
        const totalInvested = Math.round(active.reduce((sum, investment) => sum + investment.amountUSD, 0) * 100) / 100;
        const totalFloatingProfit = hasIncompleteQuotes ? null : Math.round(
            successful.reduce((sum, investment) => sum + Number(investment.floatingProfit), 0) * 100,
        ) / 100;

        return {
            currency: 'USD',
            totalInvested,
            totalFloatingProfit,
            // Equity = free cash + money invested in open positions + floating P/L.
            equity: totalFloatingProfit === null
                ? null
                : Math.round((availableUsd + totalInvested + totalFloatingProfit) * 100) / 100,
            activeInvestments: active.length,
            quotesComplete: !hasIncompleteQuotes,
        };
    }


    /** One authenticated-user payload for the complete dashboard screen. */
    async allDashboardData(a: Actor) {
        const [base, walletRows, pendingDeposits, pendingWithdrawals, marketSnapshot] = await Promise.all([
            this.dashboardData(a),
            this.db.c<WalletModel>('wallets').find({ userId: a.id }).toArray(),
            this.db.c<DepositModel>('deposits').find({ userId: a.id, status: 'pending' }).toArray(),
            this.db.c<WithdrawalModel>('withdrawals').find({ userId: a.id, status: 'pending' }).toArray(),
            this.marketData.marketPrices().then(data => ({ available: true as const, data })).catch(() => ({ available: false as const, data: null })),
        ]);

        const walletTotals = walletRows.reduce((totals, wallet) => {
            totals.available += atomicToUsdCents(wallet.available, wallet.asset);
            totals.reserved += atomicToUsdCents(wallet.reserved, wallet.asset);
            totals.invested += atomicToUsdCents(wallet.invested, wallet.asset);
            return totals;
        }, { available: 0n, reserved: 0n, invested: 0n });
        const roundUsd = (value: number) => Math.round(value * 100) / 100;
        const totalBalance = centsToUsd(walletTotals.available + walletTotals.reserved + walletTotals.invested);
        const totalFloatingProfit = base.totalFloatingProfit;
        // Equity = free cash + amount invested in open positions + floating profit/loss
        // (the live value of the whole account). Funds reserved for pending withdrawals are excluded.
        const availableUsd = centsToUsd(walletTotals.available);
        const equity = totalFloatingProfit === null
            ? null
            : roundUsd(availableUsd + base.totalInvested + totalFloatingProfit);
        // Free margin = what can still be opened as new positions: free cash plus floating P/L
        // (a floating loss eats into it, a floating gain adds to it). Funds reserved for pending
        // withdrawals are excluded, and open position capital is already "used margin".
        // Never below zero. If live quotes are incomplete, fall back to free cash.
        const freeMargin = totalFloatingProfit === null
            ? availableUsd
            : Math.max(0, roundUsd(availableUsd + totalFloatingProfit));
        const pendingDepositAmount = roundUsd(pendingDeposits.reduce((sum, deposit) =>
            sum + Number(deposit.amountUSD ?? usdAmount(deposit.amount, deposit.asset)), 0));
        const pendingWithdrawalAmount = roundUsd(pendingWithdrawals.reduce((sum, withdrawal) =>
            sum + Number(withdrawal.amountUSD ?? usdAmount(withdrawal.amount, withdrawal.asset)), 0));

        // Recent activity is built from the real deposit and withdrawal requests only, so each one
        // appears once, in USD, with its true status (pending, approved or rejected). Internal wallet
        // ledger rows (reservations, releases, wallet credits) are bookkeeping and are not listed here.
        const recentActivity = base.transactions
            .filter((transaction: any) => transaction.status !== 'draft')
            .map((transaction: any) => ({
                id: transaction.id,
                type: transaction.type,
                asset: transaction.cryptoType,
                amountUSD: transaction.amount,
                amount: transaction.amount,
                status: transaction.status,
                createdAt: transaction.createdAt,
                reference: transaction.id,
            }))
            .slice(0, 20);
        return {
            mode: 'simulation' as const,
            currency: 'USD' as const,
            user: base.user,
            account: {
                totalBalance,
                availableBalance: centsToUsd(walletTotals.available),
                reservedBalance: centsToUsd(walletTotals.reserved),
                investedBalance: centsToUsd(walletTotals.invested),
                totalInvested: base.totalInvested,
                activeInvestmentsAmountUSD: base.totalInvested,
                totalFloatingProfit,
                equity,
                freeMargin,
                activePositionCount: base.activePositionCount,
                closedPositionCount: base.investments.filter((investment: any) => investment.status === 'closed').length,
                quotesComplete: base.investmentSummary.quotesComplete,
            },
            investmentSummary: base.investmentSummary,
            activeInvestments: base.investments.filter((investment: any) => investment.status === 'active'),
            closedInvestments: base.investments.filter((investment: any) => investment.status === 'closed'),
            marketSnapshot,
            pending: {
                deposits: { amountUSD: pendingDepositAmount, count: pendingDeposits.length },
                withdrawals: { amountUSD: pendingWithdrawalAmount, count: pendingWithdrawals.length },
            },
            recentActivity,
            plans: base.plans,
            depositAddresses: base.adminWallets,
        };
    }

    async dashboard(a: Actor) {
        const [wallets, activeInvestments, closedInvestments, pendingDeposits, pendingWithdrawals, recent, investmentSummary] = await Promise.all([
            this.walletService.walletList(a),
            this.db.c<InvestmentModel>('investments').countDocuments({ userId: a.id, status: InvestmentStatus.ACTIVE }),
            this.db.c('investments').countDocuments({ userId: a.id, status: 'closed' }),
            this.db.c('deposits').countDocuments({ userId: a.id, status: 'pending' }),
            this.db.c('withdrawals').countDocuments({ userId: a.id, status: 'pending' }),
            this.db.page('transactions', { userId: a.id }, 1),
            this.investmentSummary(a),
        ]);
        return { mode: 'simulation', wallets, activeInvestments, closedInvestments, pendingDeposits, pendingWithdrawals, recentTransactions: recent.data, investmentSummary };
    }

    async dashboardData(a: Actor) {
        const [user, investments, plans, addresses, deposits, withdrawals, wallets] = await Promise.all([
            this.db.c<UserModel>('users').findOne({ _id: a.id }, { projection: { passwordHash: 0, phraseKey: 0, recoveryPhrase: 0, challengeDigests: 0, challengeId: 0, challengePositions: 0, challengeExpires: 0, challengeAttempts: 0, card: 0 } }),
            this.db.c<InvestmentModel>('investments').find({ userId: a.id }).sort({ createdAt: -1 }).toArray(),
            this.db.c<InvestmentPlanModel>('plans').find({ isActive: true }).sort({ createdAt: -1 }).toArray(),
            this.db.c<DepositAddressModel>('addresses').find({ active: true }).sort({ asset: 1 }).toArray(),
            this.db.c<DepositModel>('deposits').find({ userId: a.id }).sort({ createdAt: -1 }).limit(50).toArray(),
            this.db.c<WithdrawalModel>('withdrawals').find({ userId: a.id }).sort({ createdAt: -1 }).limit(50).toArray(),
            this.walletService.walletList(a),
        ]);
        if (!user) throw new NotFoundException('User not found');

        const active = investments.filter(investment => investment.status === 'active');
        const investmentData = await Promise.all(investments.slice(0, 100).map(investment =>
            this.investmentsService.toResponse(investment)));
        const investmentSummary = await this.investmentSummary(a);
        const totalInvestedCents = active.reduce((sum, investment) =>
            sum + BigInt(Math.round(investment.amountUSD * 100)), 0n);
        const lifetimeInvestedCents = investments.reduce((sum, investment) =>
            sum + BigInt(Math.round(investment.amountUSD * 100)), 0n);

        const transactions = [
            ...deposits.map(deposit => ({
                id: deposit._id,
                userId: deposit.userId,
                type: 'deposit',
                amount: Number(deposit.amountUSD ?? usdAmount(deposit.amount, deposit.asset).toFixed(2)),
                status: deposit.status,
                createdAt: deposit.createdAt,
                cryptoType: deposit.asset,
                walletAddress: deposit.label,
                network: deposit.network,
            })),
            ...withdrawals.map(withdrawal => ({
                id: withdrawal._id,
                userId: withdrawal.userId,
                type: 'withdrawal',
                amount: Number(withdrawal.amountUSD ?? usdAmount(withdrawal.amount, withdrawal.asset).toFixed(2)),
                status: withdrawal.status,
                createdAt: withdrawal.createdAt,
                cryptoType: withdrawal.asset,
                walletAddress: withdrawal.destination,
                network: withdrawal.network,
                recipientName: withdrawal.fullName,
                phone: withdrawal.phoneNumber,
            })),
        ].sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()).slice(0, 20);

        return {
            user: {
                id: user._id,
                name: user.fullName,
                email: user.email,
                walletBalance: Number(wallets.reduce((sum, wallet) => sum + cents(wallet.availableUsdDemo), 0n)) / 100,
                role: user.role,
                createdAt: user.createdAt,
            },
            investments: investmentData,
            transactions,
            adminWallets: addresses.map(address => ({
                id: address.asset.toLowerCase(),
                name: walletNames[address.asset],
                symbol: address.asset,
                address: address.label,
                network: walletNetworks[address.asset],
            })),
            plans: plans.map(plan => ({
                id: publicPlanId(plan),
                name: plan.name,
                roi: plan.roiPercent,
                duration: plan.durationDays,
                minDeposit: plan.minAmountUSD,
                maxDeposit: plan.maxAmountUSD,
                assets: Array.isArray(plan.assets) ? plan.assets.join(', ') : plan.assets,
                benchmark: plan.market,
                ticker: plan.ticker,
                tradeType: plan.side,
            })),
            totalInvested: Number(totalInvestedCents) / 100,
            totalFloatingProfit: investmentSummary.totalFloatingProfit,
            equity: investmentSummary.equity,
            investmentSummary,
            lifetimeInvested: Number(lifetimeInvestedCents) / 100,
            activePositionCount: active.length,
        };
    }
}