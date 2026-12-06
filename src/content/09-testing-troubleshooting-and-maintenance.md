# Testing & Troubleshooting

This page lists the checks available in the Anemia Tracker repository, recommended manual scenarios, and utilities for inspecting or maintaining a test environment.

## Testing Overview

The backend declares **46 test cases** across four Node test files, including **28 guarded PostgreSQL-backed cases**. The frontend has lint and build checks. UI and hosted behavior are covered by the recommended manual checks below.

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
> - Use the [Backend API Reference](./07-full-backend-api-reference.md), [Database & Migrations](./06-database-and-migrations.md) and [Deployment](/deployment) pages for API, schema and hosted-environment contracts.

## Automated Testing

Shell examples use Bash; Windows users can run them in WSL. From the application repository root, install the backend dependencies and run the checks.

```bash
cd anemia-tracker-api &&
  npm ci &&
  npm run check &&
  npm test
```

`npm run check` performs syntax checks on `index.js`, `otp.js` and `scripts/seed-demo-data.js`. `npm test` runs the four files in order and stops at the first failing file. Run suites individually from `anemia-tracker-api/` to check a specific area.

```bash
node test/otp.test.js
node test/email.test.js
node test/reset-school-password.test.js
node test/authorization.test.js
```

From the application repository root, run the frontend lint, type and web export checks.

```bash
cd anemia-tracker &&
  npm ci &&
  npm run lint &&
  npx tsc --noEmit &&
  npx expo export --platform web
```

The export command checks the static web build; it does not verify browser deep links, device networking or native navigation.

| Test suite | Cases | Coverage | Important boundary |
| --- | ---: | --- | --- |
| `test/otp.test.js` | 12 | Phone normalization, mock delivery history, Twilio request construction, the development-code gate, cooldowns, expiry and attempt limits | Selected HTTP branches use a mocked database. Provider calls are mocked. |
| `test/email.test.js` | 3 | Missing Resend configuration, request payload construction and safe provider-failure handling | `fetch` is mocked; it does not prove sender verification, mailbox receipt or the full reset flow. |
| `test/reset-school-password.test.js` | 3 | Guard, argument validation and no-update behavior for the interactive school password maintenance script | It does not test the user-facing `/schools/password-reset/*` endpoints. |
| `test/authorization.test.js` | 28 | Selected school, teacher, classroom, student, parent-link, Hb and dose cases using synthetic fixtures in PostgreSQL | All 28 are guarded by `TEST_DATABASE_URL`. The suite expects an initialized schema and covers a subset of the API. |
| **Total** | **46** | Selected backend helper and authorization behavior | No frontend or provider end-to-end coverage. |

Read assertions as well as test names: the nonexistent-school profile case still mentions `404` in its title but asserts `401`, matching the school guard. The schema-related cases use an already initialized database; they do not execute or validate the migration sequence.

### Database-backed test prerequisites

Before enabling `authorization.test.js`:

1. Create a disposable PostgreSQL database that is separate from both any development database and any shared or production target.
2. Apply the base schema and migrations `001` through `005` in the order documented in [Database & Migrations](./06-database-and-migrations.md). The test suite does not install the schema for you.
3. Verify the host, database name, user, contents and permissions manually. The guard skips the suite if `TEST_DATABASE_URL` is unset or exactly matches the `DATABASE_URL` already in the process environment. Different URL strings can still select the same database.
4. Keep only synthetic fixtures. The suite performs inserts, updates and deletes and an interrupted run can leave rows behind even though normal cleanup is attempted.
5. Set the test variable only after the target is verified, then inspect pass/fail/skip output:

```bash
cd anemia-tracker-api &&
  read -r -s -p 'Verified disposable TEST_DATABASE_URL: ' TEST_DATABASE_URL &&
  printf '\n' &&
  export TEST_DATABASE_URL &&
  npm test
```

The authorization suite listens on an ephemeral HTTP port and uses the selected database for fixture writes. Unset `TEST_DATABASE_URL` when finished to return to the default skipped behavior. These counts describe source declarations. Results depend on the run and its environment.

## Manual Testing

Run these recommended acceptance checks in a disposable environment with synthetic records. Record the result for each role and any delivery or hosting prerequisites that are unavailable.

### School Admin portal

