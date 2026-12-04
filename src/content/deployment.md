# Deployment

This page describes how to deploy the Anemia Tracker components from the current repository. The repository contains deployment configuration and production-oriented adapters, but that configuration is not evidence that a hosted database, API, frontend or delivery provider is currently running.

## Deployment Overview

The production request path is:

1. An Expo client runs on web, Android or iOS.
2. The client sends HTTPS JSON requests and bearer tokens to the Express API.
3. The API validates the request, applies role and resource rules, and queries PostgreSQL through the `pg` connection pool.
4. The API calls Resend for school password-recovery email and can call an SMS provider for parent OTP delivery when one is configured.

The frontend never connects directly to PostgreSQL. The API is the only application component that should receive `DATABASE_URL` or other server secrets. See [System Architecture](./08-architecture-local-setup-and-deployment.md), [Authentication & Authorization](./01-authentication-and-role-selection.md), and [Backend API Reference](./07-full-backend-api-reference.md) for the broader request and identity model.

| Component | Configuration present in the repository | Deployment decision |
| --- | --- | --- |
| PostgreSQL | `anemia_tracker_schema.sql` and five numbered migrations | Create a managed PostgreSQL database and apply the files in order; no database service is provisioned by `render.yaml`. |
| Backend | `render.yaml` defines one Render Node web service named `anemia-tracker-api` | Render is a supported option suggested by the repository configuration; an equivalent Node host is also possible. |
| Frontend | Expo Router app with `web.output` set to `static` | Build a static web artifact for a static host, and build native artifacts through the approved Expo distribution workflow. No frontend host is defined in `render.yaml`. |
| Delivery | Resend and Twilio-compatible adapters in the API | Configure each provider separately; adapter code alone does not prove that delivery is operational. |

### Important Notes

> - Deploy in dependency order: database schema and migrations, backend, then frontend configured with the deployed API URL.
> - Use synthetic accounts, phone numbers and health data for deployment checks. Do not use the demo password or real health records as production credentials or fixtures.
> - A successful build or health response proves only that the checked component responded. It does not prove email or SMS delivery, browser deep-link behavior, or a complete password-recovery flow.
> - Local installation steps remain in [Installation & Local Setup](./installation.md); this page covers hosted configuration and release checks.

## Database Deployment

Use a managed PostgreSQL instance from the approved hosting provider. Keep its connection string in the backend service's secret environment configuration; never commit it or print it in deployment logs. If the provider requires TLS, use the provider's documented SSL connection option in `DATABASE_URL`.

The current database installation order is the base schema followed by migrations `001` through `005`:

```bash
# Run from the application repository root with DATABASE_URL supplied securely.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql

for migration in \
  anemia-tracker-api/migrations/001_add_teacher_active_status.sql \
  anemia-tracker-api/migrations/002_school_parent_associations.sql \
  anemia-tracker-api/migrations/003_school_password_reset.sql \
  anemia-tracker-api/migrations/004_student_parent_contact_availability.sql \
  anemia-tracker-api/migrations/005_classroom_grade_sections.sql
do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration" || exit 1
done
```

Run this against the intended empty or prepared database, with a backup and rollback plan appropriate to the provider. The API does not run migrations at startup, and the repository has no automated migration ledger or migration-status command. Keep the filename order as the source of truth and review the target database before reapplying a migration.

The base schema creates the original tables. The five migrations then:

| Order | Migration | Important change |
| --- | --- | --- |
| 1 | `001_add_teacher_active_status.sql` | Adds `teachers.is_active BOOLEAN NOT NULL DEFAULT TRUE`. |
| 2 | `002_school_parent_associations.sql` | Adds `school_parents`, adds parent-link lifecycle timestamps to `student_parents`, and backfills verified associations. |
| 3 | `003_school_password_reset.sql` | Adds `schools.session_version` and `school_password_reset_challenges`, plus lookup indexes. |
| 4 | `004_student_parent_contact_availability.sql` | Adds `students.parent_contact_unavailable BOOLEAN NOT NULL DEFAULT FALSE`. |
| 5 | `005_classroom_grade_sections.sql` | Adds classroom grade/section fields and a partial unique index for populated school/grade/section combinations. |

