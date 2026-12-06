# Deployment

This page describes how to deploy the Anemia Tracker components from the repository. Hosted services, browser and native behavior, and delivery providers require separate verification.

## Deployment Overview

In a hosted setup, requests follow this path.

1. An Expo client runs on web, Android or iOS.
2. The client sends HTTPS JSON requests and bearer tokens to the Express API.
3. The API validates the request, applies role and resource rules, and queries PostgreSQL through the `pg` connection pool.
4. The API calls Resend for school password-recovery email and can call an SMS provider for parent OTP delivery when one is configured.

The frontend never connects directly to PostgreSQL. The API is the only application component that should receive `DATABASE_URL` or other server secrets. See [System Architecture](./08-architecture-local-setup-and-deployment.md), [Authentication & Authorization](./01-authentication-and-role-selection.md), and [Backend API Reference](./07-full-backend-api-reference.md) for the broader request and identity model.

| Component | Configuration present in the repository | Deployment decision |
| --- | --- | --- |
| PostgreSQL | `anemia_tracker_schema.sql` and five numbered migrations | Create a managed PostgreSQL database and apply the files in order; no database service is provisioned by `render.yaml`. |
| Backend | `render.yaml` defines one Render Node web service named `anemia-tracker-api` | Use the blueprint as a starting point on Render or use equivalent build and start commands on another Node host. |
| Frontend | Expo Router app with `web.output` set to `static` | Choose a static host for the Expo web export. Native distribution needs its own build and signing setup. |
| Delivery | Resend email and Twilio SMS adapters in the API | Supply provider configuration for each delivery flow you intend to verify. |

### Important Notes

> - Deploy in dependency order: database schema and migrations, backend, then frontend configured with the deployed API URL.
> - Use synthetic accounts, phone numbers and health data for deployment checks. Do not use the demo password or real health records as production credentials or fixtures.
> - A successful build or health response proves only that the checked component responded. It does not prove email or SMS delivery, browser deep-link behavior, or a complete password-recovery flow.
> - Local installation steps remain in [Installation & Local Setup](./installation.md); this page covers hosted configuration and release checks.
> - Shell examples use Bash; Windows users can run them in WSL.

## Database Deployment

Use a managed PostgreSQL instance from the approved hosting provider. Keep its connection string in the backend service's secret environment configuration; never commit it or print it in deployment logs. If the provider requires TLS, use the provider's documented SSL connection option in `DATABASE_URL`.

For a verified empty target, import the base schema and then migrations `001` through `005`. Run this from the application repository root with `DATABASE_URL` already supplied securely.

```bash
(
  : "${DATABASE_URL:?Set DATABASE_URL for the verified empty target}"
  psql -X "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql || exit "$?"

  for migration in \
    anemia-tracker-api/migrations/001_add_teacher_active_status.sql \
    anemia-tracker-api/migrations/002_school_parent_associations.sql \
    anemia-tracker-api/migrations/003_school_password_reset.sql \
    anemia-tracker-api/migrations/004_student_parent_contact_availability.sql \
    anemia-tracker-api/migrations/005_classroom_grade_sections.sql
  do
    psql -X "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration" || exit "$?"
  done
)
```

