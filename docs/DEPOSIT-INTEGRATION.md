# Deposit SSE integration for the Next.js frontend

The backend origin is `https://hantecctrade.onrender.com`. The examples use relative `/api/v1` URLs through the frontend's same-origin API proxy.

## How the deposit flow works

1. The user creates a deposit draft. The response contains its `_id`, deposit label, network, and `draft` status.
2. The user submits the draft by ID. The backend changes it to `pending`, attempts the admin email, and emits `deposit.updated` to the owner and the admin queue. Draft creation does not alert the admin.
3. An admin approves or rejects the pending deposit. Approval changes the status to `approved` and credits the wallet in the same database transaction. Rejection changes the status to `rejected` and records the reason.
4. After the review commits, the backend emits `deposit.updated` to both streams. The frontend reads the new status and balances through the GET endpoints.

The signed-in user stream receives only that user's updates. The admin stream receives deposit queue updates and is restricted to admin accounts. The API uses separate Redis channels for those audiences.

## Endpoints

| Access | Method and path | Request or result |
| --- | --- | --- |
| User | `GET /api/v1/deposits/assets` | Read available asset labels and networks. |
| User | `POST /api/v1/deposits` | Send `{"asset":"USDT","amountUSD":"100.00"}` and receive the draft (HTTP 201). |
| User | `POST /api/v1/deposits/:id/submit` | Send `{}` and receive the pending deposit (HTTP 201). |
| User | `GET /api/v1/deposits?page=1` | Read deposit history. Supports a `status` filter. |
| User | `GET /api/v1/deposits/:id` | Read one owned deposit and its review details. |
| User | `GET /api/v1/wallets` | Read current wallet balances. |
| User | `GET /api/v1/deposits/events` | Subscribe to the user's deposit events. |
| Admin | `GET /api/v1/admin/deposits?status=pending&page=1` | Read the review queue. Change or omit `status` to view other deposits. |
| Admin | `GET /api/v1/admin/deposits/:id` | Read deposit details. |
| Admin | `POST /api/v1/admin/deposits/:id/approve` | Approve a pending deposit. The request body is optional. |
| Admin | `POST /api/v1/admin/deposits/:id/reject` | Reject a pending deposit. Send `{"reason":"Review could not be completed"}`. |
| Admin | `GET /api/v1/admin/deposits/events` | Subscribe to deposit queue events. |

Use the existing signed-in session with HTTP-only cookies. For deposit POST requests, send `X-App-Request: sandbox` and use `Content-Type: application/json` for JSON bodies. Keep `amountUSD` as a positive decimal string with up to two decimal places. Retrying an already-pending submission returns the same record without publishing a second event. If an admin action returns HTTP 409 because the deposit was already reviewed, refetch the record and queue. Handle 401 with the existing session flow and reserve the admin stream for authenticated admin pages.

## SSE contract

Both GET streams return `text/event-stream`. Open one stream per mounted page through the same-origin proxy. Native `EventSource` sends the session cookie automatically.

| Named event | Data | Frontend behavior |
| --- | --- | --- |
| `ready` | `{"ok":true}` | Refetch the current list and user wallet balances. This also runs after reconnecting. |
| `deposit.updated` | `{"changed":true}` | Refetch the same data. Read the new status, ID, and balance from the GET endpoints. |
| `heartbeat` | `{"ok":true}` | Mark the connection as healthy. |

The stream sends heartbeats about every 10 seconds and closes after 25 seconds. The `ready` frame sets a 3-second reconnect delay. Keep a 15-second GET fallback while disconnected or stale and close the stream when leaving the page or signing out. SSE messages carry a change hint. The latest deposit record and balances come from the GET endpoints.

## Next.js example

Reuse the existing withdrawal API rewrite if the frontend already has it. Otherwise set `API_BASE_URL=https://hantecctrade.onrender.com` in the frontend environment and merge this rewrite into the Next.js config.

```js
// next.config.mjs
const backend = process.env.API_BASE_URL?.replace(/\/+$/, '');
if (!backend) throw new Error('Set API_BASE_URL to the backend origin');

export default {
  async rewrites() {
    return [
      { source: '/api/v1/:path*', destination: `${backend}/api/v1/:path*` },
    ];
  },
};
```

Use this proxy for login and API calls so that the frontend origin can receive and send the session cookies. Verify the deployed proxy forwards SSE events as they arrive.

### Client hook and actions

