# Testing & Troubleshooting

This page documents the testing, verification and maintenance paths present in the current Anemia Tracker repository. Source inspection and a test definition are not the same as a passing runtime result: the automated tests and manual checks below must be run in an appropriate environment before their results are reported.

## Testing Overview

The backend has four checked-in Node test files and **46 named test cases**. The frontend package has no automated test script; it exposes lint, TypeScript and Expo export checks instead. There is no checked-in browser, device, Playwright, Detox or native component test suite.

| Evidence type | What it means | What it does not prove |
| --- | --- | --- |
| Source inspection | A route, utility or UI path exists in the checked-in code | That it works against a live database, device, browser or provider |
| Automated test definition | A named assertion is available to run | That it has passed in the current environment |
| Mocked provider test | The request/response adapter contract is exercised without network delivery | Real SMS or email delivery |
| Database-backed test | Selected authorization and workflow cases run against a dedicated database | Full endpoint, UI, migration or production coverage |
| Manual check | A recommended user-facing acceptance path | A release guarantee unless the result is recorded |

### Important Notes

> - No test result should be described as passed unless the command was actually run and its output was reviewed.
> - Record each check as `pass`, `fail`, `blocked`, `skipped` or `not run`. A skipped database suite is not a pass.
> - Use synthetic schools, teachers, students, parents, phone numbers, email addresses and health values. Never place credentials, JWTs, reset codes or real health data in screenshots or issue reports.
> - The [Backend API Reference](./07-full-backend-api-reference.md), [Database & Migrations](./06-database-and-migrations.md) and [Deployment](./deployment.md) pages document the API, schema and hosted-environment contracts; this page focuses on verification and recovery.

## Automated Testing

Run the existing backend checks from `anemia-tracker-api/`:

```bash
cd anemia-tracker-api
npm ci
npm run check
npm test
```

`npm run check` performs syntax checks on `index.js`, `otp.js` and `scripts/seed-demo-data.js`. `npm test` runs the four test files sequentially. Individual suites can be run with:

```bash
node test/otp.test.js
node test/email.test.js
node test/reset-school-password.test.js
node test/authorization.test.js
```

The frontend package has no `test` script. Its available validation commands are checks rather than a UI test suite:

```bash
cd anemia-tracker
npm ci
npm run lint
npx tsc --noEmit
npx expo export --platform web
```

The export command checks the static web build; it does not verify browser deep links, device networking or native navigation.

| Test suite | Cases | Coverage | Important boundary |
| --- | ---: | --- | --- |
| `test/otp.test.js` | 12 | Phone normalization, mock/Twilio request construction, development-code gating, cooldowns, expiry, retry attempts and selected OTP HTTP branches | Provider calls are mocked; it does not prove live SMS receipt, device behavior or multi-instance state. |
| `test/email.test.js` | 3 | Missing Resend configuration, request payload construction and safe provider-failure handling | `fetch` is mocked; it does not prove sender verification, mailbox receipt or the full reset flow. |
| `test/reset-school-password.test.js` | 3 | Guard, argument validation and no-update behavior for the interactive school password maintenance script | It does not test the user-facing `/schools/password-reset/*` endpoints. |
| `test/authorization.test.js` | 28 | School, teacher, classroom, student, parent-link, Hb and dose authorization cases using synthetic database fixtures | All cases are skipped unless `TEST_DATABASE_URL` is set to a separately verified database. It is not a 69-endpoint integration suite. |
| **Total** | **46** | Selected backend helper and authorization behavior | No frontend or provider end-to-end coverage. |

### Database-backed test prerequisites

Before enabling `authorization.test.js`:

1. Create a disposable PostgreSQL database that is separate from both any development database and any shared or production target.
2. Apply the base schema and migrations `001` through `005` in the order documented in [Database & Migrations](./06-database-and-migrations.md). The test suite does not install the schema for you.
3. Verify the host, database name, user, contents and permissions manually. The guard compares the `TEST_DATABASE_URL` string with `DATABASE_URL`; different strings can still point to the same database.
4. Keep only synthetic fixtures. The suite performs inserts, updates and deletes and an interrupted run can leave rows behind even though normal cleanup is attempted.
5. Set the test variable only after the target is verified, then inspect pass/fail/skip output:

