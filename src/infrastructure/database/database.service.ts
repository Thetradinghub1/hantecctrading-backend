import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ClientSession, Db, Document, Filter, MongoClient } from 'mongodb';
import { Mongoose } from 'mongoose';
import type { Row } from '../../common/models/base.model';
import { pagination } from '../../common/pagination/pagination.util';
import { config } from '../../config/config';
@Injectable()
export class DatabaseService implements OnModuleDestroy {
    client = new MongoClient(config().mongo, { maxPoolSize: 8, serverSelectionTimeoutMS: 8000 });
    db: Db = this.client.db(config().db);
    private readonly mongooseRoot = new Mongoose().createConnection();
    readonly mongoose = this.mongooseRoot.useDb(this.db.databaseName);
    private ready?: Promise<void>;
    c<T extends Row = Row>(name: string) { return this.db.collection<T>(name); }
    init() {
        return this.ready ??= (async () => {
            await this.client.connect();
            const indexes: [string, Document, any][] = [
                ['password_resets', { expiresAt: 1 }, { expireAfterSeconds: 0 }],
                ['password_resets', { userId: 1 }, {}],
                ['users', { email: 1 }, { unique: true }],
                ['users', { phraseKey: 1 }, { unique: true, sparse: true }],
                ['wallets', { userId: 1, asset: 1 }, { unique: true }],
                ['sessions', { expiresAt: 1 }, { expireAfterSeconds: 0 }],
                ['sessions', { userId: 1 }, {}],
                ['deposits', { demoReference: 1 }, { unique: true, partialFilterExpression: { demoReference: { $type: 'string' } } }],
                ['addresses', { asset: 1 }, { unique: true }],
                ['followers', { userId: 1, traderId: 1 }, { unique: true }],
                ['transactions', { operation: 1 }, { unique: true }],
                ['plans', { isActive: 1, createdAt: -1 }, {}],
                ['market_tickers', { category: 1 }, { unique: true }],
                ['traders', { active: 1, createdAt: -1 }, {}],
                ['audit', { createdAt: -1 }, {}],
            ];
            indexes.push(
                ['users', { recoveryPhrase: 1 }, { unique: true, sparse: true }],
                ['investments', { planId: 1 }, {}],
                ['investments', { userId: 1, status: 1 }, {}],
                ['investments', { status: 1, maturityDate: 1 }, {}],
                ['copies', { targetId: 1, status: 1, userId: 1 }, {}],
                ['cards', { userId: 1, createdAt: 1 }, {}],
            );
            for (const col of ['deposits', 'withdrawals', 'investments', 'copies', 'transactions']) {
                indexes.push([col, { userId: 1, createdAt: -1, _id: -1 }, {}], [col, { status: 1, createdAt: -1 }, {}]);
            }
            await Promise.all(indexes.map(([n, k, o]) => this.c(n).createIndex(k, o)));
            this.mongooseRoot.setClient(this.client);
        })().catch(e => { this.ready = undefined; throw e; });
    }
    async tx<T>(fn: (s: ClientSession) => Promise<T>): Promise<T> {
        const s = this.client.startSession();
        try {
            return await s.withTransaction(() => fn(s));
        }
        finally {
            await s.endSession();
        }
    }
    async page<T extends Row = Row>(name: string, filter: Filter<Row>, page: number, projection?: Document) { const col = this.c<T>(name); const [data, total] = await Promise.all([col.find(filter as Filter<T>, { projection }).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 10).limit(10).toArray(), col.countDocuments(filter as Filter<T>)]); return { data, pagination: pagination(page, total) }; }
    async onModuleDestroy() { await this.client.close(); }
}