1. Register and sign in with a synthetic school account; confirm the dashboard and school profile use the current school only.
2. Create a classroom without a teacher. Enroll one student with a valid parent phone and relationship, and another with **Parent contact unavailable**. Confirm that only enrollment with contact details creates the school association and child link. Check that duplicate roll numbers in the same class are rejected.
3. Create an active teacher and assign that teacher to the classroom. Confirm the new assignment and enrolled roster appear after sign-in as that teacher.
4. Flag one student for follow-up and confirm that the school queue reflects the flag independently of the student's dose status.
5. Change the password through **School Profile** and check that the current session receives a replacement token, a previous test session is rejected, and the new password works at sign-in.
6. For local recovery, use the explicitly enabled development code. For hosted recovery, record mailbox receipt, cookie handling and successful completion separately. See [School password recovery](#school-password-recovery).

### Teacher portal

1. Sign in as an active teacher and confirm only assigned classrooms and students are visible.
2. Record a valid synthetic Hb test and confirm the student history contains the date, value and recording teacher.
3. Submit the course form using an Hb test for the same student. Refresh the student profile and verify the course and weekly doses. The app sends two requests from this one form submission, so record the scheduling result separately if a warning appears.
4. Check invalid Hb values and dates in the form. After changing the classroom assignment as School Admin, confirm the old classroom leaves the teacher's roster. Deactivate the teacher and check that fresh sign-in is rejected.
5. Review the student's dose rows and the **Tablet Doses** list. Confirm status is visible in both views and reporting remains a Parent Portal action. The legacy teacher report endpoint is intentionally disabled. [Teacher Portal guide](./03-teacher-portal.md#dose-monitoring)

### Parent portal

1. Use a synthetic parent linked through student enrollment. In local development, get the code from the gated API response and enter it manually in the portal. Check that a wrong or expired code fails verification.
2. Verify the child appears after successful sign-in. Open Hb results, tablet courses and the dose schedule. Choose **Mark taken** once and confirm the portal shows **Taken** after refresh. Use the synthetic record to verify `taken_at` and parent attribution if needed.
3. On a separate synthetic account with no child link, accept an in-app school invitation. Expect the school association to become active without adding a child. The portal cannot create a pending child-link request. Test confirmation only where a pending fixture already exists and record the result separately.
4. Revoke the school association as School Admin and confirm the child stops appearing on a fresh Parent Portal load. The API reference documents a separate source-reviewed write-check exception. [Parent Portal guide](./04-parent-portal.md#child-linking-verification)

### Cross-role and resilience checks

- Log out each role, refresh or restart the client, and confirm local session restoration/rejection without assuming logout revokes server-side JWTs.
- Compare `/health` and `/ready`: process liveness is not database readiness.
- Reconcile report totals after a test, flag change, course, overdue dose and taken dose are added.
- Test the frontend from a physical phone with a network-reachable API URL; `localhost` on the phone is not the development computer.
- Test browser refresh on nested Expo routes after a static export; client-side navigation alone does not prove direct deep links work.

## Database Verification

The API does not apply migrations at startup, and the repository has no applied-migration ledger. A missing relation or column usually means the base schema or one of the five ordered migrations has not been applied to the database used by the API.

### Read-only schema inventory

`schema-inventory.js` queries PostgreSQL catalogs for tables, columns, indexes, constraints and migration-looking tables. It refuses production mode and requires two explicit local opt-ins, but does not check that the database host is local. From the application repository root:

```bash
# Confirm DATABASE_URL targets the intended disposable/local database first.
cd anemia-tracker-api &&
  ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local
```

The inventory is read-only, but the target still must be authorized because metadata can reveal application structure. It describes the current schema; it cannot prove that migrations were applied in order or that the API can complete a workflow.

For a small independent table check, use a read-only catalog query without printing the connection string:

```bash
psql -X "${DATABASE_URL:?Set DATABASE_URL for the intended database}" -v ON_ERROR_STOP=1 -c \
  "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name;"
```

Expected application tables and migration-added columns are listed in [Database & Migrations](./06-database-and-migrations.md). Do not use demo seeding or a password-reset script to repair a missing migration.

### Migration troubleshooting

| Symptom | Safe response |
| --- | --- |
| `relation ... does not exist` or `column ... does not exist` | Verify the database target and schema, then compare its current objects with the base schema and migration files. Use the base import only for a confirmed empty database. For an existing database, apply only the missing migrations in dependency order after reviewing a backup and any data changes. |
| Base import reports `invalid command \restrict` | Check the `psql` client version and use one that supports the dump's metacommands. Inspect the target for objects from earlier attempts before retrying. See [Installation & Local Setup](./installation.md). |
| `/health` succeeds but `/ready` returns `503` | Check the API's database target, network access, credentials and TLS. `/ready` probes connectivity. Check missing tables and columns separately with the inventory. |
| Inventory refuses to run | Confirm `NODE_ENV` is not `production`, `DATABASE_URL` is set, `ANEMIA_INVENTORY_CONFIRM=LOCAL` is present and `--confirm-local` was supplied. |
| Migration appears partly applied | Stop write testing. Inspect what committed and compare columns, indexes, constraints and any backfilled rows against the migration. Restore or reconcile with the database's backup and recovery process before continuing. |

## Common Issues & Solutions

| Symptom | Likely cause | Practical solution |
| --- | --- | --- |
| Frontend cannot reach the API | An unset or empty `EXPO_PUBLIC_API_URL` falls back to `http://localhost:3000`; a configured URL may also point to the wrong host | Set the build-time API URL to the reachable API origin, rebuild the Expo client, and check `GET /health` without credentials. |
| Browser request is blocked by CORS | The frontend origin is absent from backend `CORS_ORIGINS` | Add the exact web origin to the backend environment, restart the API and retry; do not widen origins blindly. |
| JSON request returns `400` | Missing `Content-Type: application/json`, malformed JSON, missing body or invalid field values | Inspect the method/path/body against the [Backend API Reference](./07-full-backend-api-reference.md); send a JSON body only where the endpoint requires one. |
| Route returns `404` unexpectedly | Wrong method/path, foreign resource scope or missing relationship | Confirm there is no global `/api` prefix, use the correct role token and check school/class/parent relationships before assuming the row is absent. |
| Login or OTP returns `429` | Login limiter, shared OTP limiter or per-phone cooldown | Wait for the documented window, avoid repeated retries and remember that OTP/rate-limit state is process-local. |
| API starts but records fail to load | `/health` checks only the process; DB readiness or schema may be wrong | Check `/ready`, verify `DATABASE_URL`, inspect sanitized PostgreSQL errors and run the read-only inventory against the intended target. |
| Course exists but doses are missing | Course creation and dose scheduling are separate HTTP operations | Inspect the existing course and dose rows before retrying. A retry may hit a duplicate-course conflict; do not delete or reseed records to hide the partial result. |
| Static web refresh fails on a nested route | Host fallback/static export does not serve the generated Expo Router path | Confirm the export output and host rewrite rules, then test direct nested links rather than only in-app navigation. |

## Authentication Issues

### Bearer sessions and role scope

- A protected request needs `Authorization: Bearer <placeholder-token>`. Missing or invalid JWTs return `401`. Role and resource checks vary by route; use the [shared authorization checks](./07-full-backend-api-reference.md#shared-authorization-checks) to distinguish an expected denial from a documented exception.
- Teacher access depends on an active account and assignment checks on the relevant route. Verify `teachers.is_active`, `school_id` and `classroom_id` before troubleshooting an empty list.
- Parent visibility depends on the separate school association and student-link lifecycle. A successful OTP login alone does not establish access to a child.
- Client logout clears local session state for all roles. It is not a server-side token revocation operation. School password changes and supported password resets separately increment `schools.session_version` and invalidate earlier school tokens.

### Parent OTP

1. Confirm the phone number matches the backend's accepted Indian mobile format and normalization rules.
2. In local development, use `OTP_SMS_PROVIDER=mock` and `ALLOW_DEV_OTP=true` outside production. For an active parent, inspect the request's development API response in the browser Network panel and enter the returned code manually. The portal neither displays nor prefills it.
3. To request another code, choose **Use a different phone number**, re-enter the number and choose **Send OTP** after the 60-second cooldown. There is no separate resend button. Codes expire after five minutes and allow five verification attempts.
4. Inspect the Network response: malformed input returns `400`, an invalid/expired code or inactive parent returns `401`, rate limits return `429`, missing delivery configuration returns `503`, and a provider failure can return `500`. The shared frontend wrapper can replace a public `401` message with an email/password error, so the displayed text alone may be misleading.
5. For future live delivery, configure Twilio as described in [Deployment](/deployment#parent-otp-with-an-sms-provider). Request cooldowns and OTP state are process-local; confirm requests reach the intended API instance.

Unknown or inactive phone numbers also receive the generic successful request response without a code being sent. The portal's **OTP sent** message does not prove delivery. Real parent SMS delivery is currently unavailable.

### School password recovery

School recovery is implemented with Resend, but actual email delivery and the complete end-to-end flow remain unverified. For a controlled check:

1. Confirm `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` are configured on the backend, without printing values.
2. Request a reset for a controlled mailbox and inspect only sanitized status/error information.
3. Verify the five-minute code, ten-minute reset authorization and final login with the new password. Production web recovery needs HTTPS and same-site cookie requests: `SameSite=Strict` can prevent completion across unrelated frontend/API sites even when CORS permits them. See [production cookie requirements](/deployment#school-password-recovery-with-resend).
4. Confirm the supported reset path increments `session_version` and earlier school tokens are rejected.

With `ALLOW_DEV_OTP=true` outside production, recovery can use a generated code without email delivery; the school recovery UI prefills the returned code. There is no fixed recovery code. The maintenance script below is a development-only direct hash update and does **not** increment `session_version`.

## Maintenance

Run the following commands from `anemia-tracker-api/` against a verified disposable database. Load environment values privately and never paste connection strings or passwords into commands, screenshots or tickets.

| Utility | Exact command | Purpose and safety |
| --- | --- | --- |
| Read-only schema inventory | `ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local` | Requires non-production mode and local opt-in; reports current catalogs only. |
| Parent phone diagnostic | `node scripts/diagnose-parent-phones.js` | Reads parent phone values and reports total/invalid counts, not individual numbers. It has no explicit production guard. |
| School password maintenance reset | `node scripts/reset-school-password.js --school-id 123 --confirm` | Interactive, bcrypt-hashed update; disabled in production. It does not bump `session_version`, so it is not equivalent to supported password recovery. |
| Teacher password maintenance reset | `node scripts/reset-teacher-password.js --teacher-id 123 --confirm` | Interactive update for an active teacher; disabled in production. It provides no self-service recovery or token invalidation. |
| Synthetic demo seed | `npm run seed:demo` | The package script sets `SEED_DEMO_DATA_CONFIRM=LOCAL` and checks the database hostname. It creates/upserts demo records and has no `NODE_ENV=production` guard. |

For the password utilities, replace `123` only with a verified synthetic ID and use an interactive terminal. The seed script also accepts `REMOTE` confirmation when invoked directly; neither that opt-in nor a local hostname makes a target disposable. Seeding is not a migration or repair mechanism.

**Demo data and rerun precautions.** The seed writes directly to SQL within a transaction. Its fixtures are useful for screen previews but do not reproduce normal enrollment and scheduling:

- Every tenth student in a classroom has `parent_contact_unavailable=true` but still receives an active parent association and verified child link. Seeded links use `relationship='Parent'`, outside the enrollment form's relationship choices. Phone verification and link acceptance are prefilled, bypassing the onboarding steps.
- Seeded courses receive only three dose rows at dates relative to the run: two days ago (`taken`), yesterday (`scheduled`) and three days ahead (`scheduled`). This is neither a complete nor a weekly frontend-generated schedule.
- Reruns overwrite demo password hashes, reactivate teachers and parent associations, clear revocation timestamps, and replace flags and matching dose states. Dates move with the run day, so later runs can add Hb tests, courses and doses while older rows remain. Do not treat the seed as a repeatable database reset.
- The printed counts describe processed records, not necessarily new inserts or database totals. Output also contains demo credentials; keep it out of shared logs and screenshots.

After maintenance, run a read-only inventory, verify the affected API path with synthetic credentials and record the target and result privately. For hosted release checks, use [Deployment](/deployment).

## Known Limitations

> - The repository contains **46 named backend test cases**, not 46 confirmed passes. Twenty-eight authorization cases skip unless a separately verified `TEST_DATABASE_URL` is supplied; the guard's string comparison is not proof of different physical databases.
> - Automated coverage is selective. There is no checked-in frontend component/browser/device suite, complete 69-endpoint integration suite, migration-execution suite or end-to-end school password-recovery test. Provider tests mock network calls.
> - The test database suite writes fixtures and cleanup can be incomplete after interruption. It must remain disposable and must not contain real school, student, phone or health data.
> - Schema inventory is read-only but cannot reconstruct migration history. Migrations are manual SQL files with no automated applied-migration ledger or startup runner.
> - Parent OTP state, cooldowns and rate limits are process-local; restarts and multiple API instances can produce different behavior. Real parent SMS delivery is currently unavailable.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery, reset-cookie behavior across hosting topologies and the full end-to-end flow remain unverified.
> - The direct school password maintenance script does not invalidate earlier school tokens because it does not increment `session_version`; use supported API password-change/reset paths when token invalidation is required.
> - Demo fixtures bypass API validation and contain the contact/link and schedule inconsistencies described above. Reruns can alter existing demo accounts and accumulate dated records.
> - Static Expo web deep links, physical-device networking, timezone-boundary report values and hosted backup/restore procedures require additional environment-specific testing.

