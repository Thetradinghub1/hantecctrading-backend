import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { Asset, assets, networks } from '../../../common/utils/money.util';
import { now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { AuditService } from '../../audit/services/audit.service';
import type { UpdateDepositAddressDto } from '../dto/update-deposit-address.dto';
import type { DepositAddressModel } from '../models/deposit-address.model';
import { DepositAddressEventsService } from './deposit-address-events.service';
@Injectable()
export class DepositAddressesService {
    constructor(private readonly db: DatabaseService, private readonly auditService: AuditService, private readonly events?: DepositAddressEventsService) { }
    async address(a: Asset) { const x = await this.db.c<DepositAddressModel>('addresses').findOne({ asset: a, active: true }); return { asset: a, network: networks[a], label: x?.label || null, mode: 'simulation' }; }
    async addresses() { return Promise.all(assets.map(a => this.address(a))); }
    async setAddress(actor: Actor, asset: Asset, p: UpdateDepositAddressDto) { const result = await this.db.tx(async (s) => { await this.db.c('addresses').updateOne({ asset }, { $set: { ...p, updatedAt: now(), updatedBy: actor.id }, $setOnInsert: { _id: randomUUID(), asset, createdAt: now() } }, { upsert: true, session: s }); await this.auditService.audit(actor, 'address.update', asset, s); return { ok: true }; });
        // Tell open deposit screens to fetch the new address (after the commit, so they never read the old one).
        await this.events?.publish();
        return result; }
}
