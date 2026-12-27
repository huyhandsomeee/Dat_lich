# Browser regression tests

These tests launch the real React/Vite frontend and Express API against a unique local MongoDB database. Calls needed to exercise error states are intercepted in specific browser tests; third-party HTTPS resources (such as Google Fonts) are blocked to keep runs local. No production credentials or booking data are used.

## Run

```sh
docker compose up -d db
npx playwright install chromium
npm run test:e2e
```

Prerequisites: Node.js 22.12+ and MongoDB at `127.0.0.1:27017` with local test database creation permitted. The test runner uses frontend port `4176` with `strictPort` and a dynamically allocated backend port, not your existing development servers. Existing processes are not stopped or reused.

## Coverage

- Login and upcoming/default view: tomorrow and day-after bookings, not past bookings.
- Exact-day/all-day switching and stale response guards.
- Selected-day totals remain unchanged when a list search hides the matching appointments.
- Automatic refresh after a booking through real HTTP and through the customer form.
- Server errors retain the session; 401 clears private data and returns to login.
- Admin desktop/mobile rendering with staff UI absent.
- Cancel confirmation, restore, and cash collection updates.
- Service edit/hide while existing bookings are retained.
- Public address, safely encoded Google Maps search link, and generic barber introduction.

## Isolation and cleanup

- Every run uses `moc_admin_e2e_test_<pid>_<timestamp>`; it never reads the database URI from `.env`.
- Reset/cleanup helper routes exist only in the test runner's Vite plugin. They are not part of the application or production build.
- Helpers verify the generated database name before deleting fixtures or dropping the test database.
- Reset runs before each test. The database is dropped by the test suite's final cleanup and, on platforms with graceful process signals, again on shutdown. Windows uses the suite cleanup route rather than synthetic SIGTERM (Node on Windows can abort on injected signals).
- Test credentials are generated for fixtures only, not seeded into the application database.
- Screenshots/traces go to ignored `test-results/`; failed traces can be opened with `npx playwright show-trace <trace-path>`.
- If a process is forcibly terminated before cleanup, only a database with the run's generated test prefix may remain. Do not delete normal application databases to fix a test run.
