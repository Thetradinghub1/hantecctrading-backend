import { Injectable } from '@nestjs/common';
import type { Filter } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import type { Row } from '../../../common/models/base.model';
import { addAccountNames, type AccountNameUser } from '../../../common/utils/account-names.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import type { TransactionResponseDto } from '../dto/transaction-response.dto';
import type { TransactionModel } from '../models/transaction.model';
import { transactionKindLabel } from '../utils/kind.util';
import { usdFromAmount } from '../utils/money.util';
@Injectable()
export class TransactionsService {
    constructor(private readonly records: RecordsService, private readonly db: DatabaseService) { }
    async list(a: Actor, page: number, status?: string, search?: string, admin = false) {
        const result = await this.records.list<TransactionModel>(a, 'transactions', page, status, search, admin);
        const named = await addAccountNames(result.data, userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        const data: TransactionResponseDto[] = named.map(transaction => this.withUsd(transaction));
        return {
            ...result,
            data,
        };
    }

    async get(id: string, filter: Filter<Row> = {}) {
        const transaction = await this.records.get<TransactionModel>('transactions', id, filter);
        const [named] = await addAccountNames([transaction], userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        return this.withUsd(named);
    }

    private withUsd(transaction: TransactionModel & { accountName: string | null }): TransactionResponseDto {
        return {
            ...transaction,
            kind: transactionKindLabel(transaction.kind),
            amountUSD: usdFromAmount(transaction.amount, transaction.asset),
        };
    }
}