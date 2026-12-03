import type { Row } from '../models/base.model';

export interface AccountNameUser extends Row {
    fullName: string;
}

export async function addAccountNames<T extends Row & { userId: string }>(
    records: T[],
    lookupUsers: (userIds: string[]) => Promise<AccountNameUser[]>,
): Promise<Array<T & { accountName: string | null }>> {
    if (records.length === 0) return [];

    const userIds = [...new Set(records.map(record => record.userId))];
    const users = await lookupUsers(userIds);
    const names = new Map(users.map(user => [user._id, user.fullName]));

    return records.map(record => ({
        ...record,
        accountName: names.get(record.userId) ?? null,
    }));
}
