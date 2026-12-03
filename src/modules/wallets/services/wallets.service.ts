import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { Asset, USD_WALLET, display, move, units, unitsFromUsd, usdCents } from '../../../common/utils/money.util';
import { newRow, now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import type { TransactionModel } from '../../transactions/models/transaction.model';
import type { WalletModel } from '../models/wallet.model';
@Injectable()
export class WalletsService {
    constructor(private readonly db: DatabaseService) { }
    money(s: string, a: Asset) {
        try {
            return units(s, a);
        }
        catch (e: any) {
            throw new BadRequestException(e.message);
        }
    }
    async walletList(a: Actor) { const rows = await this.db.c<WalletModel>('wallets').find({ userId: a.id }).toArray(); return rows.map(w => ({ asset: w.asset, available: display(w.available, w.asset), reserved: display(w.reserved, w.asset), invested: display(w.invested, w.asset), availableUsdDemo: ((c: bigint) => `${c / 100n}.${(c % 100n).toString().padStart(2, '0')}`)(usdCents(BigInt(w.available), w.asset)) })); }
    async availableBalance(a: Actor) {
        const rows = await this.db.c<WalletModel>('wallets').find({ userId: a.id }).toArray();
        const cents = rows.reduce((sum, w) => sum + usdCents(BigInt(w.available), w.asset), 0n);
        return { currency: 'USD' as const, balance: `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}` };
    }
    /**
     * Spreads a USD amount (in cents) across the user's wallets so that spending draws on the shared
     * USD balance. The preferred asset is used first, then USDT, ETH and BTC.
     * Throws if the combined available balance does not cover the amount.
     */
    async planFunding(s: ClientSession, userId: string, _preferred: Asset, usdCentsAmount: bigint) {
        const rows = await this.db.c<WalletModel>('wallets').find({ userId }, { session: s }).toArray();
        // Money is only ever drawn from the single USD wallet, so the amount removed is exactly the amount asked
        // for. `_preferred` (the coin picked by the user) is only a label and is ignored.
        const order: Asset[] = [USD_WALLET];
        const plan: { asset: Asset; units: bigint }[] = [];
        let remaining = usdCentsAmount;
        for (const asset of order) {
            if (remaining <= 0n)
                break;
            const wallet = rows.find(w => w.asset === asset);
            if (!wallet)
                continue;
            const available = BigInt(wallet.available);
            const availableUsd = usdCents(available, asset);
            const take = remaining < availableUsd ? remaining : availableUsd;
            if (take <= 0n)
                continue;
            let amount = unitsFromUsd(take, asset);
            if (amount > available)
                amount = available;
            plan.push({ asset, units: amount });
            remaining -= take;
        }
        if (remaining > 0n)
            throw new BadRequestException('Insufficient available funds');
        return plan;
    }
    async changeWallet(s: ClientSession, userId: string, asset: Asset, delta: {
        available?: bigint;
        reserved?: bigint;
        invested?: bigint;
    }, operation: string, kind: string, ref: string, amount: bigint) {
        let w = await this.db.c<WalletModel>('wallets').findOne({ userId, asset }, { session: s });
        if (!w) {
            const user = await this.db.c('users').findOne(
                { _id: userId },
                { session: s, projection: { _id: 1 } },
            );
            if (!user)
                throw new NotFoundException('Wallet unavailable');
            await this.db.c<WalletModel>('wallets').updateOne(
                { userId, asset },
                {
                    $setOnInsert: {
                        _id: randomUUID(),
                        userId,
                        asset,
                        available: '0',
                        reserved: '0',
                        invested: '0',
                        createdAt: now(),
                    },
                },
                { upsert: true, session: s },
            );
            w = await this.db.c<WalletModel>('wallets').findOne({ userId, asset }, { session: s });
        }
        if (!w)
            throw new NotFoundException('Wallet unavailable');
        let next;
        try {
            next = move({ available: w.available, reserved: w.reserved, invested: w.invested }, delta);
        }
        catch {
            throw new BadRequestException('Insufficient available funds');
        }
        await this.db.c<WalletModel>('wallets').updateOne({ _id: w._id }, { $set: { ...next, updatedAt: now() } }, { session: s });
        await this.db.c<TransactionModel>('transactions').insertOne(newRow({ userId, asset, amount: display(amount, asset), kind, reference: ref, operation, delta: Object.fromEntries(Object.entries(delta).map(([k, v]) => [k, v.toString()])), status: 'completed' as const, mode: 'simulation' as const }), { session: s });
    }
}