import { HttpException, Injectable, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { config } from '../../config/config';
// Rate limiting is switched off by default for now. Set RATE_LIMIT_ENABLED=true to turn it back on.
const rateLimitEnabled = () => process.env.RATE_LIMIT_ENABLED === 'true';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const release = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0";
@Injectable()
export class CacheService implements OnModuleDestroy {
    r = new Redis(config().redis, { lazyConnect: true, connectTimeout: 2000, commandTimeout: 2000, maxRetriesPerRequest: 1, enableOfflineQueue: false });
    private ready?: Promise<void>;
    constructor() {
        this.r.on('error', (error) => console.warn('[Redis] Connection error:', error.name, (error as NodeJS.ErrnoException).code || 'unknown'));
        this.r.on('ready', () => console.log('[Redis] Connected'));
    }
    async init() {
        if (this.r.status === 'ready')
            return;
        this.ready ??= this.r.connect().then(() => { }).catch(e => { throw e; }).finally(() => { this.ready = undefined; });
        await this.ready;
    }
    async rate(key: string, limit: number, seconds: number) {
        if (!rateLimitEnabled())
            return;
        let count: number;
        try {
            await this.init();
            count = Number(await this.r.eval("local v=redis.call('INCR',KEYS[1]);if v==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end;return v", 1, 'trade-lab:rate:' + key, seconds));
        }
        catch {
            throw new ServiceUnavailableException('Rate limiter unavailable');
        }
        if (count > limit)
            throw new HttpException('Too many requests. Try again later.', 429);
    }
    async catalog<T>(name: string, ttl: number, load: () => Promise<T>): Promise<T> {
        const base = 'trade-lab:' + name, lock = base + ':lock', dirty = base + ':dirty', key = base + ':data';
        const token = randomUUID();
        try {
            await this.init();
            if (await this.r.exists(dirty))
                return load();
            for (let i = 0; i < 12; i++) {
                const hit = await this.r.get(key);
                if (hit && !(await this.r.exists(dirty)))
                    return JSON.parse(hit) as T;
                if (await this.r.set(lock, token, 'EX', 20, 'NX')) {
                    try {
                        const again = await this.r.get(key);
                        if (again && !(await this.r.exists(dirty)))
                            return JSON.parse(again) as T;
                        const data = await load();
                        await this.r.eval("if redis.call('GET',KEYS[1])==ARGV[1] and redis.call('EXISTS',KEYS[2])==0 then redis.call('SET',KEYS[3],ARGV[2],'EX',ARGV[3]);return 1 end return 0", 3, lock, dirty, key, token, JSON.stringify(data), ttl);
                        return data;
                    }
                    finally {
                        await this.r.eval(release, 1, lock, token).catch(() => { });
                    }
                }
                await sleep(75 + Math.random() * 60);
            }
            throw new ServiceUnavailableException('Catalogue rebuilding; retry shortly');
        }
        catch (e) {
            if (e instanceof ServiceUnavailableException)
                throw e;
            return load();
        }
    }
    async mutate<T>(name: string, write: () => Promise<T>): Promise<T> {
        const base = 'trade-lab:' + name, lock = base + ':lock', dirty = base + ':dirty', key = base + ':data', token = randomUUID();
        try {
            await this.init();
            if (!await this.r.set(lock, token, 'EX', 30, 'NX'))
                throw new ServiceUnavailableException('Catalogue busy; retry');
            const result = await this.r.multi().set(dirty, '1').del(key).exec();
            if (!result || result.some(([err]) => err))
                throw Error('Cache invalidation failed');
        }
        catch {
            throw new ServiceUnavailableException('Cache coordination unavailable; no update attempted');
        }
        try {
            const result = await write();
            const cleared = await this.r.eval("if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('DEL',KEYS[2],KEYS[3]);return 1 end return 0", 3, lock, dirty, key, token);
            if (!cleared)
                throw new ServiceUnavailableException('Update may have committed; reload before retrying');
            return result;
        }
        finally {
            await this.r.eval(release, 1, lock, token).catch(() => { });
        }
    }
    async onModuleDestroy() { this.r.disconnect(); }
}