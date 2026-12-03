# Withdrawal integration for the Next.js frontend

## Endpoints and authentication

The backend origin is `https://hantecctrade.onrender.com`. Browser calls below use relative URLs through the frontend's same-origin API proxy.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/v1/withdrawals` | Submit the withdrawal and receive the pending record (HTTP 201). |
| GET | `/api/v1/withdrawals?page=1` | Read the signed-in user's paginated history. Add `status=pending` or another status to filter. |
| GET | `/api/v1/withdrawals/:id` | Read one owned withdrawal using the returned `_id`. |
| GET | `/api/v1/wallets` | Read current wallet balances, including funds reserved for withdrawals. |
| GET | `/api/v1/withdrawals/events` | Subscribe to the signed-in user's server-sent events (SSE). |

Use the existing login and session flow through the same proxy so the browser sends the HTTP-only cookies with API requests and `EventSource`. Send `Content-Type: application/json` on the POST. Native `EventSource` only needs the same-origin URL and the session cookie.

## Submit the form

Send the six fields in a single POST. After HTTP 201, show the returned request as **Pending**. The backend creates the request and reserves the balance in the same transaction. The previous recovery-word screen and confirmation request should be removed from the withdrawal UI.

```json
{
  "asset": "USDT",
  "amountUSD": "100.00",
  "fullName": "Alex Morgan",
  "phoneNumber": "+12025550142",
  "network": "TRON (TRC20)",
  "destination": "wallet_12345"
}
```

- Send `amountUSD` as a positive decimal string with at most two decimal places. The response's `amount` is a decimal string in the selected asset's units.
- Match the network exactly. BTC uses `Bitcoin Native`, ETH uses `Ethereum (ERC20)`, and USDT uses `TRON (TRC20)`.
- Send the destination the user enters or selects in the frontend. Both `destination` and `phoneNumber` accept non-empty text.
- Disable the submit button while the POST is in flight. Each successful POST creates a separate withdrawal. If the response is lost, refresh history and balances before the user tries again.

A successful request returns HTTP 201 with a record like this.

```json
{
  "_id": "6bef840b-5843-4cb0-a342-8f5dd4e4662a",
  "userId": "44b4be54-52db-4cba-a0da-dedc59c38e6f",
  "createdAt": "2026-11-29T14:00:00.000Z",
  "asset": "USDT",
  "amountUSD": "100.00",
  "amount": "100.000000",
  "fullName": "Alex Morgan",
  "phoneNumber": "+12025550142",
  "network": "TRON (TRC20)",
  "destination": "wallet_12345",
  "status": "pending",
  "mode": "simulation"
}
```

The statuses are `pending`, `approved`, `rejected`, and `completed`. Approval keeps the funds reserved until completion. Rejection releases the reservation. The user-facing screen reads these statuses from the API after admin review.

Handle HTTP 400 for validation errors or insufficient funds, 401 for an expired or missing session, 404 if the selected wallet is unavailable, 415 for a non-JSON request, and 429 for rate limits. Route 401 through the existing session refresh or sign-in flow. The withdrawal history response includes `data` and `pagination`. The wallets endpoint returns an array with `asset`, `available`, `reserved`, `invested`, and `availableUsdDemo` on each wallet.

## SSE contract

`GET /api/v1/withdrawals/events` responds as `text/event-stream`. The stream is scoped by the session cookie. Connect once on the withdrawal page, then close the connection on unmount or sign-out.

| Named event | JSON data | UI action |
| --- | --- | --- |
| `ready` | `{"ok":true}` | Fetch history and balances, including after reconnecting. |
| `withdrawal.updated` | `{"changed":true}` | Refetch history and balances. This signal covers both submission and admin review. |
| `heartbeat` | `{"ok":true}` | Record that the connection is healthy. |

The backend sends heartbeats about every 10 seconds and closes the stream after 25 seconds. The `ready` event sets the browser's reconnect delay to 3 seconds. Events signal that the server state changed. Read the actual status and balances from the GET endpoints. Use a periodic GET while the stream is disconnected or stale. After a session recovery that ended the stream, remount the signed-in page to open a fresh connection.

## Next.js example

