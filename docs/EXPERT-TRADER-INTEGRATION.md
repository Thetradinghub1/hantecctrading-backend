# Expert trader integration for the Next.js frontend

The backend origin is `https://hantecctrade.onrender.com`. Use the existing same-origin `/api/v1` proxy for browser calls so the session cookie reaches the backend. If the proxy needs to be set up, use the [Next.js rewrite example](WITHDRAWAL-INTEGRATION.md#nextjs-example) and set `API_BASE_URL` to the backend origin.

## Endpoints

| Access | Method and endpoint | Result |
| --- | --- | --- |
| Signed-in user | `GET /api/v1/expert-traders?page=1` | Paginated active trader profiles. |
| Signed-in user | `GET /api/v1/expert-traders/:id` | One active trader profile. Pass the trader's `_id`. |
| Admin | `GET /api/v1/admin/expert-traders?page=1` | Paginated trader profiles, including inactive profiles. |
| Admin | `POST /api/v1/admin/expert-traders` | Create a profile and return the saved record (HTTP 201). |
| Admin | `PATCH /api/v1/admin/expert-traders/:id` | Update a profile and return the saved record (HTTP 200). |
| Admin | `DELETE /api/v1/admin/expert-traders/:id` | Deactivate the profile. |

The list endpoints return `{data, pagination}` with ten records per page. Use `pagination.hasNextPage` and `pagination.hasPreviousPage` for navigation. Admin POST and PATCH requests use JSON and require `X-App-Request: sandbox`.

## Profile display fields

| API field | Returned type | Display or edit behavior |
| --- | --- | --- |
| `tradeStyle` | `string \| null` | An admin-editable description such as `Trend following`. Display it alongside `specialization` when present. |
| `percentageChange` | `number \| null` | Signed simulated change. Render `18.5` as `+18.5%` and `-4.25` as `-4.25%`. |
| `winRate` | `number \| null` | Simulated win percentage from 0 to 100. Render `71` as `71%`. |
| `copiers` | `number` | Read-only count of distinct users with an active copy position on this trader. Render `0` when nobody is copying. A user with multiple active positions counts once. |
| `risk` | `'low' \| 'medium' \| 'high' \| null` | An admin-editable level. Use these exact lowercase values in the API and format the badge in the UI. |

Show an unavailable value or hide the individual metric if the API returns `null`. A numeric `0` is a configured value. Use the next GET response to refresh `copiers` after starting or stopping a copy position. For a **Most Copied** section, sort the loaded results by `copiers` descending. The API pages the catalogue by creation date.

A trader response includes the existing profile fields and the five display fields.

```json
{
  "_id": "61ffb013-69c6-4a4d-ad69-f2a840cf52f5",
  "createdAt": "2026-11-29T14:00:00.000Z",
  "name": "Demo Profile E",
  "description": "Fictional profile for testing",
  "specialization": "Crypto",
  "active": true,
  "mode": "simulation",
  "tradeStyle": "Trend following",
  "percentageChange": 18.5,
  "winRate": 71,
  "copiers": 3,
  "risk": "low"
}
```

## Admin create and edit

Both POST and PATCH require `name`, `description`, `specialization`, and `active`. Include any populated display fields the form should save. Omit optional fields that have no value. The write body accepts only the documented fields, so build the request from the form values.

```json
{
  "name": "Demo Profile E",
  "description": "Fictional profile for testing",
  "specialization": "Crypto",
  "active": true,
  "tradeStyle": "Trend following",
  "percentageChange": 18.5,
  "winRate": 71,
  "risk": "low"
}
```

Send percentage values as numbers without a percent sign. For PATCH, use the saved trader's `_id` in the URL. Handle HTTP 400 for invalid form values, 401 for a missing or expired session, 403 for a missing mutation header or insufficient admin access, and 404 for a missing trader. The signed-in user detail route only returns active profiles.

## Next.js client example

Place this helper in the frontend and call it from the existing signed-in pages. Pass the returned `data` to the list UI and use `traderLabels(trader)` to format a card. Use `saveExpertTrader(input)` for creation or `saveExpertTrader(input, trader._id)` for edits.

```ts
// app/expert-traders/trader-api.ts
export type Risk = 'low' | 'medium' | 'high';

export type TraderInput = {
  name: string;
  description: string;
  specialization: string;
  active: boolean;
  tradeStyle?: string;
  percentageChange?: number;
  winRate?: number;
  risk?: Risk;
};

export type ExpertTrader = Omit<TraderInput, 'tradeStyle' | 'percentageChange' | 'winRate' | 'risk'> & {
  _id: string;
  createdAt: string;
  tradeStyle: string | null;
  percentageChange: number | null;
  winRate: number | null;
  risk: Risk | null;
  copiers: number;
};

type TraderPage = {
  data: ExpertTrader[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

async function request<T>(path: string, options?: RequestInit): Promise<T> {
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

export function listExpertTraders(page = 1, admin = false) {
  const path = admin ? '/admin/expert-traders' : '/expert-traders';
  return request<TraderPage>(`${path}?page=${page}`);
}

export function getExpertTrader(id: string) {
  return request<ExpertTrader>(`/expert-traders/${encodeURIComponent(id)}`);
}

export function saveExpertTrader(input: TraderInput, id?: string) {
  const path = id ? `/admin/expert-traders/${encodeURIComponent(id)}` : '/admin/expert-traders';
  return request<ExpertTrader>(path, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json', 'X-App-Request': 'sandbox' },
    body: JSON.stringify(input),
  });
}

const changeFormat = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});
const winFormat = new Intl.NumberFormat('en', {
  style: 'percent',
  maximumFractionDigits: 2,
});
const countFormat = new Intl.NumberFormat('en');

export function traderLabels(trader: ExpertTrader) {
  return {
    style: [trader.specialization, trader.tradeStyle].filter(Boolean).join(' / '),
    change: trader.percentageChange === null ? null : changeFormat.format(trader.percentageChange / 100),
    winRate: trader.winRate === null ? null : winFormat.format(trader.winRate / 100),
    copiers: countFormat.format(trader.copiers),
    risk: trader.risk?.toUpperCase() ?? null,
  };
}
```

## Integration checks

- Create or edit a trader as an admin and confirm the display values appear on the signed-in list and detail pages.
- Open an older profile and confirm unset metrics render as unavailable. Test a saved win rate of 0 separately.
- Start a copy position, refetch the profile, and verify the count. A second active position from the same account should leave that user's contribution at one. Stop both positions and refetch.

