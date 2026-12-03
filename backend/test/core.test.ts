import assert from 'node:assert/strict';
import test from 'node:test';
import { pageOf } from '../src/common/pagination/pagination.util';
import { checkPassword, hashPassword, mac, phrase, positions } from '../src/common/utils/crypto.util';
import { display, move, units, usdCents, parseUsdCents, formatUsd, unitsFromUsd } from '../src/common/utils/money.util';
test('12 words and independent samples', () => { const a = Array.from({ length: 100 }, phrase); assert.equal(new Set(a).size, a.length); assert.ok(a.every(p => p.split(' ').length === 12)); assert.equal(new Set(positions()).size, 3); assert.notEqual(mac('key', a[0]), mac('key', a[1])); });
test('exact amounts and reservation', () => { assert.equal(display(units('0.000000000000000001', 'ETH'), 'ETH'), '0.000000000000000001'); assert.equal(usdCents(units('0.01', 'BTC'), 'BTC'), 60000n); assert.throws(() => units('0.000000001', 'BTC')); assert.throws(() => units('0', 'BTC')); assert.deepEqual(move({ available: '100', reserved: '0', invested: '0' }, { available: -90n, reserved: 90n }), { available: '10', reserved: '90', invested: '0' }); assert.throws(() => move({ available: '100', reserved: '0', invested: '0' }, { available: -101n })); });
test('pagination', () => { assert.equal(pageOf(Array.from({ length: 31 }, (_, i) => i), 4).data.length, 1); assert.equal(pageOf([1], 1).pagination.limit, 10); });
test('scrypt password', async () => { const a = await hashPassword('sample-passphrase-long'); assert.equal(await checkPassword('sample-passphrase-long', a), true); assert.equal(await checkPassword('wrong', a), false); });

test('USD request conversion at fixed sandbox rates', () => { for (const a of ['BTC','ETH','USDT'] as const) { for (const value of ['0.01','100','500.25','100000000000.99']) { const c = parseUsdCents(value), n = unitsFromUsd(c, a); assert.equal(usdCents(n, a), c); assert.ok(usdCents(n-1n, a) < c); } } assert.equal(formatUsd(parseUsdCents('500')), '500.00'); for (const v of ['0','-1','1.001','1e3','NaN']) assert.throws(() => parseUsdCents(v)); });
