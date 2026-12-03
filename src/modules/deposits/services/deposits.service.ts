import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Filter } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import type { Row } from '../../../common/models/base.model';
import { addAccountNames, type AccountNameUser } from '../../../common/utils/account-names.util';
import { display, networks, parseUsdCents, formatUsd, unitsFromUsd, USD_WALLET } from '../../../common/utils/money.util';
import { newRow, now } from '../../../common/utils/record.util';
import { MailService } from '../../../infrastructure/mail/mail.service';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import { AuditService } from '../../audit/services/audit.service';
import { DepositAddressesService } from '../../deposit-addresses/services/deposit-addresses.service';
import type { CreateDepositDto } from '../dto/create-deposit.dto';
import { WalletsService } from '../../wallets/services/wallets.service';
import type { DepositModel } from '../models/deposit.model';
import { DepositEventsService } from './deposit-events.service';
import type { DepositResponseDto } from '../dto/deposit-response.dto';
@Injectable()
export class DepositsService {
    constructor(private readonly db: DatabaseService, private readonly records: RecordsService, private readonly walletService: WalletsService, private readonly addressService: DepositAddressesService, private readonly auditService: AuditService, private readonly mail: MailService, private readonly events: DepositEventsService) { }
    async deposit(a: Actor, p: CreateDepositDto) {
        const cents = parseUsdCents(p.amountUSD);
        const n = unitsFromUsd(cents, p.asset);
        const address = await this.addressService.address(p.asset);
        if (!address.label)
            throw new BadRequestException('Ask admin to enable a test wallet address');
        const r = newRow({ userId: a.id, asset: p.asset, amount: display(n, p.asset), amountUSD: formatUsd(cents), label: address.label, network: networks[p.asset], status: 'draft' as const, mode: 'simulation' as const });
        await this.db.c<DepositModel>('deposits').insertOne(r);
        return this.withAccountName(r);
    }
    async submit(a: Actor, id: string) {
        const row = await this.db.c<DepositModel>('deposits').findOneAndUpdate({ _id: id, userId: a.id, status: 'draft' }, { $set: { status: 'pending', updatedAt: now() } }, { returnDocument: 'after' });
        if (row) {
            await Promise.all([
                this.events.publish(row.userId),
                this.mail.adminRequest('deposit', row._id),
            ]);
            return this.withAccountName(row);
        }
        // A retried submit must not create another request or another credit.
        const existing = await this.db.c<DepositModel>('deposits').findOne({ _id: id, userId: a.id });
        if (existing?.status === 'pending') return this.withAccountName(existing);
        throw new ConflictException('Deposit is not a draft or pending request');
    }
    async reviewDeposit(a: Actor, id: string, action: 'approve' | 'reject', reason?: string) {
        const reviewed = await this.db.tx(async (s) => {
            const r = await this.records.get<DepositModel>('deposits', id, {}, s);
            if (r.status !== 'pending')
                throw new ConflictException('Deposit is not pending');
            const status: DepositModel['status'] = action === 'approve' ? 'approved' : 'rejected'; await this.db.c('deposits').updateOne({ _id: id, status: 'pending' }, { $set: { status, reviewedBy: a.id, reviewedAt: now(), reason: reason || '' } }, { session: s });
            if (action === 'approve') {
                // Credit the exact USD amount to the single USD balance (USD_WALLET) so the
                // balance goes up by precisely what was requested. The coin on the deposit is only a label.
                if (!r.amountUSD)
                    throw new BadRequestException('Deposit has no USD amount');
                const n = this.walletService.money(r.amountUSD, USD_WALLET);
                await this.walletService.changeWallet(s, r.userId, USD_WALLET, { available: n }, `deposit:${id}:approve`, 'demo_deposit', id, n);
            }
            await this.auditService.audit(a, 'deposit.' + action, id, s);
            return { ...r, status };
        });
        await this.events.publish(reviewed.userId);
        return this.withAccountName(reviewed);
    }
    /** Deletes one deposit record, whatever its status. Ledger transactions and balances are left as they are. */
    async deleteDeposit(a: Actor, id: string) {
        const removed = await this.db.tx(async (s) => {
            const row = await this.db.c<DepositModel>('deposits').findOneAndDelete({ _id: id }, { session: s });
            if (!row)
                throw new NotFoundException('Deposit not found');
            await this.auditService.audit(a, 'deposit.delete', id, s);
            return row;
        });
        await this.events.publish(removed.userId);
        return { ok: true as const, id };
    }
    async deleteFinalizedForUser(a: Actor, userId: string) {
        const deletedCount = await this.db.tx(async (s) => {
            const result = await this.db.c<DepositModel>('deposits').deleteMany(
                { userId, status: { $in: ['approved', 'rejected'] } },
                { session: s },
            );
            await this.auditService.audit(a, 'deposit.cleanup', userId, s);
            return result.deletedCount;
        });
        if (deletedCount > 0)
            await this.events.publish(userId);
        return { userId, deletedCount };
    }
    private async withAccountName<T extends DepositModel>(record: T) {
        const [result] = await addAccountNames([record], userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        return result;
    }

    async list(a: Actor, page: number, status?: string, search?: string, admin = false) {
        const result = await this.records.list<DepositModel>(a, 'deposits', page, status, search, admin);
        const data: DepositResponseDto[] = await addAccountNames(result.data, userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        return {
            ...result,
            data,
        };
    }

    async get(id: string, filter: Filter<Row> = {}) {
        const deposit = await this.records.get<DepositModel>('deposits', id, filter);
        const [result]: DepositResponseDto[] = await addAccountNames([deposit], userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        return result;
    }
}
