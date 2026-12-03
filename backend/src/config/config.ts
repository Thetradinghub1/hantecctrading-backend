import 'dotenv/config';
export function config() {
    const required = (k: string) => {
        const v = process.env[k];
        if (!v)
            throw new Error(`Missing ${k}`);
        return v;
    };
    const secret = (k: string) => {
        const v = required(k);
        if (!/^[a-f0-9]{64,}$/i.test(v))
            throw new Error(`${k}: generate >=32 random bytes as hex`);
        return v;
    };
    const jwt = secret('JWT_SECRET'), recovery = secret('RECOVERY_SECRET');
    if (jwt === recovery)
        throw new Error('Secrets must differ');
    return { mongo: required('MONGODB_URI'), db: process.env.MONGODB_DB || 'trade_lab', redis: required('REDIS_URL'), jwt, recovery, twelveDataApiKey: process.env.TWELVE_DATA_API_KEY?.trim() || undefined, secure: process.env.VERCEL === '1' || process.env.COOKIE_SECURE === 'true', port: Number(process.env.PORT || 3001) };
}