If the frontend already proxies `/api/v1/*`, use that proxy. Otherwise, set `API_BASE_URL=https://hantecctrade.onrender.com` in the frontend environment and add this rewrite. Set `API_BASE_URL=http://localhost:3001` when running a local backend.

```js
// next.config.mjs
const backend = process.env.API_BASE_URL?.replace(/\/+$/, '');
if (!backend) throw new Error('Set API_BASE_URL to the backend origin');

export default {
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backend}/api/v1/:path*`,
      },
    ];
  },
};
```

Use the same rewrite for login so cookies are scoped to the frontend origin. Verify that the deployed proxy forwards cookies and delivers SSE incrementally. [Next.js external rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites#rewriting-to-an-external-url)

This Client Component hook can be called from the existing withdrawal page. Use `submitting` for the form button, `withdrawals.data` for the list, and `wallets` for the balances. In the form handler, await `submitWithdrawal(details)` and show the returned record. Surface any thrown error message through the existing form UI.

```ts
// app/withdrawals/use-withdrawals.ts
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export const NETWORKS = {
  BTC: 'Bitcoin Native',
  ETH: 'Ethereum (ERC20)',
  USDT: 'TRON (TRC20)',
} as const;

type Asset = keyof typeof NETWORKS;
type Status = 'pending' | 'approved' | 'rejected' | 'completed';

export type WithdrawalInput = {
  asset: Asset;
  amountUSD: string;
  fullName: string;
  phoneNumber: string;
  network: (typeof NETWORKS)[Asset];
  destination: string;
};

type Withdrawal = Omit<WithdrawalInput, 'amountUSD'> & {
  _id: string;
  createdAt: string;
  amountUSD?: string;
  amount: string;
  status: Status;
};

type WithdrawalPage = {
  data: Withdrawal[];
  pagination: {
    page: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

type Wallet = {
  asset: Asset;
  available: string;
  reserved: string;
  invested: string;
  availableUsdDemo: string;
};

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = Array.isArray(body?.message)
      ? body.message.join(', ')
      : body?.message;
    throw new ApiError(response.status, message || `Request failed (HTTP ${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function useWithdrawals(page = 1) {
  const [withdrawals, setWithdrawals] = useState<WithdrawalPage>();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [revision, setRevision] = useState(0);
  const inFlight = useRef(false);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      api<WithdrawalPage>(`/withdrawals?page=${page}`, { signal }),
      api<Wallet[]>('/wallets', { signal }),
    ]).then(([history, balances]) => {
      if (signal.aborted) return;
      setWithdrawals(history);
      setWallets(balances);
      setLoadError(null);
    }).catch(error => {
      if (!signal.aborted) setLoadError(error);
    });
    return () => controller.abort();
  }, [page, revision]);

  useEffect(() => {
    const events = new EventSource('/api/v1/withdrawals/events');
    let lastEvent = 0;
    const markAlive = () => { lastEvent = Date.now(); };
    const onChange = () => { markAlive(); refresh(); };

    events.addEventListener('ready', onChange);
    events.addEventListener('withdrawal.updated', onChange);
    events.addEventListener('heartbeat', markAlive);
    events.onerror = () => { lastEvent = 0; };

    const fallback = window.setInterval(() => {
      if (Date.now() - lastEvent >= 15_000) refresh();
    }, 15_000);

    return () => {
      events.close();
      window.clearInterval(fallback);
    };
  }, [refresh]);

  async function submitWithdrawal(details: WithdrawalInput) {
    if (inFlight.current) throw new Error('A withdrawal is already being submitted.');
    inFlight.current = true;
    setSubmitting(true);
    try {
      return await api<Withdrawal>('/withdrawals', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(details),
      });
    } finally {
      inFlight.current = false;
      setSubmitting(false);
      refresh();
    }
  }

  return { withdrawals, wallets, loadError, submitting, submitWithdrawal, refresh };
}
```

## Verify in the browser

1. Sign in, open the withdrawal page, and confirm the Network panel shows the SSE connection and a `ready` event.
2. Submit a withdrawal. Check for one POST, HTTP 201, a pending row, and an increase in reserved funds.
3. Approve, reject, or complete it from a separate administrator session. Check that the user page observes `withdrawal.updated` and refreshes the row and balances.
4. Let the stream reconnect or interrupt it. Check that the list still updates through GET requests and that leaving the page closes the stream.

