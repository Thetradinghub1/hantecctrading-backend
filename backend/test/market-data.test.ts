import assert from 'node:assert/strict';
import test from 'node:test';
import { BadGatewayException } from '@nestjs/common';
import { MarketDataService } from '../src/infrastructure/market-data/market-data.service';

test('market price endpoint data is validated and briefly cached', async () => {
    const previousFetch = globalThis.fetch;
    let requests = 0;
    const snapshot = {
        prices: { BTC: 60929, XAU: 3644.49 },
        changes: { btc: 2.697, xau: 2.1 },
        ticker: [{ symbol: 'BTC', price: 60929, change: 2.697 }],
    };
    globalThis.fetch = async (input) => {
        requests += 1;
        assert.equal(String(input), 'https://www.avvatrade.org/api/market/price');
        return new Response(JSON.stringify(snapshot), { status: 200 });
    };

    try {
        const marketData = new MarketDataService();
        assert.deepEqual(await marketData.marketPrices(), snapshot);
        assert.deepEqual(await marketData.marketPrices(), snapshot);
        assert.equal(requests, 1);
    } finally {
        globalThis.fetch = previousFetch;
    }
});

test('Twelve Data quotes are validated and briefly cached', async () => {
    const envKeys = ['MONGODB_URI', 'REDIS_URL', 'JWT_SECRET', 'RECOVERY_SECRET', 'TWELVE_DATA_API_KEY'] as const;
    const previousEnv = new Map(envKeys.map(key => [key, process.env[key]]));
    const previousFetch = globalThis.fetch;
    process.env.MONGODB_URI = 'mongodb://localhost/test';
    process.env.REDIS_URL = 'redis://localhost:6379';
    process.env.JWT_SECRET = 'a'.repeat(64);
    process.env.RECOVERY_SECRET = 'b'.repeat(64);
    process.env.TWELVE_DATA_API_KEY = 'test-key';

    let requests = 0;
    globalThis.fetch = async (input) => {
        assert.ok(input instanceof URL);
        const url = input;
        requests += 1;
        assert.equal(url.origin, 'https://api.twelvedata.com');
        assert.equal(url.pathname, '/price');
        assert.equal(url.searchParams.get('symbol'), 'EUR/USD');
        assert.equal(url.searchParams.get('apikey'), 'test-key');
        return new Response(JSON.stringify({ price: '1.08125' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
        });
    };

    try {
        const marketData = new MarketDataService();
        const quote = await marketData.quote('eur/usd');
        const cachedQuote = await marketData.quote('EUR/USD');
        assert.equal(quote.price, 1.08125);
        assert.equal(quote.ticker, 'EUR/USD');
        assert.equal(cachedQuote.price, quote.price);
        assert.equal(requests, 1);

        globalThis.fetch = async () => new Response(JSON.stringify({
            status: 'error',
            code: 400,
            message: 'Invalid symbol',
        }), { status: 200 });
        await assert.rejects(new MarketDataService().quote('INVALID'), BadGatewayException);
    } finally {
        globalThis.fetch = previousFetch;
        for (const [key, value] of previousEnv) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
});
