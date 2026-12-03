# Deposit and withdrawal SSE (v1.3)

The withdrawal status stream emits a change notification after a pending withdrawal is created or an administrator reviews it.

## Withdrawal flow
1. The withdrawal page connects to GET /api/v1/withdrawals/events using EventSource and the existing same-origin cookie proxy.
2. AuthGuard resolves the current user from the authenticated session; no userId is accepted from the client.
3. A separate Redis connection subscribes to that user's private topic. The ready event triggers a fresh GET of withdrawals and wallets.
4. After a withdrawal creation or admin review transaction commits, the service publishes a change hint to that topic. The SSE controller forwards a withdrawal.updated event, without credentials, payout details or balances.
5. The frontend increments its refresh counter, fetching the current page of withdrawal history and wallet balances. The form is not reset. Reconnection also refreshes the data. A 15-second automatic GET fallback runs while disconnected or stale; reconnects also cover dropped events.
6. Streams send heartbeats every 10 seconds and close after 25 seconds; the frontend reconnects after 3 seconds. Redis subscription and timers are cleaned up on disconnect. A new connection authenticates again. No durable event replay; MongoDB is authoritative.

## Frontend integration

Submit the withdrawal details to `POST /api/v1/withdrawals`. A successful response is HTTP 201 and contains the pending record. Use its `_id` when you need to fetch that specific withdrawal. Subscribe to the stream on the signed-in user's withdrawal page.

| Event | Data | Client action |
|---|---|---|
| `ready` | `{"ok":true}` | Refresh the withdrawal list and wallet balances |
| `withdrawal.updated` | `{"changed":true}` | Refresh the withdrawal list and wallet balances |
| `heartbeat` | `{"ok":true}` | Track connection health |

Connect with `new EventSource('/api/v1/withdrawals/events')` through the frontend's same-origin API proxy so the browser sends the session cookie. Attach handlers with `addEventListener`, fetch the current data through `GET /api/v1/withdrawals` and `GET /api/v1/wallets`, and call `close()` when leaving the page.

## Deposit integration

| Page | SSE endpoint | Refetch on change |
| --- | --- | --- |
| User deposits | `GET /api/v1/deposits/events` | `GET /api/v1/deposits` and `GET /api/v1/wallets` |
| Admin deposit queue | `GET /api/v1/admin/deposits/events` | `GET /api/v1/admin/deposits?status=pending`, or the current queue filter |

When the user submits a draft with `POST /api/v1/deposits/:id/submit`, it becomes `pending` and both streams emit `deposit.updated` with `{"changed":true}`. Admin approval or rejection also emits that event to both streams after the review transaction commits. An approved deposit credits the wallet in that transaction. The frontend uses the GET endpoints to read the new status and balance.

Use the same-origin API proxy and session cookie. The admin stream requires admin access. Both streams use the same `ready` and `heartbeat` events, connection lifetime, and reconnect behavior as withdrawals.

```ts
const stream = new EventSource(isAdmin
  ? '/api/v1/admin/deposits/events'
  : '/api/v1/deposits/events');
stream.addEventListener('ready', refreshDeposits);
stream.addEventListener('deposit.updated', refreshDeposits);
// Close the stream on page teardown or sign-out.
```

## Install and deploy
Overlay the patch files on matching v1.3 source trees. Run npm install and npm run build in each. Run npm run test:architecture in the backend. Start both services and test locally first. No database migration. For Vercel, both the Nest function and Next rewrite must support streaming and the configured maximum duration must allow the intended connection lifetime (25 seconds plus startup). Check your plan/runtime limits; do not assume a permanent connection. If the rewrite buffers SSE or a function is terminated, the fallback GETs still update the UI. A long-running Node host or streaming-capable proxy may be more suitable for high concurrency. Each open stream uses a Redis subscriber connection; assess Redis provider limits and Vercel cost before scaling.

## Manual acceptance tests (not executed here)
- Sign in as user A in one browser profile and as admin in a different profile. Submit a withdrawal with `POST /api/v1/withdrawals`. Open Withdraw and DevTools Network; /api/v1/withdrawals/events should show text/event-stream and a ready event.
- Approve, reject or complete a request in admin. Verify the user list and balance update without a manual refresh. Approval still reserves funds until completion. Reject releases funds.
- Sign in as user B separately. Verify user A's changes do not trigger a withdrawal.updated event for B. Unauthenticated GET should return 401. There is no arbitrary user ID query.
- Disconnect network or Redis; confirm fallback/reconnection when services recover. Navigate away; EventSource closes. Test access cookie expiry and session refresh.
- Test deployed frontend with DevTools EventStream; verify heartbeat and ready events arrive incrementally, not buffered until close. If they do not, streaming is not verified on that deployment.
