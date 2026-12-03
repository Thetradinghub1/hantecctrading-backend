# Investments and investment plans

This document describes the current investment and plan API contract. Routes are under `/api/v1` and require the authenticated `lab_access` session cookie. Admin routes additionally require an administrator session.

## Investment plans

### Routes

| Method | Route | Access | Description |
| --- | --- | --- | --- |
| GET | `/investment-plans` | Signed in | List active plans; supports `page` |
| GET | `/investment-plans/:id` | Signed in | Get an active plan |
| GET | `/admin/investment-plans` | Admin | List plans, including inactive plans |
| POST | `/admin/investment-plans` | Admin | Create a plan |
| PATCH | `/admin/investment-plans/:id` | Admin | Replace plan fields; send the full request body |
| DELETE | `/admin/investment-plans/:id` | Admin | Delete a plan |

### Create/update request

`CreateInvestmentPlanDto` is also used by `UpdateInvestmentPlanDto`. Every field is required and unknown fields are rejected.

```json
{
  "name": "ELITE 1",
  "roiPercent": 10.5,
  "durationDays": 7,
  "minAmountUSD": 0,
  "maxAmountUSD": 100000,
  "market": "XAU",
  "assets": ["XAU/USD"],
  "ticker": "XAU/USD",
  "side": "BUY",
  "isActive": true
}
```

| Field | Type | Constraints and meaning |
| --- | --- | --- |
| `name` | string | Required, non-empty plan name |
| `roiPercent` | number | 0–10,000; at most two decimal places |
| `durationDays` | integer | 1–3650 |
| `minAmountUSD` | number | 0–1,000,000,000; at most two decimal places |
| `maxAmountUSD` | number | Positive, at most 1,000,000,000, and greater than or equal to `minAmountUSD` |
| `market` | string | `FOREX`, `XAU`, or `MIXED` |
| `assets` | string array | 1–10 available instrument symbols |
| `ticker` | string | Quote-provider instrument used when opening this plan |
| `side` | string | `BUY` or `SELL`; copied into each opened investment |
| `isActive` | boolean | Whether the plan is available for new investments |

`updatedBy`, `_id`, `createdAt`, and `updatedAt` are server-managed. The `ticker` and `side` fields explicitly determine the quote instrument and trade direction; the client does not send them when opening an investment.

### Plan response

Plan detail and catalogue items include the fields above plus server-managed metadata:

```json
{
  "_id": "5b2ca90e-a3cd-49b0-b8bf-24be46a9bd7a",
  "name": "ELITE 1",
  "roiPercent": 10.5,
  "durationDays": 7,
  "minAmountUSD": 0,
  "maxAmountUSD": 100000,
  "market": "XAU",
  "assets": ["XAU/USD"],
  "ticker": "XAU/USD",
  "side": "BUY",
  "isActive": true,
  "updatedBy": "94dfdc7d-9e40-4f3e-b9f0-98b6f44854ec",
  "createdAt": "2026-12-01T10:00:00.000Z",
  "updatedAt": "2026-12-01T10:00:00.000Z"
}
```

Catalogue and paginated list endpoints use this envelope:

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 0,
    "totalPages": 0,
    "hasNextPage": false,
    "hasPreviousPage": false
  }
}
```

## Investments

### Routes

| Method | Route | Access | Description |
| --- | --- | --- | --- |
| POST | `/investments` | Signed in | Open an investment for the current user |
| GET | `/investments` | Signed in | List the current user's investments; supports `page` and `status` |
| GET | `/investments/:id` | Signed in | Get an investment owned by the current user |
| GET | `/admin/investments` | Admin | List investments across users; supports `page` and `status` |
| POST | `/admin/investments` | Admin | Open an investment for a specified user |
| POST | `/admin/investments/:id/close` | Admin | Close an active investment and return its principal |

### Create request

The user request accepts only `planId` and a positive USD `amount` (up to two decimal places). The amount is debited from the user's USDT wallet and checked against the plan limits.

```json
{
  "planId": "elite1",
  "amount": 100
}
```

The plan supplies the investment's name, ROI, duration, ticker, and side. The backend obtains an online quote for the plan ticker; client-supplied prices are not accepted. The admin create request has the same fields plus `userId`.

### Stored investment shape

The investment stores a snapshot of the plan terms used at opening. `currentMarketPrice`, floating P/L, and their update time are not stored; the API calculates them using the latest quote.

```ts
type InvestmentStatus = 'active' | 'matured' | 'closed' | 'cancelled';
type TradeSide = 'BUY' | 'SELL';

