import "dotenv/config";
import { randomUUID } from "node:crypto";
import type { Row } from "../common/models/base.model";
import { assets } from "../common/utils/money.util";
import { hashPassword } from "../common/utils/crypto.util";
import { email as emailSchema, parse, password as passwordSchema } from "../common/validation/validation";
import { DatabaseService } from "../infrastructure/database/database.service";
import { RecordsService } from "../infrastructure/database/records.service";
import { CacheService } from "../infrastructure/redis/cache.service";
import { AuditService } from "../modules/audit/services/audit.service";
import { CatalogService } from "../modules/catalog/services/catalog.service";
import { DepositAddressesService } from "../modules/deposit-addresses/services/deposit-addresses.service";
import { MarketTickerCategory } from "../modules/market-tickers/models/market-ticker.model";

/**
 * One command sets up a fresh database: the administrator, market prices, deposit
 * addresses, investment plans and expert traders. Nothing here runs when the server starts.
 *
 *   npm run seed          adds anything that is missing, never overwrites
 *   npm run seed:reset    first deletes all plans and traders, then adds these again
 *
 * Needs ADMIN_EMAIL in .env. ADMIN_PASSWORD (12+ characters) is only needed the first time,
 * while the administrator does not exist yet. Remove it from .env afterwards.
 */
async function run() {
    const reset = process.argv.includes("--reset");
    const db = new DatabaseService(), cache = new CacheService();
    try {
        const adminEmail = parse<string>(emailSchema, process.env.ADMIN_EMAIL);
        await db.init();

        // 1. Administrator
        let u = await db.c("users").findOne({ email: adminEmail });
        if (u && (u.role !== "admin" || u.status !== "active"))
            throw Error(`${adminEmail} already exists but is not an active administrator`);
        if (!u) {
            const adminPassword = parse<string>(passwordSchema, process.env.ADMIN_PASSWORD);
            await db.c("users").insertOne({
                _id: randomUUID(), email: adminEmail,
                fullName: process.env.ADMIN_NAME || "Sandbox Administrator",
                passwordHash: await hashPassword(adminPassword),
                role: "admin", status: "active", createdAt: new Date(),
            });
            u = await db.c("users").findOne({ email: adminEmail });
            console.log(`Administrator ${adminEmail} created. Remove ADMIN_PASSWORD from your .env.`);
        }
        else console.log(`Administrator ${adminEmail} already exists.`);
        if (!u) throw Error("Administrator could not be loaded");

        const a = { id: u._id, role: "admin" as const, email: u.email, fullName: u.fullName, sid: "cli" };
        const records = new RecordsService(db);
        const audit = new AuditService(db, records);
        const addresses = new DepositAddressesService(db, audit);
        const catalog = new CatalogService(db, records, cache, audit);

        if (reset) {
            const p = await db.c("plans").deleteMany({});
            const t = await db.c("traders").deleteMany({});
            console.log(`Removed ${p.deletedCount} plans and ${t.deletedCount} traders`);
        }

        // 2. One current price per market category (only inserted when missing)
        const prices: Record<MarketTickerCategory, number> = {
            [MarketTickerCategory.FOREX]: 3214.37,
            [MarketTickerCategory.XAUUSD]: 3487.62,
            [MarketTickerCategory.BTCUSD]: 3485.31,
            [MarketTickerCategory.ELITE_1]: 3891.45,
            [MarketTickerCategory.COMMODITIES]: 3712.83,
        };
        for (const category of Object.values(MarketTickerCategory)) {
            if (await db.c("market_tickers").findOne({ category })) continue;
            const now = new Date();
            await db.c("market_tickers").insertOne({
                _id: randomUUID(), category, price: prices[category], change: 0,
                isActive: true, updatedBy: "system:seed", createdAt: now, updatedAt: now,
            } as Row);
        }

        // 3. Deposit addresses
        for (const asset of assets)
            if (!await db.c("addresses").findOne({ asset }))
                await addresses.setAddress(a, asset, { label: `DEMO-${asset}-LAB-001`, active: true });

        // 4. Investment plans
        const plans = [
            { name: "Bronze", durationDays: 7, roiPercent: 12, minAmountUSD: 1000, maxAmountUSD: 4999, assets: ["Stocks", "Forex"], ticker: "FOREX", side: "BUY" as const, isActive: true },
            { name: "ELITE 1", durationDays: 7, roiPercent: 10.5, minAmountUSD: 0, maxAmountUSD: 100000, assets: ["XAUUSD"], ticker: "XAUUSD", side: "BUY" as const, isActive: true },
            { name: "Gold", durationDays: 21, roiPercent: 28.25, minAmountUSD: 25000, maxAmountUSD: 80000, assets: ["Crypto", "Oil", "Gold"], ticker: "ELITE 1", side: "BUY" as const, isActive: true },
            { name: "Pro IV", durationDays: 30, roiPercent: 35, minAmountUSD: 100000, maxAmountUSD: 500000, assets: ["Diversified Portfolio"], ticker: "Commodities", side: "BUY" as const, isActive: true },
            { name: "Silver", durationDays: 5, roiPercent: 15.25, minAmountUSD: 0, maxAmountUSD: 12000, assets: ["BTCUSD", "ETHUSD", "GBPUSD"], ticker: "BTCUSD", side: "BUY" as const, isActive: true },
        ];
        for (const plan of plans) {
            const existing = await db.c("plans").findOne({ name: plan.name });
            if (existing)
                await catalog.saveCatalog(a, "plans", plan, existing._id);
            else
                await catalog.saveCatalog(a, "plans", plan);
        }

        // 5. Expert traders
        const traders = [
            {
                name: "Carol Ace", specialization: "Multi-asset",
                percentageChange: 22.5, winRate: 71, risk: "low" as const, tradeStyle: "Trend following",
                description: "A simulated multi-asset trader focused on trend direction, disciplined entries, and measured position sizing.",
            },
            {
                name: "Alice Pro", specialization: "Crypto",
                percentageChange: 20.3, winRate: 68, risk: "high" as const, tradeStyle: "Momentum trading",
                description: "A simulated crypto specialist focused on momentum setups and shorter-term market moves.",
            },
            {
                name: "Bob Master", specialization: "Forex",
                percentageChange: 18.7, winRate: 74, risk: "medium" as const, tradeStyle: "Swing trading",
                description: "A simulated forex trader focused on swing opportunities and multi-session technical setups.",
            },
            {
                name: "David Quant", specialization: "Stocks",
                percentageChange: 16.1, winRate: 65, risk: "medium" as const, tradeStyle: "Quantitative",
                description: "A simulated equities trader using quantitative signals and diversified exposure.",
            },
        ];
        for (const trader of traders) {
            const existing = await db.c("traders").findOne({ name: trader.name });
            const payload = { ...trader, active: true };
            if (existing)
                await catalog.saveCatalog(a, "traders", payload, existing._id);
            else
                await catalog.saveCatalog(a, "traders", payload);
        }
        console.log("Seed complete.");
    }
    finally {
        await cache.onModuleDestroy();
        await db.onModuleDestroy();
    }
}
run().catch(e => { console.error("Seed failed:", e instanceof Error ? e.message : "Unknown"); process.exitCode = 1; });