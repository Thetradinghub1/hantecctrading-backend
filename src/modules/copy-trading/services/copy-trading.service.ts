import { Injectable } from '@nestjs/common';
import type { Filter } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import type { Row } from '../../../common/models/base.model';
import { addAccountNames, type AccountNameUser } from '../../../common/utils/account-names.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import { AllocationsService } from '../../allocations/services/allocations.service';
import type { CreateCopyTradeDto } from '../dto/create-copy-trade.dto';
import type { CopyTradeModel } from '../models/copy-trade.model';
@Injectable()
export class CopyTradingService {
    constructor(private readonly records: RecordsService, private readonly allocationService: AllocationsService, private readonly db: DatabaseService) { }
    private async withAccountName<T extends CopyTradeModel>(record: T) {
        const [result] = await addAccountNames([record], userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray());
        return result;
    }
    async list(a: Actor, page: number, status?: string, search?: string, admin = false) {
        const result = await this.records.list<CopyTradeModel>(a, 'copies', page, status, search, admin);
        return { ...result, data: await addAccountNames(result.data, userIds =>
            this.db.c<AccountNameUser>('users').find({ _id: { $in: userIds } }, { projection: { fullName: 1 } }).toArray()) };
    }
    async get(id: string, filter: Filter<Row> = {}) { return this.withAccountName(await this.records.get<CopyTradeModel>('copies', id, filter)); }
    async allocation(a: Actor, p: CreateCopyTradeDto) { return this.withAccountName(await this.allocationService.allocation(a, 'copies', { ...p, asset: 'USDT' }) as CopyTradeModel); }
    async close(a: Actor, id: string) {
        await this.allocationService.close(a, 'copies', id);
        const updatedCopy = await this.records.get<CopyTradeModel>('copies', id, a.role === 'admin' ? {} : { userId: a.id });
        return this.withAccountName(updatedCopy);
    }
}
