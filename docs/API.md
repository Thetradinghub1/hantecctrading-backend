# REST API v1 — Trade Lab (backend v1.2)

All v1 routes are retained. Funding request payloads changed in v1.2; use the matching frontend. DTO validation and Swagger request metadata now live in each feature. See [INVESTMENTS.md](./INVESTMENTS.md) for investment-plan and investment request DTOs and response types, and ARCHITECTURE.md for source layout.

Base URL local: `http://localhost:3001/api/v1`. Swagger UI `/docs` and OpenAPI JSON `/docs-json` (on backend host). All responses are JSON and no-store. The Next frontend proxies requests with `/api/v1`. This entire API is simulation-only. No actual financial transactions.

## Conventions
- HTTP-only access and refresh cookies set by sign-in/confirmation. Send cookies on subsequent requests. Submit withdrawals with `Content-Type: application/json`. Other mutation routes require `X-App-Request: sandbox`.
- No bearer token or registration email verification. Roles `user` or `admin`. Auth guards check account and session each request. Admin accounts are created by CLI.
- Record IDs are UUID strings; seeded plan aliases are also accepted as investment `planId` values. Asset: `BTC`, `ETH`, `USDT`. Deposit and withdrawal `amountUSD` must be positive decimal strings with at most 2 decimal places. Other native asset amounts retain 8/18/6 decimals respectively. Investment plan limits use decimal USD amounts. Dates ISO-8601. Times UTC.
- Paged lists use `?page=1` (default) up to 10000, fixed ten records. Response `{ "data": [], "pagination": { "page":1,"limit":10,"total":0,"totalPages":0,"hasNextPage":false,"hasPreviousPage":false } }`. List records are newest first. Simple detail/create responses return object directly, not an extra data wrapper. IDs usually `_id`; login user summary uses `id`.
- Errors: 400 validation/insufficient balance; 401 credentials or session; 403 forbidden/required header; 404 missing or inaccessible; 409 duplicate/conflicting state; 429 rate limited; 503 infrastructure/cache coordination. Nest default `statusCode`, `message`, and sometimes `error`. Never retry a failed-looking mutation blindly; check its current record/state.

## Authentication (public unless noted)
| Method | Route | JSON body | Result |
|---|---|---|---|
| GET | /health | — | status/mode |
| POST | /auth/register | `{fullName,email,password,confirmPassword}` | `{recoveryPhrase:[12 words],positions:[3 numbers],challengeToken}` |
| POST | /auth/confirm | `{challengeToken,answers:[{position:1,word:"..."},...]}` | `{user}` + cookies |
| POST | /auth/login | `{email,password}` | user + cookies; pending user receives a fresh challenge |
| POST | /auth/recover | `{email,phrase,password,confirmPassword}` | new recovery challenge; old sessions revoked |
| POST | /auth/forgot-password | `{email}` | generic response; emails a reset link to eligible users |
| POST | /auth/reset-password | `{token,password,confirmPassword}` | consumes link and revokes sessions |
| POST | /auth/refresh | — | rotates session token, sets cookies |
| POST | /auth/logout | — | clears cookies and current refresh session |
| GET | /auth/recovery-phrase | None | `{recoveryPhrase:[12 words]}` for the signed-in account |
| POST | /auth/recovery-phrase | `{phrase}` | restores the original phrase for the signed-in user from a legacy account |
| PATCH | /auth/change-password | `{currentPassword,password,confirmPassword}` | authenticated; clears sessions |

Passwords 12–128 chars for registration/new password. Recovery `phrase` is complete space-separated synthetic application words. Answers must match the actual requested positions, not a fixed 1/5/11. Challenges expire in 15 minutes. No external wallet phrases.

## Public market data
| Method | Route | Access | Result |
|---|---|---|---|
| GET | /market/price | Public | Market price map, changes and ticker feed; cached for five seconds |

