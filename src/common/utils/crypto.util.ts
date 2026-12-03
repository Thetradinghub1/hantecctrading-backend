import { createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
const derive = (p: string, salt: string, len: number) => new Promise<Buffer>((resolve, reject) => scrypt(p, salt, len, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) => err ? reject(err) : resolve(key)));
// Independent synthetic word vocabulary. NOT the BIP39 word list or a wallet seed.
const left = 'amber apple aqua arctic autumn azure bamboo birch bloom blue brave bright cedar cherry clear cloud coral cosmic dawn deep desert dew dusk earth elm fern fire floral frost gold green hazel'.split(' ');
const right = 'arch bay beam bell bird bridge brook candle canyon cave coast comet crane creek crown delta dune eagle echo ember field finch flame forest fox garden gate gem glade grove harbor hawk hill island jade kite lake leaf light lily maple meadow moon moss nest oak ocean olive orchid otter pearl peak pine pond quartz rain reef ridge river rose sage shore sky snow'.split(' ');
export function phrase() { return Array.from({ length: 12 }, () => left[randomInt(left.length)] + right[randomInt(right.length)]).join(' '); }
export function positions(sorted = true) {
    const p = new Set<number>();
    while (p.size < 3)
        p.add(randomInt(1, 13));
    const selected = [...p];
    return sorted ? selected.sort((a, b) => a - b) : selected;
}
export const normalizePhrase = (s: string) => s.trim().toLowerCase().split(/\s+/).join(' ');
export const mac = (secret: string, value: string) => createHmac('sha256', secret).update(value).digest('hex');
export function equal(a: string, b: string) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); }
export async function hashPassword(p: string) { const salt = randomBytes(16).toString('hex'); const key = await derive(p, salt, 64) as Buffer; return `${salt}:${key.toString('hex')}`; }
export async function checkPassword(p: string, h: string) {
    const [salt, key] = h.split(':');
    if (!salt || !key)
        return false;
    return equal((await derive(p, salt, 64) as Buffer).toString('hex'), key);
}
