# Trade Lab — NestJS backend

**Financial simulation.** This is a working-source prototype for testing workflows, not a real brokerage, exchange, wallet, or payment service. It can fetch market quotes from Twelve Data when configured, but has no trade execution, chain connectivity, payment keys, actual receiving addresses, real trader performance, or profit distribution. Deposit labels use the `DEMO-...` format. Withdrawal destinations are recorded as user-supplied text. Do not use customer funds or real personal details. Do not use any external wallet recovery phrase.

## Stack
NestJS 11, TypeScript, MongoDB native driver, ioredis (Redis), Zod, JWT, native scrypt, Swagger. No workers, cron, WebSocket, 2FA, verification email or notifications. Feature-based NestJS modules with dedicated controllers, services, DTO classes and native MongoDB document models. Shared catalogue and allocation logic lives in internal modules. DTOs use a Zod-backed Nest validation pipe; no Mongoose or class-validator dependency.

## Local installation (Node 22+, Docker optional)
1. Extract this ZIP and open its root folder in your terminal.
2. `npm install`
3. Copy `.env.example` to `.env` (`Copy-Item .env.example .env` in PowerShell, `cp .env.example .env` in Bash).
4. Run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` twice and paste different outputs into JWT_SECRET and RECOVERY_SECRET. Keep both secrets private and stable. Set `TWELVE_DATA_API_KEY` from your Twelve Data account to enable investment quotes. Do not commit `.env`.
5. Start local MongoDB and Redis: `docker compose up -d mongo redis`. Wait for `docker compose ps` to show MongoDB healthy. MongoDB must be a replica set because balances and ledger movements are written in transactions. Alternatively use Atlas and a reachable Redis service; set both URIs in `.env`. Choose a dedicated sandbox database.
6. Set `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 12 characters), `ADMIN_NAME` in `.env`. Run `npm run admin:create` once. No default administrative credentials or public admin-registration endpoint exist. Remove ADMIN_PASSWORD from `.env` afterwards. To add fictional plans/profiles/shared test labels, leave ADMIN_EMAIL configured and run `npm run seed:demo` (optional). Seed is a manual setup command, not a scheduled task. It never credits balances. Alternatively configure everything through the admin frontend.
7. `npm run dev` → http://localhost:3001. Swagger: http://localhost:3001/docs. Health: http://localhost:3001/api/v1/health.
8. Run the separate frontend according to its README. No Postman needed.

`npm run build`, `npm start`, `npm run typecheck`, `npm test` are available. No lockfile is provided because this generation environment could not access the npm registry. Run npm install to create package-lock.json, then commit it after verifying dependencies. For reproducibility use npm ci after generating that lockfile.

## Docker
`docker compose --profile full up -d --build` runs API, Mongo and Redis together after configuring `.env`. Local host ports are bound to loopback. The admin creation command can still run on host with the provided direct-connection URI after containers are healthy. The backend Dockerfile uses Node 22 and a non-root runtime. `docker compose down` stops services; `down -v` deletes test data (avoid unless intentional). Local database/Redis lack passwords and must not be publicly exposed. For remote deploys use authenticated/TLS services.

## Backend ping

`GET /` returns `{"ok":true}`. On Render, the backend pings its public URL as soon as the server starts listening and every 15 seconds after that. It uses `BACKEND_BASE_URL` when set, then Render's `RENDER_EXTERNAL_URL`, then the local server URL. The timer stops when the server shuts down. The startup timer is disabled inside Vercel Functions.

## Vercel
Nest entrypoint is `src/main.ts`; use the NestJS framework preset/automatic detection, Node 22, no custom output directory. Native support: https://vercel.com/docs/frameworks/backend/nestjs . Dockerfile is for alternate container/local hosting, not used by Vercel. Import the backend repo as its own Vercel project. Set MONGODB_URI, MONGODB_DB, REDIS_URL (TLS TCP connection, e.g. rediss://...; not REST URL/token), JWT_SECRET, RECOVERY_SECRET, `TWELVE_DATA_API_KEY`, and COOKIE_SECURE=true. Use a dedicated Atlas database and a regional Redis instance near the function region. Configure Atlas network access with the narrowest practical egress policy; do not expose an unauthenticated DB. Run the manual admin setup with these credentials from a trusted local terminal, not from a public route. Do not put ADMIN_PASSWORD on Vercel. Use a separate frontend project with its API_BASE_URL set to the backend HTTPS URL before build. The frontend rewrites /api/v1 requests to backend, preserving same-origin cookies. No permissive CORS. Ensure the proxy forwards Set-Cookie and request cookies; smoke-test both login and refresh after deployment. Vercel, Atlas, Redis and browser integration have not been live-tested in this environment. Protect the trial deployment from public access and use only test data.

