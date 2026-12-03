import { Logger, type MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import type { CacheService } from './cache.service';

const logger = new Logger('RedisChangeEvents');

export async function publishChange(cache: CacheService, ...topics: string[]): Promise<void> {
    try {
        await cache.init();
        await Promise.all(topics.map(topic => cache.r.publish(topic, 'changed')));
    } catch {
        logger.warn('Event publication failed; clients will reconcile via GET.');
    }
}

export function streamChanges(cache: CacheService, topic: string, eventType: string): Observable<MessageEvent> {
    return streamTopics(cache, { [topic]: eventType });
}

/** Like streamChanges, but listens to several topics on one connection. Maps each topic to the SSE event type it emits. */
export function streamTopics(cache: CacheService, topics: Record<string, string>): Observable<MessageEvent> {
    return new Observable<MessageEvent>(subscriber => {
        // A subscribed Redis connection cannot also run normal commands.
        const redis = cache.r.duplicate({
            lazyConnect: true,
            enableOfflineQueue: false,
            connectTimeout: 2000,
            commandTimeout: 2000,
            retryStrategy: () => null,
        });
        let ready = false;
        const stop = () => subscriber.complete();
        const onMessage = (name: string, message: string) => {
            const eventType = topics[name];
            if (eventType !== undefined && message === 'changed' && !subscriber.closed) {
                subscriber.next({ type: eventType, data: { changed: true } });
            }
        };
        redis.on('message', onMessage);
        redis.on('error', stop);
        redis.on('end', stop);
        // Bound each connection for serverless hosting; reconnect on the client.
        const lifetime = setTimeout(stop, 25_000);
        const heartbeat = setInterval(() => {
            if (ready && !subscriber.closed) subscriber.next({ type: 'heartbeat', data: { ok: true } });
        }, 10_000);
        void (async () => {
            try {
                await redis.connect();
                if (subscriber.closed) return;
                await redis.subscribe(...Object.keys(topics));
                if (subscriber.closed) return;
                ready = true;
                // Subscribe first, then tell the browser to fetch current state.
                subscriber.next({ type: 'ready', data: { ok: true }, retry: 3000 });
            } catch {
                stop();
            }
        })();
        return () => {
            clearTimeout(lifetime);
            clearInterval(heartbeat);
            redis.removeListener('message', onMessage);
            redis.removeListener('end', stop);
            // Keep an error listener until disconnect completes.
            redis.disconnect();
        };
    });
}