## Authenticated user routes
| Method | Route | Body / Query |
|---|---|---|
| GET | /users/me | profile |
| PATCH | /users/me | `{fullName,phoneNumber?,demoPaymentMethod?}` |
| GET | /users/me/card | saved test card metadata |
| POST | /users/me/card | `{cardNumber,expirationMonth,expirationYear,expirationDay?,cvv}` saves or replaces a test card |
| GET | /dashboard | wallet summary, counts and ten ledger movements |
| GET | /user/dashboard-data | authenticated dashboard object in the site's data format |
| GET | /wallets | 3 balances (available, invested, reserved) |
| GET | /deposits/assets | asset networks and demo labels |
| GET | /deposits/addresses/:asset | active demo label |
| POST | /deposits | `{asset,amountUSD}` creates draft with configured test address |
| POST | /deposits/:id/submit | `{}` submits existing draft for review; no reference input |
| GET | /deposits | page, status |
| GET | /deposits/:id | owned deposit |
| GET | /deposits/events | signed-in user's deposit SSE stream |
| POST | /withdrawals | `{asset,amountUSD,fullName,phoneNumber,network,destination:"wallet_12345"}` |
| GET | /withdrawals | page, status |
| GET | /withdrawals/:id | owned withdrawal |
| GET | /investment-plans | page; active cached catalogue |
| GET | /investment-plans/:id | active plan detail |
| POST | /investments | `{planId,amount}`; amount is a USD number charged to the USDT wallet |
| GET | /investments | page, status |
| GET | /investments/:id | owned investment |
| GET | /expert-traders | page; active fictional profiles |
| GET | /expert-traders/following | page |
| GET | /expert-traders/:id | active profile |
| POST | /expert-traders/:id/follow | no body |
| DELETE | /expert-traders/:id/follow | no body |
| POST | /copy-trading | `{targetId,asset,amount}` (targetId=trader ID) |
| GET | /copy-trading | page |
| GET | /copy-trading/:id | owned subscription |
| PATCH | /copy-trading/:id/stop | returns demo principal |
| GET | /transactions | page |
| GET | /transactions/:id | owned ledger movement |

Deposit and transaction GET list/detail responses include `accountName`, looked up from the associated user's `fullName`. `DepositResponseDto` and `TransactionResponseDto` describe these read shapes; they extend the stored record models without persisting `accountName`. Admin lists use the same field. If the associated user account no longer exists, `accountName` is `null`. Create/submit responses are unchanged. See [frontend response contracts](./TRANSACTION-DEPOSIT-RESPONSES.md) for field types and examples.

