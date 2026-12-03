import { Injectable } from '@nestjs/common';
import type { ClientSession } from 'mongodb';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { newRow } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { RecordsService } from '../../../infrastructure/database/records.service';
import type { AuditLogModel } from '../models/audit-log.model';
@Injectable()
export class AuditService {
    constructor(private readonly db: DatabaseService, private readonly records: RecordsService) { }
    async audit(a: Actor, action: string, target: string, s?: ClientSession) { await this.db.c<AuditLogModel>('audit').insertOne(newRow({ actorId: a.id, action, target }), { session: s }); }
    list(a: Actor, page: number, status?: string, search?: string, admin = false) { return this.records.list<AuditLogModel>(a, 'audit', page, status, search, admin); }
}
