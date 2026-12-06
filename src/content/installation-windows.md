# Windows Setup

This guide sets up Anemia Tracker on Windows 10 or Windows 11 using PowerShell. It does not require WSL.

> **Before you begin:**
> - Check that WinGet is available before Step 1:
>
>   ```powershell
>   winget --version
>   ```
>
>   Expected result: a WinGet version string. If PowerShell reports that `winget` is not recognized, install or update App Installer using [Microsoft's WinGet installation guide](https://learn.microsoft.com/en-us/windows/package-manager/winget/).

## Step 1 — Install Node.js and Git

Install Node.js 24 LTS and Git with WinGet:

```powershell
winget install --id OpenJS.NodeJS.24 --exact
winget install --id Git.Git --exact
```

Verify the installations in a new PowerShell session:

```powershell
node -v
npm -v
git --version
```

Check that Node.js is **24.3.0 or later within 24.x**. If you already use Node.js 22 LTS, **22.13.0 or later within 22.x** also works with the pinned dependencies.

## Step 2 — Install PostgreSQL

Install a current patched PostgreSQL 17 release:

```powershell
winget install --id PostgreSQL.PostgreSQL.17 --exact
```

Use these installer values:

- Set the PostgreSQL administrator password to `postgres123`.
- Keep the default port, `5432`.

Verify the `psql` client:

```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" --version
```

The schema dump uses `\restrict` and `\unrestrict`, which PostgreSQL 17 added to `psql` in [17.6](https://www.postgresql.org/docs/17/release-17-6.html). Update the client before proceeding if it is older. If PostgreSQL was installed elsewhere, use its `psql.exe` path in this check and Step 5.

## Step 3 — Clone the repository

```powershell
git clone https://github.com/amitt39/anemia-tracker-app.git
cd anemia-tracker-app
git switch --detach edd63cc61ac5890bb7d9d915ab0a8f8b83783302
```

Run subsequent project commands from this folder unless noted otherwise.

## Step 4 — Install project dependencies

Install each package from its own lockfile, running these commands from the application repository root:

```powershell
npm --prefix anemia-tracker-api ci
npm --prefix anemia-tracker ci
```

## Step 5 — Create the local database and user

Set the PostgreSQL command path and connect as the administrator:

```powershell
$psql = "C:\Program Files\PostgreSQL\17\bin\psql.exe"
& $psql -U postgres -h localhost
```

When prompted, enter `postgres123`. At the PostgreSQL prompt, create the application user and database:

```sql
CREATE ROLE anemia_dev WITH LOGIN PASSWORD 'devpassword123';
CREATE DATABASE anemia_tracker OWNER anemia_dev;
\q
```

## Step 6 — Load the base schema

Set the temporary password and apply the base schema:

```powershell
$env:PGPASSWORD = "devpassword123"
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql
```

Stop if the schema command reports an error.

## Step 7 — Apply all database migrations

Apply all five migrations in order, one block at a time. Stop if a migration fails.

```powershell
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/001_add_teacher_active_status.sql
```

```powershell
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/002_school_parent_associations.sql
```

```powershell
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/003_school_password_reset.sql
```

```powershell
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/004_student_parent_contact_availability.sql
```

```powershell
& $psql -h localhost -U anemia_dev -d anemia_tracker -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/005_classroom_grade_sections.sql
```

When the migrations finish, clear the temporary password from the PowerShell environment:

```powershell
Remove-Item Env:PGPASSWORD
```

## Step 8 — Configure the backend

Create the API environment file and populate it with local settings:

```powershell
Copy-Item anemia-tracker-api\.env.example anemia-tracker-api\.env
$jwtSecret = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
@"
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://anemia_dev:devpassword123@localhost:5432/anemia_tracker
JWT_SECRET=$jwtSecret
CORS_ORIGINS=http://localhost:8081
OTP_SMS_PROVIDER=mock
ALLOW_DEV_OTP=true
RESEND_API_KEY=
RESEND_FROM_EMAIL=
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=
"@ | Set-Content anemia-tracker-api\.env
```

The JWT command requires a modern .NET API. If Windows PowerShell 5.1 rejects it, use PowerShell 7 or generate the local secret with an equivalent compatible method.

## Step 9 — Configure the frontend

```powershell
Copy-Item anemia-tracker\.env.example anemia-tracker\.env
"EXPO_PUBLIC_API_URL=http://localhost:3000" | Set-Content anemia-tracker\.env
```

## Step 10 — Optionally install demo data

Optional: run this against an isolated local database to load sample data.

```powershell
cd anemia-tracker-api
$env:SEED_DEMO_DATA_CONFIRM = "LOCAL"
node scripts/seed-demo-data.js
Remove-Item Env:SEED_DEMO_DATA_CONFIRM
cd ..
```

A successful seed creates:

- 3 schools
- 12 teachers
- 12 classrooms
- 120 students
- 120 parents
- 240 Hb tests
- 24 tablet courses
- 72 tablet doses

The seed script writes sample data and should not be run against a shared or production database.

## Step 11 — Start the backend

Start the API from the repository root:

```powershell
npm --prefix anemia-tracker-api start
```

Leave the API running.

## Step 12 — Start the frontend

In a second PowerShell session:

```powershell
cd anemia-tracker-app
npm --prefix anemia-tracker run web
```

Open the URL shown by Expo.

## Step 13 — Check the backend health endpoint

Check process liveness and database connectivity:

```powershell
Invoke-RestMethod -Uri http://localhost:3000/health
Invoke-RestMethod -Uri http://localhost:3000/ready
```

Both requests should return HTTP `200`. `/health` checks that the API process responds. `/ready` checks the database connection. Use Step 15 to verify an application operation that depends on the installed schema.

## Step 14 — Run backend tests

```powershell
npm --prefix anemia-tracker-api test
```

Some authentication tests require a dedicated test database and may be skipped without one.

## Step 15 — Test the application

1. Open the frontend URL printed by Expo.
2. Choose **Register Your School** to create a synthetic school account on the local database, or use **School Admin Login** with a seeded demo school account.
3. From the dashboard, open **Classroom Directory** and confirm it loads. An empty list is expected for a new school.

## Important Notes

- Mock OTP is enabled for local testing; real email delivery requires the appropriate Resend configuration.
- For a physical phone, set `EXPO_PUBLIC_API_URL` to the computer's local IP address instead of `localhost`.
- Use the example credentials only for isolated local development.
- Never commit `.env` files, local passwords, or generated secrets.
- No Render, Neon, or other deployment account is required for local setup.
