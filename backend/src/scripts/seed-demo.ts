import 'dotenv/config';
import { assets } from '../common/utils/money.util';
import { DatabaseService } from '../infrastructure/database/database.service';
import { RecordsService } from '../infrastructure/database/records.service';
import { CacheService } from '../infrastructure/redis/cache.service';
import { AuditService } from '../modules/audit/services/audit.service';
import { CatalogService } from '../modules/catalog/services/catalog.service';
import { DepositAddressesService } from '../modules/deposit-addresses/services/deposit-addresses.service';
async function run() {
    const db = new DatabaseService(), cache = new CacheService();
    try {
        await db.init();
        const u = await db.c('users').findOne({ email: process.env.ADMIN_EMAIL?.trim().toLowerCase(), role: 'admin', status: 'active' });
        if (!u)
            throw Error('Create the administrator first; set ADMIN_EMAIL');
        const a = { id: u._id, role: 'admin' as const, email: u.email, fullName: u.fullName, sid: 'cli' };
        const records = new RecordsService(db);
        const audit = new AuditService(db, records);
        const addresses = new DepositAddressesService(db, audit);
        const catalog = new CatalogService(db, records, cache, audit);
        for (const asset of assets)
            if (!await db.c('addresses').findOne({ asset }))
                await addresses.setAddress(a, asset, { label: `DEMO-${asset}-LAB-001`, active: true });
        const plans = [
            { legacyName: 'Bronze demo', name: 'Bronze', durationDays: 7, roiPercent: 12, minAmountUSD: 1000, maxAmountUSD: 4999, assets: ['Stocks', 'Forex'], ticker: 'FOREX', side: 'BUY' as const, isActive: true },
            { legacyName: 'Elite demo', name: 'ELITE 1', durationDays: 7, roiPercent: 10.5, minAmountUSD: 0, maxAmountUSD: 100000, assets: ['XAUUSD'], ticker: 'XAUUSD', side: 'SELL' as const, isActive: true },
            { legacyName: 'Gold demo', name: 'Gold', durationDays: 21, roiPercent: 28.25, minAmountUSD: 25000, maxAmountUSD: 80000, assets: ['Crypto', 'Oil', 'Gold'], ticker: 'ELITE 1', side: 'BUY' as const, isActive: true },
            { legacyName: 'Pro demo', name: 'Pro IV', durationDays: 30, roiPercent: 35, minAmountUSD: 100000, maxAmountUSD: 500000, assets: ['Diversified Portfolio'], ticker: 'Commodities', side: 'SELL' as const, isActive: true },
            { legacyName: 'Silver demo', name: 'Silver', durationDays: 5, roiPercent: 15.25, minAmountUSD: 0, maxAmountUSD: 12000, assets: ['XAUUSD', 'ETHUSD', 'GBPUSD'], ticker: 'XAGUSD', side: 'BUY' as const, isActive: true },
        ];
        for (const { legacyName, ...plan } of plans) {
            const existing = await db.c('plans').findOne({ name: { $in: [plan.name, legacyName] } });
            if (existing)
                await catalog.saveCatalog(a, 'plans', plan, existing._id);
            else
                await catalog.saveCatalog(a, 'plans', plan);
        }
        const traders = [
            {
                legacyName: 'Demo Profile A', name: 'Carol Ace', specialization: 'Multi-asset',
                percentageChange: 22.5, winRate: 71, risk: 'low' as const, tradeStyle: 'Trend following',
                description: 'A simulated multi-asset trader focused on trend direction, disciplined entries, and measured position sizing.',
            },
            {
                legacyName: 'Demo Profile B', name: 'Alice Pro', specialization: 'Crypto',
                percentageChange: 20.3, winRate: 68, risk: 'high' as const, tradeStyle: 'Momentum trading',
                description: 'A simulated crypto specialist focused on momentum setups and shorter-term market moves.',
            },
            {
                legacyName: 'Demo Profile C', name: 'Bob Master', specialization: 'Forex',
                percentageChange: 18.7, winRate: 74, risk: 'medium' as const, tradeStyle: 'Swing trading',
                description: 'A simulated forex trader focused on swing opportunities and multi-session technical setups.',
            },
            {
                legacyName: 'Demo Profile D', name: 'David Quant', specialization: 'Stocks',
                percentageChange: 16.1, winRate: 65, risk: 'medium' as const, tradeStyle: 'Quantitative',
                description: 'A simulated equities trader using quantitative signals and diversified exposure.',
            },
        ];
        for (const { legacyName, ...trader } of traders) {
            const existing = await db.c('traders').findOne({ name: { $in: [trader.name, legacyName] } });
            const payload = {
                ...trader,
                active: true,
            };
            if (existing)
                await catalog.saveCatalog(a, 'traders', payload, existing._id);
            else
                await catalog.saveCatalog(a, 'traders', payload);
        }
        console.log('Demo catalogue initialized. No balances credited and no real addresses created.');
    }
    finally {
        await cache.onModuleDestroy();
        await db.onModuleDestroy();
    }
}
run().catch(e => { console.error('Demo setup failed:', e instanceof Error ? e.message : 'Unknown'); process.exitCode = 1; });
