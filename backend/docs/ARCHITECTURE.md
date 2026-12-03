# Backend architecture — v1.1

This is the refactored version of the original Trade Lab sandbox, not a new API or a real-money platform.

## Request path

```text
Next.js -> Nest controller -> DTO validation pipe -> feature service
         -> native MongoDB document model / database service
         -> Redis cache service (catalogue reads only)
```

Guards authenticate sessions and authorize administrator routes before controller execution. Controllers handle HTTP concerns; services implement business rules. MongoDB remains authoritative for simulated balances. Admin controllers call feature services instead of duplicating financial logic.

| Module | Responsibility | Collections |
|---|---|---|
| auth | Registration, recovery challenge, login, refresh, logout | users, sessions |
| users | Profile and account status | users |
| wallets | Exact amounts and atomic movements | wallets, transactions |
| deposits | Draft, submission, admin review | deposits |
| deposit-addresses | Shared non-payable demo labels | addresses |
| withdrawals | Reserve, review, complete or release | withdrawals |
| investment-plans | Plan CRUD and catalogue | plans |
| investments | Demo allocation and closure | investments |
| expert-traders | Fictional profiles and following | traders, followers |
| copy-trading | Demo subscriptions and closure | copies |
| transactions | User/admin history | transactions |
| audit | Admin audit events | audit |
| dashboard | User overview | aggregation only |
| admin | Admin controllers and overview | aggregation only |
| health | Liveness endpoint | none |
| catalog | Shared plan/trader CRUD and cache coordination | plans, traders |
| allocations | Shared investment/copy allocation logic | investments, copies |

## DTOs and models

DTOs are concrete TypeScript classes with static Zod schemas. `DtoValidationPipe` rejects invalid input, normalizes supported fields and creates a DTO instance. `ApiDto` generates the Swagger request schema from the same validator. Update plan/trader DTOs intentionally require the full payload, matching the existing frontend contract. The list DTO validates a positive page number, optional status/search; the database always returns at most 10 rows.

The `models/` folders contain typed native MongoDB document interfaces. They describe persisted data, not HTTP payloads. The database service provides generic typed collections; the records service supplies scoped lookups and pagination. Database indexes are initialized centrally. The models are not Mongoose schemas and do not introduce an ODM or a migration.

## Shared infrastructure

- `DatabaseModule`: MongoClient, transaction boundary, indexes and pagination; `RecordsService` handles record queries.
- `RedisModule`: `CacheService` handles rate limiting, catalogue TTLs, lock ownership, stampede reduction and invalidation. Plan TTL is 864000 seconds. No balance caching.
- `AuthModule`: exports authentication/authorization guards and their dependencies. Account recovery phrases are synthetic application words, not external wallet seeds.
- `AdminModule`: imports feature modules and registers separate admin controllers with both guards. No public admin registration.
- `CatalogModule` and `AllocationsModule`: internal shared logic with no HTTP controllers. They avoid duplicating catalogue and wallet movement rules.

## Deployment

The existing Vercel entrypoint, Dockerfile, Docker Compose and `.env.example` remain. The CLI scripts moved to `src/scripts/`; npm command names are unchanged. No workers, scheduled tasks, WebSocket, 2FA or notifications. No actual cryptocurrency addresses or trade execution. See README and API.md for startup and routes.

## v1.3 additions
- `infrastructure/mail`: Nodemailer SMTP transport and escaped HTML/plain text templates.
- `auth/services/password-reset.service.ts`: HMAC reset token, TTL collection and transactional session revocation.
- `withdrawals`: direct submission, transactional reservation and post-commit SSE publication.
- `users`: optional fictional payment-method enum; no actual card data.
