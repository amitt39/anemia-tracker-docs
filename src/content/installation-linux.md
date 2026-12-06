# Linux & WSL Setup

This guide targets Ubuntu-based distributions, either native Ubuntu or Ubuntu through WSL.

> **Before you begin:**
> - Native Ubuntu users start at Step 2.
> - Windows users with WSL run Step 1 from PowerShell, then use the Ubuntu terminal.

## Step 1 — Install WSL and Ubuntu (Windows only)

**Native Ubuntu users: skip this step.** Windows users can check WSL first:

```powershell
wsl --status
```

Expected result: WSL configuration details. If PowerShell reports that `wsl` is not recognized, use [Microsoft's WSL installation guide](https://learn.microsoft.com/en-us/windows/wsl/install), then run:

```powershell
wsl --install -d Ubuntu-22.04
```

Restart if prompted, initialize Ubuntu, and continue from Step 2 in the Ubuntu terminal.

## Step 2 — Update Ubuntu

```bash
sudo apt update
sudo apt upgrade -y
```

## Step 3 — Install required tools

```bash
sudo apt install -y curl git build-essential openssl
```

## Step 4 — Install NVM

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
```

## Step 5 — Install Node.js

Install Node.js 24 LTS:

```bash
nvm install 24
nvm use 24
node -v
npm -v
```

Check that Node.js is **24.3.0 or later within 24.x**. If you already use Node.js 22 LTS, **22.13.0 or later within 22.x** also works with the pinned dependencies.

## Step 6 — Install PostgreSQL

Install a current patched PostgreSQL 17 release. If Ubuntu does not offer `postgresql-17`, follow the [PostgreSQL Apt repository setup](https://www.postgresql.org/download/linux/ubuntu/#apt) first.

```bash
sudo apt install -y postgresql-17 postgresql-client-17
sudo service postgresql start
psql --version
```

The schema dump uses `\restrict` and `\unrestrict`, which PostgreSQL 17 added to `psql` in [17.6](https://www.postgresql.org/docs/17/release-17-6.html). Update the client before proceeding if it is older.

Start PostgreSQL before starting the backend, including after a system restart.

## Step 7 — Clone the repository

```bash
git clone https://github.com/amitt39/anemia-tracker-app.git
cd anemia-tracker-app
git switch --detach edd63cc61ac5890bb7d9d915ab0a8f8b83783302
```

Run subsequent project commands from this folder unless noted otherwise.

## Step 8 — Install project dependencies

Install each package from its own lockfile, running these commands from the application repository root:

```bash
npm --prefix anemia-tracker-api ci
npm --prefix anemia-tracker ci
```

## Step 9 — Create the local database and user

```bash
sudo -u postgres psql -c "CREATE ROLE anemia_dev WITH LOGIN PASSWORD 'devpassword123';"
sudo -u postgres createdb -O anemia_dev anemia_tracker
```

## Step 10 — Load the base schema

Set the local connection string and apply the base schema:

```bash
export DATABASE_URL="postgresql://anemia_dev:devpassword123@localhost:5432/anemia_tracker"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql
```

Stop if the schema command reports an error.

## Step 11 — Apply all database migrations

Apply every migration in filename order. The loop stops on failure.

```bash
for migration in anemia-tracker-api/migrations/*.sql; do
  echo "Applying $migration"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration" || exit 1
done
```

The loop applies these five required migrations:

1. `001_add_teacher_active_status.sql`
2. `002_school_parent_associations.sql`
3. `003_school_password_reset.sql`
4. `004_student_parent_contact_availability.sql`
5. `005_classroom_grade_sections.sql`

## Step 12 — Configure the backend

Create the API environment file and populate it with local settings:

```bash
cp anemia-tracker-api/.env.example anemia-tracker-api/.env
JWT_VALUE=$(openssl rand -hex 32)
sed -i "s|^NODE_ENV=.*|NODE_ENV=development|" anemia-tracker-api/.env
sed -i "s|^PORT=.*|PORT=3000|" anemia-tracker-api/.env
sed -i "s|^DATABASE_URL=.*|DATABASE_URL=$DATABASE_URL|" anemia-tracker-api/.env
sed -i "s|^JWT_SECRET=.*|JWT_SECRET=$JWT_VALUE|" anemia-tracker-api/.env
sed -i "s|^CORS_ORIGINS=.*|CORS_ORIGINS=http://localhost:8081|" anemia-tracker-api/.env
sed -i "s|^OTP_SMS_PROVIDER=.*|OTP_SMS_PROVIDER=mock|" anemia-tracker-api/.env
sed -i "s|^ALLOW_DEV_OTP=.*|ALLOW_DEV_OTP=true|" anemia-tracker-api/.env
sed -i "s|^RESEND_API_KEY=.*|RESEND_API_KEY=|" anemia-tracker-api/.env
sed -i "s|^RESEND_FROM_EMAIL=.*|RESEND_FROM_EMAIL=|" anemia-tracker-api/.env
```

## Step 13 — Configure the frontend

```bash
cp anemia-tracker/.env.example anemia-tracker/.env
sed -i 's|^EXPO_PUBLIC_API_URL=.*|EXPO_PUBLIC_API_URL=http://localhost:3000|' anemia-tracker/.env
```

## Step 14 — Optionally install demo data

Optional: run this against an isolated local database to load sample data.

```bash
cd anemia-tracker-api
npm run seed:demo
cd ..
```

The `seed:demo` wrapper is guarded for local use and sets the local confirmation required by the seed script. If you invoke the underlying script directly instead, it requires `SEED_DEMO_DATA_CONFIRM=LOCAL`.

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

## Step 15 — Start the backend

Start the API from the repository root:

```bash
npm --prefix anemia-tracker-api start
```

Leave the API running.

## Step 16 — Start the frontend

In a second Ubuntu terminal:

These commands assume the repository is in your home directory. If you cloned it elsewhere, use that path instead.

```bash
cd ~/anemia-tracker-app
npm --prefix anemia-tracker run web
```

Open the URL shown by Expo.

## Step 17 — Check the backend health endpoint

Check process liveness and database connectivity:

```bash
curl --fail-with-body http://localhost:3000/health
curl --fail-with-body http://localhost:3000/ready
```

Both requests should return HTTP `200`. `/health` checks that the API process responds. `/ready` checks the database connection. Use Step 19 to verify an application operation that depends on the installed schema.

## Step 18 — Run backend tests

Use the same repository path as Step 16 if it is not under your home directory.

```bash
cd ~/anemia-tracker-app
npm --prefix anemia-tracker-api test
```

Some authentication tests require a dedicated test database and may be skipped without one.

## Step 19 — Test the application

1. Open the frontend URL printed by Expo.
2. Choose **Register Your School** to create a synthetic school account on the local database, or use **School Admin Login** with a seeded demo school account.
3. From the dashboard, open **Classroom Directory** and confirm it loads. An empty list is expected for a new school.

## Important Notes

- Mock OTP is enabled for local testing; real email delivery requires the appropriate Resend configuration.
- For a physical phone, set `EXPO_PUBLIC_API_URL` to the computer's local IP address instead of `localhost`.
- Use the example credentials only for isolated local development.
- Never commit `.env` files, local passwords, or generated secrets.
- No Render, Neon, or other deployment account is required for local setup.