```bash
cd anemia-tracker-api
export TEST_DATABASE_URL="<dedicated-disposable-test-database-url>"
npm test
```

Do not substitute a production URL, a shared development database or a merely renamed connection string. The API tests set their own ephemeral HTTP port, but they still require the database to be reachable and correctly migrated.

The authorization suite covers selected role and resource boundaries, not every route or every negative case. A successful unit test with a mocked pool or provider must not be reported as runtime verification.

## Manual Testing

Manual checks are recommended acceptance tests, not existing automated coverage. Run them against a fresh or disposable environment with synthetic records and record the actual result.

### School Admin portal

1. Register and sign in with a synthetic school account; confirm the dashboard and school profile use the current school only.
2. Create an active teacher and a classroom, assign the teacher, then confirm the teacher appears in the school roster.
3. Enroll one synthetic student with a parent contact and one with `parent_contact_unavailable: true`; confirm the two records follow the intended branches.
4. Review teachers, classrooms, students, parent associations and reports after creating the related records.
5. Change the school password through the supported authenticated flow, sign in with the new password and confirm earlier school tokens are rejected through a fresh API request.
6. If recovery is in scope, request, verify and complete a reset using a controlled mailbox or the explicitly enabled local development code. Record email delivery and cookie behavior separately from API responses.

### Teacher portal

1. Sign in as an active teacher and confirm only assigned classrooms and students are visible.
2. Record a valid synthetic Hb test and confirm the student history contains the date, value and recording teacher.
3. Create a tablet course using an Hb test for the same student, then schedule doses in a second operation. Confirm both the course and dose rows exist.
4. Try invalid Hb values, invalid dates, duplicate roll numbers, a foreign classroom and an inactive or cross-school teacher; record the returned status without treating a hidden resource as deleted.
5. Confirm the documented teacher dose action remains intentionally unavailable (`409`) because stored dose attribution is parent-only. Do not report that response as a successful dose update.

### Parent portal

1. Use a controlled development OTP path or an approved staging provider. Real parent SMS delivery is currently unavailable in the documented deployment.
2. Sign in, accept a school invitation, and verify the separate student-link state before expecting a child to appear.
3. Read the linked child's Hb tests and tablet courses/doses. Check that an unlinked, declined or revoked relationship does not appear as an eligible child.
4. Mark one scheduled dose as taken and confirm the one-way `scheduled` → `taken` transition, `taken_at` and parent attribution.
5. Try an expired/wrong OTP, a repeated dose update and a revoked association. Record whether the result is an expected restriction or a source-reviewed limitation.

### Cross-role and resilience checks

- Log out each role, refresh or restart the client, and confirm local session restoration/rejection without assuming logout revokes server-side JWTs.
- Compare `/health` and `/ready`: process liveness is not database readiness.
- Reconcile report totals after a test, flag change, course, overdue dose and taken dose are added.
- Test the frontend from a physical phone with a network-reachable API URL; `localhost` on the phone is not the development computer.
- Test browser refresh on nested Expo routes after a static export; client-side navigation alone does not prove direct deep links work.

## Database Verification

The API does not apply migrations at startup, and the repository has no applied-migration ledger. A missing relation or column usually means the base schema or one of the five ordered migrations has not been applied to the database used by the API.

### Read-only schema inventory

`schema-inventory.js` queries PostgreSQL catalogs for tables, columns, indexes, constraints and migration-looking tables. It refuses production mode and requires two explicit local opt-ins:

```bash
cd anemia-tracker-api
# Confirm DATABASE_URL targets the intended disposable/local database first.
ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local
```

The inventory is read-only, but the target still must be authorized because metadata can reveal application structure. It describes the current schema; it cannot prove that migrations were applied in order or that the API can complete a workflow.

