import { randomUUID } from 'node:crypto';
import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { assets } from '../../common/utils/money.util';
import { hashPassword } from '../../common/utils/crypto.util';
import { email as emailSchema, password as passwordSchema } from '../../common/validation/validation';
import { DatabaseService } from '../database/database.service';

/**
 * Seeds starter data every time the server starts, like a Spring Boot CommandLineRunner.
 * Every step checks first and does nothing when the data already exists, so restarting never
 * duplicates or overwrites anything, including edits made by an administrator.
 *
 * Market prices, investment plans and expert traders are seeded the same way inside
 * DatabaseService.init(). This service adds the pieces that used to need a command:
 *   - the administrator account (when ADMIN_EMAIL and ADMIN_PASSWORD are set)
 *   - the placeholder deposit address for each asset
 *
 * Set SEED_ON_STARTUP=false to turn it off.
 */
@Injectable()
export class SeedService implements OnApplicationBootstrap {
    private readonly log = new Logger('Seed');

    constructor(private readonly db: DatabaseService) { }

    async onApplicationBootstrap() {
        if (String(process.env.SEED_ON_STARTUP ?? 'true').toLowerCase() === 'false') return;
        try {
            await this.db.init();
            await this.seedAdmin();
            await this.seedDepositAddresses();
        }
        catch (error) {
            // Seeding is a convenience; a failure here should not stop the server.
            this.log.warn(`Startup seeding skipped: ${error instanceof Error ? error.message : 'unknown error'}`);
        }
    }

    private async seedAdmin() {
        const rawEmail = process.env.ADMIN_EMAIL?.trim();
        const rawPassword = process.env.ADMIN_PASSWORD;
        if (!rawEmail || !rawPassword) return;
        const e = emailSchema.safeParse(rawEmail);
        const p = passwordSchema.safeParse(rawPassword);
        if (!e.success || !p.success) {
            this.log.warn('ADMIN_EMAIL or ADMIN_PASSWORD is not valid (the password needs at least 12 characters), so no administrator was created.');
            return;
        }
        if (await this.db.c('users').findOne({ email: e.data })) return;
        await this.db.c('users').insertOne({
            _id: randomUUID(),
            email: e.data,
            fullName: process.env.ADMIN_NAME || 'Sandbox Administrator',
            passwordHash: await hashPassword(p.data),
            role: 'admin',
            status: 'active',
            createdAt: new Date(),
        });
        this.log.log(`Created administrator ${e.data}.`);
    }

    private async seedDepositAddresses() {
        for (const asset of assets) {
            const now = new Date();
            // $setOnInsert only: an existing address, edited or switched off by an admin, is never touched.
            const result = await this.db.c('addresses').updateOne(
                { asset },
                {
                    $setOnInsert: {
                        _id: randomUUID(),
                        label: `DEMO-${asset}-LAB-001`,
                        active: true,
                        updatedBy: 'system:seed',
                        createdAt: now,
                        updatedAt: now,
                    },
                },
                { upsert: true },
            );
            if (result.upsertedCount) this.log.log(`Seeded the ${asset} deposit address.`);
        }
    }
}
