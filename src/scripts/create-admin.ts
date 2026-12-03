import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { hashPassword } from '../common/utils/crypto.util';
import { email, parse, password } from '../common/validation/validation';
import { DatabaseService } from '../infrastructure/database/database.service';
async function run() {
    const db = new DatabaseService();
    try {
        const e = parse<string>(email, process.env.ADMIN_EMAIL), p = parse<string>(password, process.env.ADMIN_PASSWORD);
        await db.init();
        await db.c('users').insertOne({ _id: randomUUID(), email: e, fullName: process.env.ADMIN_NAME || 'Sandbox Administrator', passwordHash: await hashPassword(p), role: 'admin', status: 'active', createdAt: new Date() });
        console.log('Admin created. Remove ADMIN_PASSWORD from your environment.');
    }
    finally {
        await db.onModuleDestroy();
    }
}
run().catch(() => { console.error('Admin creation failed: check env, database, and email uniqueness.'); process.exitCode = 1; });
