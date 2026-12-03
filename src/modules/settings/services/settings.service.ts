import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Actor } from '../../../common/interfaces/actor.interface';
import { now } from '../../../common/utils/record.util';
import { DatabaseService } from '../../../infrastructure/database/database.service';
import { AuditService } from '../../audit/services/audit.service';
import type { CreateSettingsDto, UpdateSettingsDto } from '../dto/settings.dto';
import { settingsFieldKeys, type SettingsFields, type SettingsModel } from '../models/settings.model';
const ID = 'global';
const CACHE_MS = 30_000;
const EMPTY: SettingsFields = { companyName: '', supportEmail: '', senderName: '', senderEmail: '', phoneNumber: '', whatsappNumber: '', address: '', websiteUrl: '', emailFooter: '' };
@Injectable()
export class SettingsService {
    private cache?: { at: number; value: SettingsFields };
    constructor(private readonly db: DatabaseService, private readonly auditService: AuditService) { }
    /** Values used until an admin creates the settings document. */
    private defaults(): SettingsFields {
        return { ...EMPTY, companyName: 'Hantecctrade', senderName: 'Hantecctrade', senderEmail: process.env.MAIL_FROM || process.env.SMTP_USER || '' };
    }
    private pick(doc: SettingsModel): SettingsFields {
        return Object.fromEntries(settingsFieldKeys.map(k => [k, doc[k] ?? ''])) as SettingsFields;
    }
    private view(doc: SettingsModel | null) {
        return { configured: Boolean(doc), ...(doc ? this.pick(doc) : this.defaults()), updatedAt: doc?.updatedAt ?? null };
    }
    async get() {
        return this.view(await this.db.c<SettingsModel>('settings').findOne({ _id: ID }));
    }
    async create(actor: Actor, dto: CreateSettingsDto) {
        const doc: SettingsModel = { _id: ID, createdAt: now(), updatedAt: now(), updatedBy: actor.id, ...EMPTY, ...dto };
        await this.db.tx(async (s) => {
            try {
                await this.db.c<SettingsModel>('settings').insertOne(doc, { session: s });
            }
            catch (e) {
                if ((e as { code?: number }).code === 11000)
                    throw new ConflictException('Settings already exist. Use PATCH to update them.');
                throw e;
            }
            await this.auditService.audit(actor, 'settings.create', ID, s);
        });
        this.cache = undefined;
        return this.get();
    }
    async update(actor: Actor, dto: UpdateSettingsDto) {
        await this.db.tx(async (s) => {
            const r = await this.db.c<SettingsModel>('settings').updateOne({ _id: ID }, { $set: { ...dto, updatedAt: now(), updatedBy: actor.id } }, { session: s });
            if (!r.matchedCount)
                throw new NotFoundException('Settings have not been created yet. Create them first.');
            await this.auditService.audit(actor, 'settings.update', ID, s);
        });
        this.cache = undefined;
        return this.get();
    }
    /** Settings as used internally (emails). Cached briefly; never throws. */
    async effective(): Promise<SettingsFields> {
        if (this.cache && Date.now() - this.cache.at < CACHE_MS)
            return this.cache.value;
        try {
            const doc = await this.db.c<SettingsModel>('settings').findOne({ _id: ID });
            const value = doc ? this.pick(doc) : this.defaults();
            this.cache = { at: Date.now(), value };
            return value;
        }
        catch {
            return this.cache?.value ?? this.defaults();
        }
    }
}
