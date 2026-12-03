import assert from 'node:assert/strict';
import test from 'node:test';
import { addAccountNames } from '../src/common/utils/account-names.util';

test('account names are joined by user ID and missing users remain null', async () => {
    const records = [
        { _id: 'deposit-1', userId: 'user-1' },
        { _id: 'deposit-2', userId: 'deleted-user' },
    ];
    let queriedUserIds: string[] = [];

    const result = await addAccountNames(records, async userIds => {
        queriedUserIds = userIds;
        return [{ _id: 'user-1', fullName: 'Jones' }];
    });

    assert.deepEqual(queriedUserIds, ['user-1', 'deleted-user']);
    assert.deepEqual(result.map(record => record.accountName), ['Jones', null]);
});
