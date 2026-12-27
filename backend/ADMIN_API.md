# Admin API contract

All routes below require `Authorization: Bearer <admin JWT>` except login. Responses use `{ error: string }` for errors. Authentication failure is 401, malformed input 400, missing resource 404, conflicting unique data or booking slots 409. Infrastructure errors remain 500 and must not be interpreted by a client as an expired session.

## Appointment listing

`GET /api/admin/appointments/list`

| Query | Default | Values |
| --- | --- | --- |
| scope | upcoming | upcoming, day, all |
| date | Vietnam today | Valid YYYY-MM-DD, relevant to day scope |
| search | empty | Trimmed literal text, at most 100 characters; name/phone/code |
| status | all | all, PENDING, CONFIRMED, COMPLETED, CANCELLED |
| payment | all | all, paid, unpaid |
| page | 1 | Positive integer |
| pageSize | 20 | Integer 1–100 |

Unknown, repeated, nested, malformed or non-scalar query values are rejected. Upcoming includes the entire current Vietnam calendar day and later days, not just times after the current minute. All includes past and future. Sort order is `dateKey`, `startTime`, `_id`, all ascending.

```json
{
  "items": [],
  "total": 0,
  "page": 1,
  "pageSize": 20,
  "totalPages": 0,
  "counts": { "all": 0, "paid": 0, "unpaid": 0, "cancelled": 0 }
}
```

Counts apply scope/search/status **before** the payment filter. Paid includes every PAID appointment, including cancelled appointments. Unpaid includes noncancelled appointments with UNPAID, PENDING or FAILED payment state; REFUNDED does not mean unpaid. Pagination applies after every filter; an out-of-range page can have no items while total remains positive.

Appointment results retain the existing fields (`id`, `code`, `dateKey`, `date`, `startTime`, contact, note, status, payment state, price, duration and populated service/staff when available). Clients must tolerate missing/deleted related service or staff records and retain appointment price/duration snapshots.

Legacy `GET /api/admin/appointments?date=YYYY-MM-DD&search=...` continues returning an array for the exact date, defaulting to Vietnam today. It is not an all-days endpoint.

## Daily summary and management data

`GET /api/admin/stats?date=YYYY-MM-DD`

Optional date defaults to Vietnam today. Existing fields `monthlyAppointments`, `monthlyRevenue`, `todayAppointments`, `services`, and active `staff` remain. New fields:

- `selectedDate`: requested summary date.
- `allStaff`: active and inactive staff for management.
- `daily`: `date`, `totalCount`, `totalExpected`, `qrPaid`, `qrCount`, `cashPaid`, `cashCount`, `otherPaid`, `otherCount`, `pendingAmount`, `pendingCount`, `cancelledCount`, `cancelledPaid`, `cancelledPaidCount`, `actualCollected`, `paidCount`.

Daily data always uses all appointments on the summary date, independent of listing search, pagination, status and payment filters. Expected total/count excludes cancelled bookings. Pending uses noncancelled UNPAID/PENDING/FAILED. Paid buckets include cancelled PAID bookings, with a separate cancelled-paid warning total. SEPAY maps to QR, CASH to cash, CARD/OTHER/missing to other.

Daily paid values are the values of paid appointments **by appointment date**, not accounting receipts received on that day. Monthly revenue uses PAID payments and `paidAt` within the current calendar month in Asia/Ho_Chi_Minh. Current-month metrics do not change to the selected historical/future summary month.

## Staff (compatibility only; not shown in admin UI)

The storefront now introduces the barber separately. The admin page deliberately has no staff column, assignment controls, or staff-management tab. Existing references and these authenticated endpoints are retained for compatibility; no staff data is deleted.

- `GET /api/admin/staff`: array, including inactive staff.
- `POST /api/admin/staff`: `{ "name": "Tên thợ" }`, trimmed length 2–80; returns 201.
- `PATCH /api/admin/staff/:id`: nonempty subset `{ "name": "Tên mới", "active": false }`; returns updated staff.

Body fields are strict. Duplicate unique names produce 409. Deactivation is soft; historical appointments keep their references. Only active existing staff may be newly assigned by appointment PATCH. `staffId: null` removes assignment.

## Existing appointment and service mutations

- `PATCH /api/admin/appointments/:id`: optional status, staffId and paymentMethod; nonempty strict body. Cancellation frees locks; restoration may return 409 when occupied. Recording payment on a cancelled booking is rejected. This endpoint does not offer refund, rescheduling or fully atomic multi-document payment settlement.
- `POST /api/admin/services`: name, description, durationMin, price.
- `PATCH /api/admin/services/:id`: nonempty subset of those fields plus active.

Service limits: trimmed name 2–100, description at most 1000, integer duration 15–660 minutes, integer price 0–100000000 VND. Disable with `active: false` rather than deleting historical data.

## Verification

`npm test` exercises real local HTTP and an isolated MongoDB test database. `npm run test:e2e` exercises the real browser UI and API on separate test ports/database; see [browser test setup](../e2e/README.md). No real SePay call is necessary for these admin listing tests.