```ts
// app/deposits/use-deposits.ts
'use client';

import { useCallback, useEffect, useState } from 'react';

type Asset = 'BTC' | 'ETH' | 'USDT';
type DepositStatus = 'draft' | 'pending' | 'approved' | 'rejected';
type Audience = 'user' | 'admin';

type Deposit = {
  _id: string;
  accountName?: string | null;
  asset: Asset;
  amountUSD?: string;
  amount: string;
  label: string;
  network: string;
  status: DepositStatus;
  reason?: string;
};

type DepositPage = {
  data: Deposit[];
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

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw Object.assign(new Error(message || `HTTP ${response.status}`), {
      status: response.status,
    });
  }
  return response.json() as Promise<T>;
}

function postDeposit(path: string, body?: Record<string, string>) {
  return api<Deposit>(path, {
    method: 'POST',
    headers: {
      'X-App-Request': 'sandbox',
      ...(body && { 'Content-Type': 'application/json' }),
    },
    ...(body && { body: JSON.stringify(body) }),
  });
}

export function createDeposit(asset: Asset, amountUSD: string) {
  return postDeposit('/deposits', { asset, amountUSD });
}

export function submitDeposit(id: string) {
  return postDeposit(`/deposits/${encodeURIComponent(id)}/submit`, {});
}

export function approveDeposit(id: string) {
  return postDeposit(`/admin/deposits/${encodeURIComponent(id)}/approve`);
}

export function rejectDeposit(id: string, reason: string) {
  return postDeposit(`/admin/deposits/${encodeURIComponent(id)}/reject`, { reason });
}

export function useDeposits(audience: Audience, page = 1, status?: DepositStatus) {
  const basePath = audience === 'admin' ? '/admin/deposits' : '/deposits';
  const [deposits, setDeposits] = useState<DepositPage>();
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision(value => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const query = new URLSearchParams({ page: String(page) });
    if (status) query.set('status', status);

    Promise.all([
      api<DepositPage>(`${basePath}?${query}`, { signal }),
      audience === 'user' ? api<Wallet[]>('/wallets', { signal }) : Promise.resolve([]),
    ]).then(([list, balances]) => {
      if (signal.aborted) return;
      setDeposits(list);
      setWallets(balances);
      setError(null);
    }).catch(error => {
      if (!signal.aborted) setError(error);
    });

    return () => controller.abort();
  }, [audience, basePath, page, status, revision]);

  useEffect(() => {
    const stream = new EventSource(`/api/v1${basePath}/events`);
    let lastEventAt = 0;
    const markAlive = () => { lastEventAt = Date.now(); };
    const onChange = () => { markAlive(); refresh(); };

    stream.addEventListener('ready', onChange);
    stream.addEventListener('deposit.updated', onChange);
    stream.addEventListener('heartbeat', markAlive);
    stream.onerror = () => { lastEventAt = 0; };

    const fallback = window.setInterval(() => {
      if (Date.now() - lastEventAt >= 15_000) refresh();
    }, 15_000);

    return () => {
      stream.close();
      window.clearInterval(fallback);
    };
  }, [basePath, refresh]);

  return { deposits, wallets, error, refresh };
}
```

Deposit list and detail GET responses include `accountName` from the account owner's profile. It may be `null` if that account has since been deleted; create and submit responses do not include it.
See [deposit and transaction response contracts](./TRANSACTION-DEPOSIT-RESPONSES.md) for complete frontend types and GET examples.

On the user page, call `useDeposits('user')`. Keep the draft ID from `createDeposit(asset, amountUSD)` and send it to `submitDeposit(id)` when the user submits. On the admin dashboard, call `useDeposits('admin', 1, 'pending')` and wire the row buttons to `approveDeposit(id)` and `rejectDeposit(id, reason)`. Disable action buttons while their POST is running and call `refresh()` after success to update the triggering page immediately. A pending-only admin queue drops a row after approval or rejection.

## Browser checks

1. Open the user deposit page and admin queue in separate sessions. Both should show a `ready` event in the Network panel.
2. Create a draft, then submit it. The admin queue should show the new pending deposit without a manual refresh.
3. Approve one deposit and reject another. The owner should see the updated status. Only approval should increase the available balance.
4. Sign in as a different user and confirm their stream doesn't receive the owner's events.
5. Interrupt the stream or wait for it to reconnect. The frontend should refresh through GET requests and receive another `ready` event on reconnection.

