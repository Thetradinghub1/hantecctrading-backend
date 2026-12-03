import assert from 'node:assert/strict';
import test from 'node:test';
import type { ClientSession } from 'mongodb';
import type { Actor } from '../src/common/interfaces/actor.interface';
import type { DatabaseService } from '../src/infrastructure/database/database.service';
import type { AuditService } from '../src/modules/audit/services/audit.service';
import type { DepositEventsService } from '../src/modules/deposits/services/deposit-events.service';
import type { MailService } from '../src/infrastructure/mail/mail.service';
import type { RecordsService } from '../src/infrastructure/database/records.service';
import type { WalletsService } from '../src/modules/wallets/services/wallets.service';
import type { DepositAddressesService } from '../src/modules/deposit-addresses/services/deposit-addresses.service';
import { DepositsService as DepositsServiceImpl } from '../src/modules/deposits/services/deposits.service';

test('deleteFinalizedForUser removes only approved/rejected deposits and audits cleanup', async () => {
    const session = {} as ClientSession;
    let deleteFilter: unknown;
    let deleteSession: ClientSession | undefined;
    const auditEntries: { actor: Actor; action: string; target: string; session?: ClientSession }[] = [];
    const publishedUsers: string[] = [];
    const db = {
        tx: async (run: (session: ClientSession) => Promise<unknown>) => run(session),
        c: (name: string) => {
            assert.equal(name, 'deposits');
            return {
                deleteMany: async (filter: unknown, options: { session?: ClientSession }) => {
                    deleteFilter = filter;
                    deleteSession = options.session;
                    return { deletedCount: 2 };
                },
            };
        },
    } as unknown as DatabaseService;
    const audit = {
        audit: async (actor: Actor, action: string, target: string, transaction?: ClientSession) => {
            auditEntries.push({ actor, action, target, session: transaction });
        },
    } as unknown as AuditService;
    const events = {
        publish: async (userId: string) => { publishedUsers.push(userId); },
    } as unknown as DepositEventsService;
    const service = new DepositsServiceImpl(
        db,
        {} as RecordsService,
        {} as WalletsService,
        {} as DepositAddressesService,
        audit,
        {} as MailService,
        events,
    );
    const actor = { id: 'admin-1', role: 'admin' } as Actor;

    const result = await service.deleteFinalizedForUser(actor, 'user-1');

    assert.deepEqual(deleteFilter, {
        userId: 'user-1',
        status: { $in: ['approved', 'rejected'] },
    });
    assert.equal(deleteSession, session);
    assert.deepEqual(result, { userId: 'user-1', deletedCount: 2 });
    assert.deepEqual(auditEntries, [{
        actor,
        action: 'deposit.cleanup',
        target: 'user-1',
        session,
    }]);
    assert.deepEqual(publishedUsers, ['user-1']);
});