For the complete table definitions, types and constraints, use [Database & Migrations](./06-database-and-migrations.md). Do not treat a successful `psql` command as proof that the hosted API is using the same database; verify the backend's `DATABASE_URL` separately.

## Backend Deployment

The checked-in `render.yaml` is an existing Render blueprint for the API only:

| Setting | Current repository value |
| --- | --- |
| Service name | `anemia-tracker-api` |
| Runtime | Node |
| Root directory | `anemia-tracker-api` |
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check | `/health` |

To use that configuration, create or select the intended Render service, review the branch and plan, apply the blueprint, and provide the secret and origin values listed in [Environment Variables](#environment-variables). The blueprint does not create PostgreSQL, apply migrations, deploy the Expo frontend, or configure Resend/Twilio accounts. A different Node host can use the same `npm ci` and `npm start` commands from `anemia-tracker-api`.

After the service starts, check both API endpoints from a machine that can reach the host:

```bash
curl -i https://<api-host>/health
curl -i https://<api-host>/ready
```

`/health` checks that the API process responds. `/ready` performs a database connection check and should not be treated as healthy until the hosted database is reachable. Configure the platform's health check to use `/health` as the repository does; use `/ready` as a release or operational readiness check where the platform supports it.

## Frontend Deployment

The Expo app reads `EXPO_PUBLIC_API_URL` at build time. Set it to the HTTPS base URL of the deployed API before creating a web or native artifact:

```bash
cd anemia-tracker
export EXPO_PUBLIC_API_URL="https://<api-host>"
npm ci
npx expo export --platform web
```

The current Expo configuration uses `web.output: "static"`; the generated web output is intended for a static host. Publish the generated output directory using the selected host's static-site workflow and configure the host to serve the app's generated routes. Test the root URL and direct links to nested and role-specific routes because static export and deep-link behavior are not verified by the repository configuration alone.

For Android or iOS, use the project's approved Expo/native build and distribution workflow with the same build-time API URL. The repository contains no EAS deployment configuration, app-store credentials or native hosting service configuration, so those are release decisions rather than existing deployment facts.

The web client must be built again when `EXPO_PUBLIC_API_URL` changes. The variable is bundled into the client and is public; it must contain no password, token, database URL or provider secret. Add the deployed web origin to the backend's `CORS_ORIGINS` value when browser access is required. Native clients still need a network-reachable HTTPS API URL, but they do not use browser CORS.

## Environment Variables

Set backend values in the hosting provider's secret/environment settings. Set the frontend value only in the frontend build environment.

| Variable | Component | Deployment use |
| --- | --- | --- |
| `NODE_ENV` | Backend | Set to `production` for the hosted API. |
| `PORT` | Backend | Usually supplied by the host; the API falls back to its development default when absent. |
| `DATABASE_URL` | Backend secret | Hosted PostgreSQL connection string. |
| `JWT_SECRET` | Backend secret | Long, random signing secret for bearer sessions and reset-value hashing. |
| `CORS_ORIGINS` | Backend | Comma-separated browser origins allowed to call the API, such as `https://<frontend-host>`. |
| `OTP_SMS_PROVIDER` | Backend | Set to `twilio` only when real parent OTP delivery is configured; use `mock` only for non-production development. |
| `ALLOW_DEV_OTP` | Backend | Keep unset or `false` in production. Development OTP responses are disabled by the API in production. |
| `TWILIO_ACCOUNT_SID` | Backend secret | Twilio account identifier for the SMS adapter. |
| `TWILIO_AUTH_TOKEN` | Backend secret | Twilio authentication secret. |
| `TWILIO_FROM_NUMBER` | Backend secret/configuration | Approved Twilio sender number. |
| `RESEND_API_KEY` | Backend secret | Resend API authorization for school recovery email. |
| `RESEND_FROM_EMAIL` | Backend configuration | Verified sender address used by Resend. |
| `EXPO_PUBLIC_API_URL` | Frontend build-time public value | HTTPS base URL for the Express API. |

The API `.env.example` documents local defaults only. Do not copy its development database URL, mock OTP settings or development secret into a hosted environment. Never put `DATABASE_URL`, `JWT_SECRET`, Twilio credentials or the Resend key in an `EXPO_PUBLIC_` variable.

## Email & SMS Configuration

### School password recovery with Resend

School admin recovery is implemented with the API's Resend adapter. Configure `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` on the backend, and complete the provider's sender/domain verification before relying on the flow. The API sends the one-time recovery code through Resend in the configured production path and fails closed when production email configuration is missing or delivery fails.

Local development supports recovery codes without email delivery when the development OTP setting is explicitly enabled outside production. The API can return the development code for the local flow; do not enable that behavior in a hosted production service. Actual Resend delivery and the complete end-to-end recovery sequence—including reset-cookie behavior through the chosen frontend/API hosting topology—remain unverified.

### Parent OTP with an SMS provider

The API includes a Twilio-compatible adapter. A future live SMS deployment requires `OTP_SMS_PROVIDER=twilio`, the three `TWILIO_*` values, an approved sender and a Twilio account permitted to send to the target numbers. The `mock` provider and development OTP response are for non-production development only.

Real parent SMS delivery is currently unavailable in the documented deployment. Do not describe a parent OTP as delivered until a controlled test confirms the provider, sender, recipient, API instance and rate-limit behavior together.

## Deployment Verification

Use a disposable or staging environment and synthetic data for release checks:

1. Confirm the database was initialized from the base schema and all five migrations in order. Confirm the API's configured database is the intended host without printing the connection string.
2. Confirm `GET /health` returns a successful process response and `GET /ready` returns a successful database-readiness response.
3. Exercise a minimal API flow with the documented [Backend API Reference](./07-full-backend-api-reference.md): sign in with a synthetic account, call one protected read, and confirm an invalid or expired token is rejected.
4. Build the Expo web artifact with the deployed API URL, load the site, test a direct nested route, and check browser requests for the expected API origin and CORS behavior.
5. If email is in scope, request a recovery code for a controlled test mailbox and verify receipt, code expiry, verification, cookie handling and password reset. This is an acceptance test, not a claim that the current deployment has completed it.
6. If SMS is in scope, verify a controlled Twilio test number only after the provider is approved. The current project cannot claim this check as passed because real parent SMS delivery is unavailable.

Keep infrastructure logs and screenshots free of connection strings, authorization headers, reset codes, passwords and provider tokens. For broader test planning and troubleshooting, see [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md).

## Known Limitations

> - `render.yaml` describes one API service only. It does not prove that Render, PostgreSQL, a static frontend host or either delivery provider is currently deployed or operational.
> - Database migrations are manual SQL files with no automated applied-migration ledger, rollback command or startup runner. A release process must preserve the base-schema-then-`001`-through-`005` order.
> - The repository does not establish verified database backups, restore drills, uptime monitoring, alerting or incident-response procedures.
> - Parent OTP state and cooldowns are process-local. Restarts lose them and multiple API instances do not share them; a horizontally scaled deployment needs an external state design before it can claim coordinated OTP behavior.
> - Real parent SMS delivery is unavailable in the documented deployment. Twilio configuration is a requirement for a future live integration, not evidence of one.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery and the full end-to-end hosted recovery flow remain unverified.
> - Expo static web output and direct deep links, especially for dynamic role routes, require hosting-specific verification. The presence of `web.output: "static"` is not proof that every deployed route resolves correctly.

