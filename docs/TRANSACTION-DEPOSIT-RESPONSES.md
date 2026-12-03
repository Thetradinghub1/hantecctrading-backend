# Deposit and transaction GET responses

This contract is for the frontend calling the authenticated API under `/api/v1`. Send the existing HTTP-only `lab_access` session cookie. The `accountName` field is populated from the record owner's `fullName`; it is not stored on the deposit or transaction. If the user account was deleted, the field is `null`.

## Routes

| Access | Method and path | Response |
| --- | --- | --- |
| User | `GET /api/v1/deposits?page=1&status=pending` | Paginated deposits owned by the signed-in user |
| User | `GET /api/v1/deposits/:id` | One owned deposit |
| Admin | `GET /api/v1/admin/deposits?page=1&status=pending` | Paginated deposits across users |
| Admin | `GET /api/v1/admin/deposits/:id` | One deposit |
| User | `GET /api/v1/transactions?page=1` | Paginated wallet transactions owned by the signed-in user |
| User | `GET /api/v1/transactions/:id` | One owned transaction |
| Admin | `GET /api/v1/admin/transactions?page=1` | Paginated transactions across users |

User routes are scoped to the current account. Admin routes require an administrator session. List responses use the standard `{ data, pagination }` envelope with ten records per page.

## Frontend types

These are the relevant response fields. Dates are serialized as ISO strings.

```ts
type Asset = 'BTC' | 'ETH' | 'USDT';
type DepositStatus = 'draft' | 'pending' | 'approved' | 'rejected';

type DepositResponse = {
  _id: string;
  userId: string;
  accountName: string | null;
  asset: Asset;
  amount: string;       // native asset amount
  amountUSD?: string;   // absent on some historical records
  label: string;
  network: string;
  status: DepositStatus;
  demoReference?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reason?: string;
  mode: 'simulation';
  createdAt: string;
  updatedAt?: string;
};

type TransactionResponse = {
  _id: string;
  userId: string;
  accountName: string | null;
  asset: Asset;
  amount: string;
  kind: string;
  reference: string;
  operation: string;
  delta: Record<string, string>;
  status: 'completed';
  mode: 'simulation';
  createdAt: string;
  updatedAt?: string;
};

type Page<T> = {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};
```

Example deposit read:

```json
{
  "_id": "5b2ca90e-a3cd-49b0-b8bf-24be46a9bd7a",
  "userId": "94dfdc7d-9e40-4f3e-b9f0-98b6f44854ec",
  "accountName": "Jones",
  "asset": "USDT",
  "amount": "100.000000",
  "amountUSD": "100.00",
  "label": "DEMO-USDT-LAB-001",
  "network": "TRON (TRC20)",
  "status": "pending",
  "mode": "simulation",
  "createdAt": "2026-12-01T10:00:00.000Z"
}
```

Example transaction read:

```json
{
  "_id": "9ceaa49b-673c-456b-9db0-6477fb6d30e7",
  "userId": "94dfdc7d-9e40-4f3e-b9f0-98b6f44854ec",
  "accountName": "Jones",
  "asset": "USDT",
  "amount": "100.000000",
  "kind": "demo_deposit",
  "reference": "5b2ca90e-a3cd-49b0-b8bf-24be46a9bd7a",
  "operation": "deposit:5b2ca90e-a3cd-49b0-b8bf-24be46a9bd7a:approve",
  "delta": {
    "available": "100000000"
  },
  "status": "completed",
  "mode": "simulation",
  "createdAt": "2026-12-01T10:01:00.000Z"
}
```

The `accountName` field is present on GET list/detail responses only. Deposit create/submit and review mutation responses retain their existing shape. The backend types are `DepositResponseDto` in `src/modules/deposits/dto/deposit-response.dto.ts` and `TransactionResponseDto` in `src/modules/transactions/dto/transaction-response.dto.ts`.
