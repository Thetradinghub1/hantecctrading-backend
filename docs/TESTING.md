# Manual browser acceptance checklist

## Setup
Start backend + frontend, create administrator with CLI, optionally seed fictional data. Use two browser profiles (normal and private) for simultaneous user/admin sessions. Test-only data. Swagger at backend `/docs` supplements the browser UI.

1. Register two separate test emails. Confirm 12 app words are displayed, both phrases differ, and three distinct positions are requested. Enter a wrong word then correct words. Dashboard opens and all 3 wallets are zero. Sign in again after logout; phrase is not displayed on normal sign-in.
2. Admin: ensure all 3 shared demo labels enabled. Change one label and create a new user deposit draft; existing draft retains prior label. A real receiving address must be rejected.
3. User: choose USDT, enter $1000, continue to the configured test wallet address, then submit without a reference. Balance remains zero until admin approval. Approve, reload dashboard. Expect 1000 USDT. Repeat approval through API → 409; no double credit. Repeated submission of the same pending draft must not create a new record or credit. Repeat with BTC and ETH using USD amounts.
4. User: withdrawal $100 using USDT and TRON (TRC20) to wallet_12345, verify the request is pending and the balance shows available 900 / reserved 100. Admin reject → 1000 / 0. Second withdrawal: approve then complete demo, available 900 / reserved 0. No external payment occurs. Test withdrawal exceeding balance; expect 400. Two overlapping requests whose total exceeds available funds must not both succeed; verify balances and ledger.
5. Admin creates a plan min $10 max $1000. User opens catalogue, verify it is displayed. Edit or delete the plan via admin, reload the catalogue, and verify the updated results. Verify a deleted plan is absent from MongoDB and that any existing investment on that plan can be closed. Redis CLI TTL for `trade-lab:plans:data` near 864000 after population. Use local Redis `MONITOR` only in controlled dev to inspect lock/cache behavior; don't expose logs or auth secrets. Clear test cache key and issue concurrent reads; one lock winner normally refills. Redis outage: auth/mutation fails closed, catalogue read may fall back. Check dirty marker behavior after simulated cache cleanup failure. No guaranteed consistency under Redis data loss.
6. User allocates 50 USDT to demo plan; available decreases/invested increases, plan snapshot stays unchanged if admin edits. Admin closes demo position; only principal returned. Create fictional profile, follow, unfollow, start and stop demo copy subscription. No real trade or profit is generated.
7. Create >10 demo records and test page 2, filters/admin search, and stable sorting. User should never see other user records or admin operations. Verify non-admin calling `/admin/users` yields 403. Suspended user sessions revoked. Verify malformed UUID, body with extra role field, zero/negative/excess precision amounts and blank destinations and mismatched networks fail.
8. Change profile/password; old sessions revoked. Recover using full app phrase; new phrase generated, old phrase invalid, confirm positions. Do not use real wallet phrase.
9. Test from Vercel frontend origin; check cookies Secure+HttpOnly, refresh rotation after 15 minutes, no real wallet labels, HTTPS, CORS not permissive, mutation without required header 403, no secrets in response or console. Verify DB and Redis connections and logs.

Included unit tests cover word count and random samples, exact crypto amount conversion, balance reservation, pagination, scrypt round-trip. They are not end-to-end or penetration tests. See TEST_STATUS.md for actual validation performed when packaging.

## Automated checks after installing dependencies

- `npm run build` — compile all feature modules.
- `npm test` — utility and DTO validation tests.
- `npm run test:architecture` — compile, initialize Nest without connecting to external services, and compare generated Swagger paths with the original 65-route contract. This also checks module dependency wiring.
- `npm run dev` — start API with real sandbox MongoDB and Redis services, then run the browser acceptance checklist above.

See `V1.3.md` for new email and verification tests.
