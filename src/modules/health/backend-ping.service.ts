import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';

const intervalMs = 15_000;
const requestTimeoutMs = 5_000;

@Injectable()
export class BackendPingService implements OnModuleDestroy {
    private readonly logger = new Logger(BackendPingService.name);
    private readonly shutdown = new AbortController();
    private timer?: NodeJS.Timeout;

    start(baseUrl: string) {
        if (this.timer || this.shutdown.signal.aborted)
            return;

        let url: URL;
        try {
            url = new URL(baseUrl);
            if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
                throw new Error('Invalid backend URL');
        } catch {
            this.logger.error('Backend ping requires a valid HTTP or HTTPS URL.');
            return;
        }

        this.logger.log(`Pinging ${url.origin} every 15 seconds.`);
        this.timer = setInterval(() => void this.ping(url), intervalMs);
        this.timer.unref();
        void this.ping(url);
    }

    onModuleDestroy() {
        clearInterval(this.timer);
        this.shutdown.abort();
    }

    private async ping(url: URL) {
        try {
            const signal = AbortSignal.any([this.shutdown.signal, AbortSignal.timeout(requestTimeoutMs)]);
            const response = await fetch(url, { signal });
            await response.body?.cancel();
            if (!response.ok)
                this.logger.warn(`Backend ping returned HTTP ${response.status}.`);
        } catch {
            if (!this.shutdown.signal.aborted)
                this.logger.warn('Backend ping failed. It will retry on the next interval.');
        }
    }
}
