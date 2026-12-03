import assert from 'node:assert/strict';
import test from 'node:test';
import type { Actor } from '../src/common/interfaces/actor.interface';
import type { UserModel } from '../src/modules/users/models/user.model';
import { UsersService } from '../src/modules/users/services/users.service';

test('admin user list includes each user available wallet balance in USD', async () => {
    const user: UserModel = {
        _id: 'user-1',
        fullName: 'Demo User',
        email: 'demo@example.com',
        passwordHash: '',
        role: 'user',
        status: 'active',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const result = { data: [user], pagination: { page: 1 } };
    const wallets = [
        { userId: 'user-1', asset: 'USDT', available: '2500000' },
        { userId: 'user-1', asset: 'BTC', available: '100000000' },
        { userId: 'other-user', asset: 'USDT', available: '999999999' },
    ];
    const service = Object.assign(Object.create(UsersService.prototype), {
        records: { list: async () => result },
        db: {
            c: () => ({
                find: (query: { userId: { $in: string[] } }) => {
                    assert.deepEqual(query.userId.$in, ['user-1']);
                    return { toArray: async () => wallets };
                },
            }),
        },
    }) as UsersService;
    const admin: Actor = {
        id: 'admin-1',
        role: 'admin',
        fullName: 'Admin',
        email: 'admin@example.com',
        sid: 'session-1',
    };

    const response = await service.list(admin, 1, undefined, undefined, true);

    assert.deepEqual(response.data[0], {
        ...user,
        currency: 'USD',
        balance: '60002.50',
    });
    assert.equal(response.pagination, result.pagination);
});