## Design and security notes
- Roles and account status come from MongoDB, not client input. User-owned records are scoped by user ID. Admin guard protects admin routes. Session lookup on each authenticated request enables revocation. Refresh tokens are hashed and rotated, access cookies expire after 15 minutes, refresh session 7 days. Parallel refresh from separate tabs may require sign-in. Cookies are HTTP-only, same-site Lax, secure on Vercel. Withdrawal submissions require JSON. Other mutations require a custom request header. Direct browser access is enabled for `http://localhost:3000`. Backend sets no-store for responses.
- Recovery phrases contain 12 application words stored in MongoDB. Signed-in users can retrieve their own words. Existing users with a legacy fingerprint can restore their phrase by submitting the original words. Phrase recovery changes the password, revokes sessions, and rotates the phrase.
- Password hashing: native salted scrypt (N=32768, r=8, p=3), chosen to avoid native-addon issues on Vercel. Redis auth/write rate limiting. IP-based counters use the request connection IP as seen by the framework; validate trusted proxy configuration for the deployment. Do not treat this prototype as audited security or use for production financial accounts.
- All amounts stored as exact atomic-unit decimal strings (BTC 8, ETH 18, USDT 6); BigInt arithmetic avoids floating-point wallet mutations. USD cents for demo plan limits and fixed demo wallet valuation rates; no real money conversion. Investment quotes are fetched from Twelve Data using each plan's ticker; configure `TWELVE_DATA_API_KEY`. Mongo transactions cover each movement, request status and immutable movement entry. Journal operation IDs uniquely protect state transitions and double approval. This is an auditable wallet movement log, not a full general-ledger double-entry accounting implementation. User create requests are not fully idempotent across arbitrary client retries; avoid retrying successful creations blindly. Reconciliation, real-money custody, independent security review and compliance are out of scope.
- Shared deposit labels are deliberately not payable addresses. New drafts snapshot current label; submit uses the existing internal UUID and no user-entered reference. Admin approval creates simulated funds. Submitting a withdrawal reserves simulated funds and creates a pending request. Admin approval and simulated completion are separate. Reject before completion releases reservation. No transfer happens. Investment and copy allocation lock demo funds; manual closure returns only principal; no automatic yields.
- Plans cached 864000 seconds / 10 days, traders 86400 seconds; read-through cached catalogue up to 1000 records, sliced into pages of 10. Larger lists fall back to database pagination. Redis SET NX expiry lock, double-check, randomized wait and owner-checked Lua population/release reduce stampedes. Admin writes use same lock, pre-invalidate and set dirty marker, commit update, then clear keys. If an admin mutation crashes or Redis cleanup fails, dirty marker causes DB reads until next successful catalogue edit; verify data before retrying a possibly committed write. TTL and lock behavior are not a formal distributed consistency guarantee under long stalls or Redis data loss. Redis unavailable → catalogue reads can fall back, mutation/auth rate limiting fails closed. Deposit labels and financial records are deliberately uncached. Use a dedicated Redis instance/database and noeviction for predictable behavior.
- Date-based sorting with _id tie-break, fixed 10 per page. Most lists support status filtering; admin user search escapes regex. DB bootstrap creates unique and query indexes.
- Email password reset and best-effort admin deposit notifications are available in v1.3. No background jobs or trade execution. Twelve Data provides market quotes when configured; it does not connect to a broker or execute orders. Expert trader performance fields are administrator-supplied simulation data. Copier counts come from active copy allocations.

## Source layout (v1.1)

```text
src/
  app.module.ts
  main.ts
  config/
  common/
    decorators/
    guards/
    interfaces/
    models/
    pagination/dto/
    utils/
    validation/
  infrastructure/
    database/
    redis/
  modules/
    auth/
    users/
    dashboard/
    wallets/
    deposits/
    withdrawals/
    deposit-addresses/
    investment-plans/
    investments/
    expert-traders/
    copy-trading/
    transactions/
    audit/
    admin/
    health/
    catalog/       # internal shared catalogue logic
    allocations/   # internal shared allocation logic
  scripts/
```

Feature modules have `controllers/`, `services/`, `dto/`, and `models/` where relevant. Read-only aggregation modules do not have artificial database models or request DTOs. Admin controllers are grouped under `modules/admin/controllers/` and inject the same feature services as user controllers. Native MongoDB document interfaces are used with the driver, not Mongoose schemas. Runtime request validation is performed by `DtoValidationPipe` using each DTO's Zod schema; Swagger body documentation comes from that same schema. `ListQueryDto` validates page, status and search. Collection names, UUIDs, cookies and environment variables remain unchanged. v1.2 changes funding request payloads; deploy both v1.2 projects together. Historical records are retained, no database migration is required. See `docs/ARCHITECTURE.md` for module responsibilities.

`npm run test:architecture` builds the project, initializes the Nest application without connecting to external services, and checks Swagger route and DTO metadata. `npm test` runs utility and DTO tests. See TEST_STATUS.md for checks actually executed.

## v1.3 upgrade — email and verification
Use matching v1.3 frontend and backend together. Keep the existing database and secrets. Install dependencies again. The backend creates a TTL index for reset links automatically; no manual migration or reseed is required. See backend `docs/V1.3.md` for SMTP setup and manual test steps. Existing admin approval/completion behavior remains unchanged.

## Consolidated v1.3 + SSE distribution
Use the routes in `docs/API.md` for direct withdrawal submission and `docs/SSE.md` for the authenticated `GET /api/v1/withdrawals/events` stream.
