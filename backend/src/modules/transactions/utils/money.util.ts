export const assets = ['BTC', 'ETH', 'USDT'] as const;
export type Asset = typeof assets[number];
export const scales: Record<Asset, number> = { BTC: 8, ETH: 18, USDT: 6 };
export const networks = { BTC: 'Bitcoin Native', ETH: 'Ethereum (ERC20)', USDT: 'TRON (TRC20)' } as const;
export function units(value: string, asset: Asset): bigint {
    const scale = scales[asset];
    if (!/^\d{1,12}(\.\d{1,18})?$/.test(value))
        throw new Error('Invalid amount');
    const [w, f = ''] = value.split('.');
    if (f.length > scale)
        throw new Error(`Maximum ${scale} decimal places`);
    const n = BigInt(w) * 10n ** BigInt(scale) + BigInt(f.padEnd(scale, '0') || '0');
    if (n <= 0n)
        throw new Error('Amount must be positive');
    return n;
}
export function display(n: string | bigint, asset: Asset) { const scale = scales[asset], v = BigInt(n); const base = 10n ** BigInt(scale); return `${v / base}.${(v % base).toString().padStart(scale, '0')}`; }
export const demoPrices: Record<Asset, bigint> = { BTC: 60000n, ETH: 3000n, USDT: 1n };
// USD cents; fixed pedagogical rates only, no real pricing or trade execution.
export const usdCents = (n: bigint, a: Asset) => n * demoPrices[a] * 100n / (10n ** BigInt(scales[a]));
export function move(w: {
    available: string;
    reserved: string;
    invested: string;
}, delta: {
    available?: bigint;
    reserved?: bigint;
    invested?: bigint;
}) {
    const next = { ...w };
    for (const k of ['available', 'reserved', 'invested'] as const) {
        const n = BigInt(w[k]) + (delta[k] ?? 0n);
        if (n < 0n)
            throw new Error('Insufficient balance');
        next[k] = n.toString();
    }
    return next;
}

// Convert a USD request to atomic demo units, rounding up to the smallest unit.
// Fixed sandbox prices are not suitable for actual payments.
export function parseUsdCents(value: string): bigint {
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(value)) throw new Error('Enter a USD amount with at most two decimal places');
    const [whole, fraction = ''] = value.split('.');
    const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
    if (cents <= 0n) throw new Error('Amount must be positive');
    return cents;
}
export function formatUsd(cents: bigint): string { return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`; }
// USD value ("12.34") of a stored decimal asset amount such as "0.01000000", at the fixed demo prices.
// Never throws: zero, malformed or missing amounts return "0.00".
export function usdFromAmount(amount: string | undefined, asset: Asset): string {
    if (typeof amount !== 'string' || !/^\d+(\.\d+)?$/.test(amount) || !(asset in demoPrices))
        return '0.00';
    const scale = scales[asset];
    const [whole, fraction = ''] = amount.split('.');
    const atomic = BigInt(whole) * 10n ** BigInt(scale) + BigInt(fraction.padEnd(scale, '0').slice(0, scale));
    return formatUsd(usdCents(atomic, asset));
}
export function unitsFromUsd(cents: bigint, asset: Asset): bigint {
    const denominator = demoPrices[asset] * 100n;
    return (cents * 10n ** BigInt(scales[asset]) + denominator - 1n) / denominator;
}