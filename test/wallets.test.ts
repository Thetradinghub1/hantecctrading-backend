import assert from 'node:assert/strict';
import test from 'node:test';
import { NotFoundException } from '@nestjs/common';
import type { DatabaseService } from '../src/infrastructure/database/database.service';
import { WalletsService } from '../src/modules/wallets/services/wallets.service';
import type { WalletModel } from '../src/modules/wallets/models/wallet.model';

function setup(userExists: boolean) {
    let wallet: WalletModel | undefined;
    const transactions: Record<string, unknown>[] = [];
    const db = {
        c(name: string) {
            if (name === 'users')
                return { findOne: async () => userExists ? { _id: 'user-1' } : null };
            if (name === 'wallets')
                return {
                    findOne: async () => wallet ?? null,
                    updateOne: async (_filter: unknown, update: { $setOnInsert?: WalletModel; $set?: Partial<WalletModel> }) => {
                        if (update.$setOnInsert) {
                            wallet = update.$setOnInsert;
                        } else if (wallet && update.$set) {
                            wallet = { ...wallet, ...update.$set };
                        }
                    },
                };
            if (name === 'transactions')
                return { insertOne: async (row: Record<string, unknown>) => { transactions.push(row); } };
            throw new Error(`Unexpected collection: ${name}`);
        },
    } as unknown as DatabaseService;
    return { service: new WalletsService(db), get wallet() { return wallet; }, transactions };
}

test('changeWallet creates an empty wallet for an existing user before applying the movement', async () => {
    const state = setup(true);
    await state.service.changeWallet(
        {} as never,
        'user-1',
        'USDT',
        { available: 1_000_000n },
        'deposit:1:approve',
        'demo_deposit',
        'deposit-1',
        1_000_000n,
    );
    assert.equal(state.wallet?.available, '1000000');
    assert.equal(state.wallet?.reserved, '0');
    assert.equal(state.transactions.length, 1);
});

test('changeWallet rejects a missing user rather than creating an orphan wallet', async () => {
    const { service } = setup(false);
    await assert.rejects(
        service.changeWallet(
            {} as never,
            'missing-user',
            'USDT',
            { available: 1_000_000n },
            'deposit:1:approve',
            'demo_deposit',
            'deposit-1',
            1_000_000n,
        ),
        (error: unknown) => error instanceof NotFoundException && error.message === 'Wallet unavailable',
    );
});
