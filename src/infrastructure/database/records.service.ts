import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { ClientSession, Filter } from 'mongodb';
import type { Actor } from '../../common/interfaces/actor.interface';
import type { Row } from '../../common/models/base.model';
import { userProjection } from '../../common/utils/user-projection.util';
import { DatabaseService } from './database.service';
@Injectable()
export class RecordsService {
    constructor(private db: DatabaseService) { }
    async get<T extends Row = Row>(name: string, id: string, filter: Filter<Row> = {}, s?: ClientSession) {
        const r = await this.db.c<T>(name).findOne({ _id: id, ...filter } as Filter<T>, { session: s, projection: name === 'users' ? userProjection : undefined });
        if (!r)
            throw new NotFoundException('Record not found');
        return r;
    }
    async list<T extends Row = Row>(a: Actor, name: string, page: number, status?: string, search?: string, admin = false) {
        if (admin && a.role !== 'admin')
            throw new ForbiddenException('Administrator required');
        const filter: Filter<Row> = admin ? {} : { userId: a.id };
        if (status)
            filter.status = status;
        else if (name === 'users')
            filter.status = { $ne: 'deleted' };
        if (search && name === 'users') {
            const esc = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            filter.$or = [{ email: { $regex: esc, $options: 'i' } }, { fullName: { $regex: esc, $options: 'i' } }];
        }
        return this.db.page<T>(name, filter, page, name === 'users' ? userProjection : undefined);
    }
}