The first failed import stops the sequence and returns an error. A failed import may have already created objects. Inspect the target before retrying. For an existing or partially initialized database, identify which changes are missing and follow the [migration troubleshooting steps](./09-testing-troubleshooting-and-maintenance.md#migration-troubleshooting).

The base schema creates the original tables. The migrations build on it in this order.

| Order | Migration | Important change |
| --- | --- | --- |
| 1 | `001_add_teacher_active_status.sql` | Adds `teachers.is_active BOOLEAN NOT NULL DEFAULT TRUE`. |
| 2 | `002_school_parent_associations.sql` | Adds `school_parents`, adds parent-link lifecycle timestamps to `student_parents`, and backfills verified associations. |
| 3 | `003_school_password_reset.sql` | Adds `schools.session_version` and `school_password_reset_challenges`, plus lookup indexes. |
| 4 | `004_student_parent_contact_availability.sql` | Adds `students.parent_contact_unavailable BOOLEAN NOT NULL DEFAULT FALSE`. |
| 5 | `005_classroom_grade_sections.sql` | Adds classroom grade/section fields and a partial unique index for populated school/grade/section combinations. |

Verify that the backend's `DATABASE_URL` points to the initialized database. See [Database & Migrations](./06-database-and-migrations.md) for the full schema and migration details.

## Backend Deployment

The checked-in `render.yaml` defines one API service.

| Setting | Current repository value |
| --- | --- |
| Service name | `anemia-tracker-api` |
| Runtime | Node |
| Root directory | `anemia-tracker-api` |
| Build command | `npm ci` |
| Start command | `npm start` |
| Health check | `/health` |
| Environment | `NODE_ENV=production` |

To use that configuration, create or select the intended Render service, review the branch and plan, apply the blueprint, and provide the secret and origin values listed in [Environment Variables](#environment-variables). The blueprint does not create PostgreSQL, apply migrations, deploy the Expo frontend, or configure Resend/Twilio accounts. A different Node host can use the same `npm ci` and `npm start` commands from `anemia-tracker-api`.

After the service starts, replace the example base URL and run both checks from a machine that can reach the host.

```bash
api_url="https://api.example.org"
curl --fail-with-body --include "${api_url}/health"
curl --fail-with-body --include "${api_url}/ready"
```

`/health` returns `200` with `{"message":"API process is running"}`. `/ready` probes PostgreSQL with `SELECT 1` and returns `200` with `{"message":"API is ready"}` or `503` with `{"message":"API is not ready"}`. Use `/health` for the platform check configured by the blueprint and `/ready` to verify connectivity. Schema completeness and application flows require separate checks.

## Frontend Deployment

From the application repository root, replace the example URL with the hosted API base URL before exporting the web build.

```bash
cd anemia-tracker &&
  npm ci &&
  EXPO_PUBLIC_API_URL="https://api.example.org" npx expo export --platform web
```

The Expo config sets `web.output` to `static`. Publish the generated web export directory and configure the host to serve the generated routes. Verify the root URL and direct links to nested routes on that host.

The repository defines Android and iOS development launch scripts. Native distribution requires separate decisions about build profiles, signing and store submission. The repository contains no EAS release profile or verified native release workflow.

The web client must be built again when `EXPO_PUBLIC_API_URL` changes. The variable is bundled into the client and is public; it must contain no password, token, database URL or provider secret. Add the deployed web origin to the backend's `CORS_ORIGINS` value when browser access is required. Native clients still need a network-reachable HTTPS API URL, but they do not use browser CORS.

## Environment Variables

API startup requires nonempty `DATABASE_URL` and `JWT_SECRET` and checks that PostgreSQL is reachable before listening. When `NODE_ENV=production`, startup also requires a nonempty `CORS_ORIGINS` even if the API serves only native clients. Resend and Twilio settings are used by their delivery routes and are independent of startup.

| Variable | Component | Deployment use |
| --- | --- | --- |
| `NODE_ENV` | Backend | The Render blueprint sets `production`, which enables production startup checks and cookie settings. |
| `PORT` | Backend | Host-provided listen port. The API defaults to `3000`. |
| `DATABASE_URL` | Backend secret | Required at startup. Hosted PostgreSQL connection string. |
| `JWT_SECRET` | Backend secret | Required at startup. Random signing secret for bearer sessions and reset-value hashing. |
| `CORS_ORIGINS` | Backend | Required at production startup. Comma-separated exact browser origins, such as `https://app.example.org`. |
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

School Admin recovery uses Resend to deliver the code. Configure `RESEND_API_KEY` and a verified `RESEND_FROM_EMAIL` on the backend. The production request returns `503` when email configuration is absent. A provider error during sending aborts the challenge and returns `500`.

In production, code verification sets the ten-minute `school_reset_token` cookie with `HttpOnly`, `Secure`, `SameSite=Strict` and `Path=/schools/password-reset`. The production response omits the JSON reset token that local development can use. The frontend sends credentialed requests, so the browser must accept the cookie and send it to the API on completion.

For web recovery, serve the frontend and API over HTTPS on the same site, for example `app.example.org` and `api.example.org`. If those are distinct origins, allow the exact frontend origin in `CORS_ORIGINS`. `SameSite=Strict` restricts the cookie to same-site requests independently of CORS. Test this on the actual web origin and confirm native cookie handling separately. [Set-Cookie reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#samesitesamesite-value)

With `ALLOW_DEV_OTP=true` outside production, the API can return a generated recovery code without sending email. Resend delivery and the complete hosted recovery flow remain unverified.

### Parent OTP with an SMS provider

The API includes a Twilio-compatible adapter. A future live SMS deployment requires `OTP_SMS_PROVIDER=twilio`, the three `TWILIO_*` values, an approved sender and a Twilio account permitted to send to the target numbers. The `mock` provider and development OTP response are for non-production development only.

Real parent SMS delivery is currently unavailable. Do not describe a parent OTP as delivered until a controlled test confirms the provider, sender, recipient, API instance and rate-limit behavior together.

## Deployment Verification

Use a disposable or staging environment and synthetic data for release checks:

1. Confirm the database was initialized from the base schema and all five migrations in order. Confirm the API's configured database is the intended host without printing the connection string.
2. Confirm `GET /health` returns a successful process response and `GET /ready` returns a successful database-readiness response.
3. Exercise a minimal API flow with the documented [Backend API Reference](./07-full-backend-api-reference.md): sign in with a synthetic account, call one protected read, and confirm an invalid or expired token is rejected.
4. Build the Expo web artifact with the deployed API URL, load the site, test a direct nested route, and check browser requests for the expected API origin and CORS behavior.
5. If email is in scope, request a recovery code for a controlled test mailbox and verify receipt, code expiry, verification, cookie handling and password reset. Record the actual result; hosted recovery remains unverified.
6. If SMS is in scope, verify a controlled Twilio test number only after the provider is approved. The current project cannot claim this check as passed because real parent SMS delivery is unavailable.

Keep infrastructure logs and screenshots free of connection strings, authorization headers, reset codes, passwords and provider tokens. For broader test planning and troubleshooting, see [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md).

## Known Limitations

> - `render.yaml` describes one API service only. It does not prove that Render, PostgreSQL, a static frontend host or either delivery provider is currently deployed or operational.
> - Database migrations are manual SQL files with no automated applied-migration ledger, rollback command or startup runner. Initialize an empty database with the base schema, then `001` through `005`; upgrades need inspection of existing state and only the missing migrations.
> - The repository does not establish verified database backups, restore drills, uptime monitoring, alerting or incident-response procedures.
> - Parent OTP state and cooldowns are process-local. Restarts lose them and multiple API instances do not share them; a horizontally scaled deployment needs an external state design before it can claim coordinated OTP behavior.
> - Real parent SMS delivery is currently unavailable. Twilio configuration is a requirement for a future live integration, not evidence of one.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery and the full end-to-end hosted recovery flow remain unverified.
> - Expo static web output and direct deep links, especially for dynamic role routes, require hosting-specific verification. The presence of `web.output: "static"` is not proof that every deployed route resolves correctly.