For a small independent table check, use a read-only catalog query without printing the connection string:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c \
  "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
```

Expected application tables and migration-added columns are listed in [Database & Migrations](./06-database-and-migrations.md). Do not use demo seeding or a password-reset script to repair a missing migration.

### Migration troubleshooting

| Symptom | Safe response |
| --- | --- |
| `relation ... does not exist` | Stop the API write, verify the target database, apply the base schema, then migrations `001`–`005` in order. |
| `column ... does not exist` | Identify the required migration from the schema/API reference, apply it to the intended database, then restart/recheck the API. |
| `/health` succeeds but `/ready` returns `503` | Treat the process as reachable but the database as unavailable; check `DATABASE_URL`, network access, credentials, TLS requirements and schema connectivity. |
| Inventory refuses to run | Confirm `NODE_ENV` is not `production`, `DATABASE_URL` is set, `ANEMIA_INVENTORY_CONFIRM=LOCAL` is present and `--confirm-local` was supplied. |
| Migration appears partly applied | Stop and inspect the current schema and transaction state. Do not blindly rerun scripts or roll back application code without a database recovery plan. |

## Common Issues & Solutions

| Symptom | Likely cause | Practical solution |
| --- | --- | --- |
| Frontend cannot reach the API | `EXPO_PUBLIC_API_URL` is empty, points to the wrong host or still targets a machine-local address | Set the build-time API URL to the reachable API origin, rebuild the Expo client, and check `GET /health` without credentials. |
| Browser request is blocked by CORS | The frontend origin is absent from backend `CORS_ORIGINS` | Add the exact web origin to the backend environment, restart the API and retry; do not widen origins blindly. |
| JSON request returns `400` | Missing `Content-Type: application/json`, malformed JSON, missing body or invalid field values | Inspect the method/path/body against the [Backend API Reference](./07-full-backend-api-reference.md); send a JSON body only where the endpoint requires one. |
| Route returns `404` unexpectedly | Wrong method/path, foreign resource scope or missing relationship | Confirm there is no global `/api` prefix, use the correct role token and check school/class/parent relationships before assuming the row is absent. |
| Login or OTP returns `429` | Login limiter, shared OTP limiter or per-phone cooldown | Wait for the documented window, avoid repeated retries and remember that OTP/rate-limit state is process-local. |
| API starts but records fail to load | `/health` checks only the process; DB readiness or schema may be wrong | Check `/ready`, verify `DATABASE_URL`, inspect sanitized PostgreSQL errors and run the read-only inventory against the intended target. |
| Course exists but doses are missing | Course creation and dose scheduling are separate HTTP operations | Inspect the existing course and dose rows before retrying. A retry may hit a duplicate-course conflict; do not delete or reseed records to hide the partial result. |
| Static web refresh fails on a nested route | Host fallback/static export does not serve the generated Expo Router path | Confirm the export output and host rewrite rules, then test direct nested links rather than only in-app navigation. |

## Authentication Issues

### Bearer sessions and role scope

- A protected request needs `Authorization: Bearer <placeholder-token>`. An expired, malformed or wrong-role token should return `401`; a valid token still does not authorize arbitrary school, classroom, student or dose IDs.
- Teacher access depends on an active account and assignment checks on the relevant route. Verify `teachers.is_active`, `school_id` and `classroom_id` before troubleshooting an empty list.
- Parent visibility depends on the separate school association and student-link lifecycle. A successful OTP login alone does not establish access to a child.
- Client logout clears local session state for all roles. It is not a server-side token revocation operation. School password changes and supported password resets separately increment `schools.session_version` and invalidate earlier school tokens.

### Parent OTP

1. Confirm the phone number matches the backend's accepted Indian mobile format and normalization rules.
2. In local development, confirm `OTP_SMS_PROVIDER=mock` and `ALLOW_DEV_OTP=true` are used only outside production. The development response may expose a code; never enable that behavior in a hosted production service.
3. In a future live environment, use `OTP_SMS_PROVIDER=twilio` with the required Twilio account, auth token and approved sender. A configured adapter is not proof that an SMS was delivered.
4. Check the exact `400`, `429` or `503` response and whether the code expired or exhausted its five attempts. Request cooldowns and OTP state are held in process memory.

Real parent SMS delivery is currently unavailable in the documented deployment, so a missing message must not be “fixed” by claiming the mock response is production delivery.

### School password recovery

School recovery is implemented with Resend, but actual email delivery and the complete end-to-end flow remain unverified. For a controlled check:

1. Confirm `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` are configured on the backend, without printing values.
2. Request a reset for a controlled mailbox and inspect only sanitized status/error information.
3. Verify the five-minute code, ten-minute reset authorization, cookie/origin behavior and final login with the new password.
4. Confirm the supported reset path increments `session_version` and earlier school tokens are rejected.

Local development can use the gated recovery code without email delivery. The maintenance script below is different: it is a development-only direct hash update and does **not** increment `session_version`.

## Maintenance

Run utilities only against an explicitly authorized non-production database unless the script and change process say otherwise. Load environment values privately and never paste connection strings or passwords into commands, screenshots or tickets.

| Utility | Exact command | Purpose and safety |
| --- | --- | --- |
| Read-only schema inventory | `ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local` | Requires non-production mode and local opt-in; reports current catalogs only. |
| Parent phone diagnostic | `node scripts/diagnose-parent-phones.js` | Reads parent phone values and reports validation counts. It has no explicit production guard; use only on an authorized target and do not share sensitive output. |
| School password maintenance reset | `node scripts/reset-school-password.js --school-id 123 --confirm` | Interactive, bcrypt-hashed update; disabled in production. It does not bump `session_version`, so it is not equivalent to supported password recovery. |
| Teacher password maintenance reset | `node scripts/reset-teacher-password.js --teacher-id 123 --confirm` | Interactive update for an active teacher; disabled in production and not a self-service recovery flow. |
| Synthetic demo seed | `npm run seed:demo` | Mutates the local database after `SEED_DEMO_DATA_CONFIRM=LOCAL` is set by the package script; creates/upserts synthetic schools, users, classes, students, Hb/course/dose data. |

For the password utilities, replace `123` only with a verified synthetic ID and use an interactive terminal. The seed script also supports an explicit remote confirmation in source, but do not use that path for production data or as a migration/repair mechanism. Review the target and the script guards before every run; reruns can replace known demo passwords and upsert records.

After maintenance, re-run a read-only inventory, verify the affected API path with synthetic credentials and record the actual database target and result privately. For hosted release checks, use [Deployment](./deployment.md) rather than repeating its environment setup here.

## Known Limitations

> - The repository contains **46 named backend test cases**, not 46 confirmed passes. Twenty-eight authorization cases skip unless a separately verified `TEST_DATABASE_URL` is supplied; the guard's string comparison is not proof of different physical databases.
> - Automated coverage is selective. There is no checked-in frontend component/browser/device suite, no complete 69-endpoint integration suite and no live Twilio or Resend test. Provider tests mock network calls.
> - The test database suite writes fixtures and cleanup can be incomplete after interruption. It must remain disposable and must not contain real school, student, phone or health data.
> - Schema inventory is read-only but cannot reconstruct migration history. Migrations are manual SQL files with no automated applied-migration ledger or startup runner.
> - Parent OTP state, cooldowns and rate limits are process-local; restarts and multiple API instances can produce different behavior. Real parent SMS delivery is currently unavailable.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery, reset-cookie behavior across hosting topologies and the full end-to-end flow remain unverified.
> - The direct school password maintenance script does not invalidate earlier school tokens because it does not increment `session_version`; use supported API password-change/reset paths when token invalidation is required.
> - Static Expo web deep links, physical-device networking, timezone-boundary report values and hosted backup/restore procedures require additional environment-specific testing.

