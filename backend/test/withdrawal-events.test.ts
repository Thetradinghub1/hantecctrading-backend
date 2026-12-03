import { EventEmitter } from 'node:events';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CacheService } from '../src/infrastructure/redis/cache.service';
import { WithdrawalEventsService } from '../src/modules/withdrawals/services/withdrawal-events.service';

class FakeSubscriber extends EventEmitter {
    topic = '';
    disconnected = false;
    async connect() {}
    async subscribe(topic: string) { this.topic = topic; }
    disconnect() { this.disconnected = true; }
}

test('withdrawal stream scopes events to user, emits ready and cleans up', async () => {
    const redis = new FakeSubscriber();
    const cache = { r: { duplicate: () => redis } } as unknown as CacheService;
    const events = new WithdrawalEventsService(cache);
    const received: string[] = [];
    const subscription = events.stream('user-a').subscribe(e => received.push(e.type!));
    try {
        await new Promise<void>(resolve => setImmediate(resolve));
        assert.deepEqual(received, ['ready']);
        assert.equal(redis.topic, 'trade-lab:withdrawal-events:user-a');
        redis.emit('message', 'trade-lab:withdrawal-events:user-b', 'changed');
        redis.emit('message', redis.topic, 'invalid');
        assert.deepEqual(received, ['ready']);
        redis.emit('message', redis.topic, 'changed');
        assert.deepEqual(received, ['ready', 'withdrawal.updated']);
    } finally { subscription.unsubscribe(); }
    assert.equal(redis.disconnected, true);
    assert.equal(redis.listenerCount('message'), 0);
});

test('publish uses the intended user topic and does not throw on Redis failure', async () => {
    const published: string[][] = [];
    const cache = { init: async () => {}, r: { publish: async (...args: string[]) => { published.push(args); } } } as unknown as CacheService;
    await new WithdrawalEventsService(cache).publish('user-a');
    assert.deepEqual(published, [['trade-lab:withdrawal-events:user-a', 'changed']]);
    const broken = { init: async () => { throw new Error('offline'); } } as unknown as CacheService;
    await assert.doesNotReject(new WithdrawalEventsService(broken).publish('user-a'));
});