type Investment = {
  _id: string;
  userId: string;
  planId: string;
  planName: string;
  roiPercent: number;
  durationDays: number;
  symbol: string;
  side: TradeSide;
  amountUSD: number;
  entryPrice: number;
  units: number;
  openedAt: string;
  maturityDate: string;
  targetPayoutUSD: number;
  status: InvestmentStatus;
  exitPrice?: number;
  realizedPnlUSD?: number;
  settledAt?: string;
  createdAt: string;
  updatedAt?: string;
};
```

At opening, `entryPrice` is the backend-fetched quote, `units` is `amountUSD / entryPrice`, and `targetPayoutUSD` is `amountUSD * (1 + roiPercent / 100)`. The target payout is a projection from plan terms; it is not a guaranteed return.

### Investment response

Investment GET and create responses include the stored fields and site-facing aliases. `currentMarketPrice` and `priceUpdatedAt` are computed from the provider quote; for closed investments the recorded exit quote is returned. `floatingProfit` and `floatingProfitPercent` are computed from `entryPrice`, `units`, `side`, and the current/exit price. `netProfit` is the realized P/L when settled, otherwise the floating P/L.

```json
{
  "_id": "9ceaa49b-673c-456b-9db0-6477fb6d30e7",
  "id": "9ceaa49b-673c-456b-9db0-6477fb6d30e7",
  "userId": "94dfdc7d-9e40-4f3e-b9f0-98b6f44854ec",
  "planId": "elite1",
  "planName": "ELITE 1",
  "roiPercent": 10.5,
  "durationDays": 7,
  "symbol": "XAU/USD",
  "side": "BUY",
  "amountUSD": 100,
  "entryPrice": 3644.49,
  "units": 0.027439,
  "openedAt": "2026-12-01T10:00:00.000Z",
  "maturityDate": "2026-12-08T10:00:00.000Z",
  "targetPayoutUSD": 110.5,
  "status": "active",
  "ticker": "XAU/USD",
  "currentMarketPrice": 3644.49,
  "priceUpdatedAt": "2026-12-01T10:00:00.000Z",
  "floatingProfit": 0,
  "floatingProfitPercent": 0,
  "amount": 100,
  "roi": 10.5,
  "startDate": "2026-12-01T10:00:00.000Z",
  "endDate": "2026-12-08T10:00:00.000Z",
  "netProfit": 0,
  "initialPrice": 3644.49,
  "assets": "XAU/USD",
  "benchmark": "XAU/USD",
  "marketSymbol": "XAU/USD"
}
```

The backend fetches current quotes through Twelve Data. Configure `TWELVE_DATA_API_KEY`; provider errors are returned as API errors rather than replaced with a made-up price. Quotes are cached for up to five seconds per backend process.

Closing an investment records `exitPrice`, `realizedPnlUSD`, and `settledAt`, changes the status to `closed`, and returns the original principal to the USDT wallet. The close endpoint does not pay `targetPayoutUSD`.

## Dashboard and market data

`GET /user/dashboard-data` returns authenticated user data, investments, transactions, wallets, and active plans. Plan entries include their ticker and side; `plans[].id` can be sent as `planId` when creating an investment.

If a live quote is unavailable, dashboard investment rows keep the position data and return `null` for `currentMarketPrice`, `priceUpdatedAt`, `floatingProfit`, `floatingProfitPercent`, and `netProfit` when no realized P/L exists. `investmentSummary.quotesComplete` is `false` and its floating-profit totals are `null`; other investment routes continue to return quote-provider errors.

`GET /market/price` returns the `{ "prices": {}, "changes": {}, "ticker": [] }` format used by the site.