Example deposit: POST `/deposits` with `{"asset":"BTC","amountUSD":"500.00"}`. The response includes `_id`, `amountUSD`, `amount` (native demo units as decimal string), `label` (configured non-payable test address), `network` and `status`. POST `/deposits/<uuid>/submit` with `{}` to move the draft to pending. The UUID identifies the request internally. No payment proof is collected in this sandbox. The admin email is attempted only after the draft becomes pending. Repeated submission of a pending draft returns that same record. Both deposit streams emit `deposit.updated` after submission or admin review. See [SSE integration](SSE.md#deposit-integration).

Send the withdrawal form to `POST /withdrawals` once. The API accepts the phone number and payout destination as non-empty text. On HTTP 201, use the returned withdrawal record and its `_id`. Its initial status is `pending`. Funds are reserved in the same transaction, and the SSE stream signals the client to refresh. A second POST creates a separate withdrawal. If the first response is lost, refresh withdrawal history before submitting again.

USD requests are converted internally at existing fixed sandbox rates ($60,000/BTC, $3,000/ETH, $1/USDT), rounded up to an atomic unit using integer arithmetic. Original requested USD is persisted separately from native amount. Historical v1.1 records retain their native amounts and may lack `amountUSD`; do not reinterpret them as dollars. No live conversion or payment is performed. User cannot approve their own requests.

## Admin-only routes
Prefix all paths below with `/admin`.
| Method | Route | Body / Query |
|---|---|---|
| GET | /dashboard | record counts |
| GET | /users | page, status, search |
| DELETE | /users/:id | delete a user account by its UUID and return HTTP 204 |
| DELETE | /users/:userId/deposits | remove that user's approved and rejected deposit records |
| PATCH | /users/:id/status | `{status:"active"}` or `suspended` |
| GET | /deposits | page, status |
| GET | /deposits/:id | detail |
| GET | /deposits/events | admin deposit SSE stream |
| POST | /deposits/:id/approve | no body; simulated credit |
| POST | /deposits/:id/reject | `{reason}` |
| GET | /withdrawals | page, status |
| GET | /withdrawals/:id | detail |
| POST | /withdrawals/:id/approve | no body |
| POST | /withdrawals/:id/reject | `{reason}`; release reservation |
| POST | /withdrawals/:id/complete | no body; simulated completion |
| GET | /deposit-addresses | shared demo label per asset |
| PATCH | /deposit-addresses/:asset | `{label:"DEMO-BTC-LAB-001",active:true}` |
| GET | /investment-plans | page |
| POST | /investment-plans | full plan payload below |
| PATCH | /investment-plans/:id | full plan payload below |
| DELETE | /investment-plans/:id | permanently delete the plan and return its data with `isActive: false` |
| GET | /investments | page, status |
| POST | /investments | `{userId,planId,amount}`; open for an active user |
| POST | /investments/:id/close | no body; simulated principal return |

`POST /api/v1/admin/investments` requires an admin session and the `X-App-Request: sandbox` header. Send `{ "userId": "<user UUID>", "planId": "elite1", "amount": 100 }`. The amount is USD and moves from the user's available USDT balance to invested balance. The plan's name, ticker, side, ROI, and duration are read from the plan.

The endpoint returns HTTP `201` and the saved investment with its plan-term snapshot, entry quote, units, target payout, and maturity date. The user can see it in `GET /api/v1/investments`. HTTP `400` indicates invalid input, an amount outside the plan limits, or insufficient funds. HTTP `404` indicates an unavailable active user, active plan, or wallet.
| GET | /expert-traders | page |
| POST | /expert-traders | full trader payload below |
| PATCH | /expert-traders/:id | full trader payload below |
| DELETE | /expert-traders/:id | deactivate |
| GET | /copy-trading | page |
| POST | /copy-trading/:id/close | no body |
| GET | /transactions | page |
| GET | /audit-logs | page |

Send `DELETE /api/v1/admin/users/:id` with the admin session cookie and `X-App-Request: sandbox`. A successful delete returns HTTP 204 with an empty body. It removes the user's profile and sign-in data, revokes sessions and password reset links, and records a `user.delete` audit entry. Ledger and transaction history retain the original user ID. The account disappears from the default user list, and its original email is available for a new registration. The endpoint accepts regular user accounts and returns HTTP 404 for admin accounts or unknown IDs. Repeating a successful delete returns HTTP 204.

Send `DELETE /api/v1/admin/users/:userId/deposits` with the admin session cookie and `X-App-Request: sandbox` to clear finalized deposit records for one user. It deletes all records in `approved` or `rejected` status regardless of age; `draft` and `pending` records are retained. The response includes `{ "userId": "...", "deletedCount": 12 }`. The cleanup is audited and emits a deposit update when records are removed. It does not reverse wallet credits or remove transaction ledger entries or existing audit records.

Deleting an investment plan removes it from the catalogue and database. Existing investment records carry their own plan snapshot and can be closed by an admin. Deleting an unknown or previously deleted plan returns HTTP 404.

Investment plan body (PATCH also expects all fields):
```json
{"name":"Bronze","roiPercent":12,"durationDays":7,"minAmountUSD":1000,"maxAmountUSD":4999,"market":"FOREX","assets":["EUR/USD"],"ticker":"EUR/USD","side":"BUY","isActive":true}
```
Investment records snapshot `planName`, `roiPercent`, `durationDays`, `ticker` as `symbol`, and `side`. The backend fetches `entryPrice` from Twelve Data when the investment opens and returns a fresh `currentMarketPrice` on investment reads. `units` is calculated from principal USD divided by entry price; `targetPayoutUSD` is a projected amount based on `roiPercent`, not a guaranteed return. Floating P/L is calculated for responses and is not stored. Closing records `exitPrice`, `realizedPnlUSD`, and `settledAt`, then returns the original principal. Set `TWELVE_DATA_API_KEY` in the backend environment.
Use this body for trader creation and editing. The four new display fields are optional.
```json
{"name":"Demo Profile E","description":"Fictional profile for testing","specialization":"Crypto","active":true,"tradeStyle":"Trend following","percentageChange":18.5,"winRate":71,"risk":"low"}
```

Trader list and detail responses include `tradeStyle`, `percentageChange`, `winRate`, `copiers`, and `risk`. `18.5` represents 18.5%. The win rate ranges from 0 to 100, and risk is `low`, `medium`, or `high`. Unset display fields return `null`. The backend counts distinct users with active allocations for `copiers` and returns 0 when there are none.

Status transitions: deposit `draft -> pending -> approved|rejected`; withdrawal `pending -> approved -> completed`, or pending/approved -> rejected; allocation `active -> closed`. No administrator may directly overwrite wallet values. No trade or return simulation beyond principal allocation/release. Administrative actions generate audit records.
