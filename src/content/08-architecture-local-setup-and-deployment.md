# Module 8 — System Architecture, Local Setup and Deployment

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned commit:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302)  
> **Reviewed:** 30 November 2026  
> **Status:** Source-documented. Local installation and hosted deployments have **not** been executed as part of this chapter.  
> **Audience:** Full-stack learners, maintainers, contributors, project evaluators, deployment operators.  
> **Earlier modules:** [01 Authentication](./01-authentication-and-role-selection.md) · [02 School Admin](./02-school-admin-portal.md) · [03 Teacher](./03-teacher-portal.md) · [04 Parent](./04-parent-portal.md) · [05 End-to-End Workflows](./05-cross-role-end-to-end-workflows.md) · [06 Database](./06-database-and-migrations.md) · [07 API](./07-full-backend-api-reference.md).

This chapter explains **how the project is organized, how the two applications communicate, how to run them locally, which settings each environment needs, what the checked-in deployment blueprint actually deploys, and which remaining preparations are needed for public web or mobile releases**. It separates verified repository facts from recommendations and steps that still require a real run.

## 1. High-level architecture

The product has **three runtime tiers**, with one frontend codebase serving three authenticated roles. The proposed Vite *documentation website* is a **separate future project**, not part of this source revision or the live product architecture.

```mermaid
flowchart TB
    subgraph Clients["Expo client — web / Android / iOS"]
      UI["Expo Router screens"]
      Auth["Local role sessions"]
      UI <--> Auth
    end
    API["Node / Express REST API"]
    DB[("PostgreSQL")]
    Providers["Twilio SMS / Resend email"]
    UI <-->|"HTTPS or development HTTP + JSON"| API
    API <-->|"Parameterized SQL via pg"| DB
    API -->|"OTP and recovery delivery"| Providers
```

**Responsibility split:**

| Layer | Owns | Does **not** own |
| --- | --- | --- |
| Expo client (`anemia-tracker/`) | Role-specific screens, navigation, form state, request wrappers, session persistence, local schedule-date generation | Password hashes, database connection, authoritative user/role permissions |
| Express API (`anemia-tracker-api/`) | JWT issuance/validation, route authorization, validation, business writes, server-side reports, OTP/email adapters | Rendering application screens, storing durable student data inside JS memory |
| PostgreSQL (`anemia_tracker_schema.sql` + migrations) | Durable school, teacher, classroom, student, parent, Hb/course/dose data; key constraints | Automatic frontend navigation, direct JWT authorization or medical treatment decisions |
| External SMS/email | Deliver parent OTP through Twilio and school reset code through Resend when configured | Authenticating JWTs or replacing database records |

The client **never connects directly to PostgreSQL**. Its `fetch` wrappers call Express paths such as `/schools/login`, `/teacher/students` or `/parents/me/students`, and the server accesses the PostgreSQL pool. The same set of tables powers all roles; access is determined at the API level. The project is a **monorepo with two independent npm packages**, not a single Express app serving Expo output.

### 1.1 Communication and failure boundaries

```mermaid
sequenceDiagram
    participant U as User
    participant E as Expo app
    participant A as Express API
    participant P as PostgreSQL
    U->>E: Open a role screen
    E->>A: Bearer JWT + JSON request
    A->>A: Validate token, role and scope
    A->>P: Parameterized query
    P-->>A: Rows or constraint error
    A-->>E: HTTP status + JSON
    E-->>U: Data, loading state or message
```

- A frontend being reachable **does not prove the API or database is reachable**.
- `/health` confirms the API process, while `/ready` also checks database connectivity.
- Most protected API reads require a 7-day bearer JWT; there is no refresh-token endpoint. Session restoration in the Expo app makes validation calls to the backend.
- Cross-role workflows are sequential, not atomic across the entire user journey: creating a tablet course and creating its dose schedule use two separate HTTP requests.

## 2. Repository directory and ownership map

The pinned Git revision contains **88 tracked files**, including images and lockfiles. The important top-level structure is:

```text
anemia-tracker-app/
├── README.md                       # Overall project overview
├── render.yaml                     # API-only Render service blueprint
├── anemia_tracker_schema.sql       # Base PostgreSQL bootstrap dump
├── anemia-tracker/                 # Expo + React Native client
│   ├── package.json
│   ├── package-lock.json
│   ├── app.json                     # Expo app config / web output / icons
│   ├── .env.example                 # EXPO_PUBLIC_API_URL
│   ├── tsconfig.json
│   ├── eslint.config.js
│   ├── src/
│   │   ├── app/                     # Expo Router screens and layouts
│   │   │   ├── index.tsx
│   │   │   ├── role-selection.tsx
│   │   │   ├── school/
│   │   │   ├── teacher/
│   │   │   └── parent/
│   │   ├── lib/
│   │   │   ├── api-config.js        # Base URL
│   │   │   ├── school-api.js        # School/parent fetch wrappers
│   │   │   ├── teacher-api.js       # Teacher fetch wrappers + session
│   │   │   └── navigation.js        # Navigation/session helpers
│   │   └── components/             # Shared visual components
│   └── assets/                     # Icon / splash / image assets
└── anemia-tracker-api/             # Express server
    ├── package.json
    ├── package-lock.json
    ├── .env.example
    ├── index.js                     # Server and all 69 routes
    ├── otp.js                       # Parent SMS / validation / cooldown
    ├── email.js                     # School reset mail adapter
    ├── migrations/                 # 001–005 numbered SQL changes
    ├── scripts/                    # Guarded seed, inventory, reset tools
    └── test/                       # OTP, email, reset and auth tests
```

**Important boundaries:**

- `anemia_tracker_schema.sql` is at the **repository root**, not in `anemia-tracker-api/`.
- `render.yaml` is at the root but sets `rootDir: anemia-tracker-api`. Its deployment command runs in that subdirectory.
- The frontend has its **own** `package.json` and `package-lock.json`, so it needs a separate dependency install.
- `src/app` is a routing directory. Screens are files under it, including `[student_id].jsx`, `[classroom_id].jsx` and `[teacher_id].jsx` for dynamic segments.
- Shared API logic is under `src/lib`, not in a backend route of Expo Router. This is a **separate Express service**, not an Expo Router API route.
- The root, backend and frontend `.gitignore` files exclude local `.env` and dependency/build outputs. Do **not** publish secrets or a populated database in the documentation project.

## 3. Actual technology versions and scripts

These are **declared in the pinned `package.json` files**, not a statement of the versions installed on a reader's machine or those currently newest online.

| Component | Source version or library | Why used |
| --- | --- | --- |
| Expo | `~57.0.26` | Universal app tooling/runtime |
| Expo Router | `~57.0.24` | File-based routing and nested layout stacks |
| React | `19.2.3` | Component model and hooks |
| React Native | `0.86.3` | Cross-platform UI primitives |
| React Native Web | `~0.21.0` | Browser rendering of the React Native UI |
| React DOM | `19.2.3` | Web React runtime |
| AsyncStorage | `2.2.0` | Persist school/teacher/parent session keys |
| TypeScript | `~6.0.3` | `.tsx` type checking; much of the app is `.jsx` JavaScript |
| Express | `^5.2.1` | Backend routing/middleware |
| `pg` | `^8.23.1` | PostgreSQL connection pool + parameterized SQL |
| `jsonwebtoken` | `^9.0.3` | JWT creation and verification |
| `bcrypt` | `^6.0.0` | Password hashing |
| `cors` | `^2.8.6` | Browser-origin restrictions |
| `dotenv` | `^18.0.5` | Backend environment loading |

Frontend scripts (`anemia-tracker/package.json`):

| Command | Exact script | Purpose |
| --- | --- | --- |
| `npm start` | `expo start` | Start Expo development server, choose platform |
| `npm run web` | `expo start --web` | Web development |
| `npm run android` | `expo start --android` | Start and open Android target when available |
| `npm run ios` | `expo start --ios` | Start and open iOS simulator on a supported Mac setup |
| `npm run lint` | `expo lint` | ESLint |
| `npx tsc --noEmit` | CLI, **not** a package script | Type-check without emitting files |
| `npx expo export --platform web` | CLI, **not** a package script | Create production web export in `dist/` |

Backend scripts (`anemia-tracker-api/package.json`):

| Command | What it performs |
| --- | --- |
| `npm start` | `node index.js` |
| `npm run check` | `node --check` of API entry, OTP helper and demo-seed script |
| `npm test` | Runs OTP → email → reset-school-password → authorization tests sequentially |
| `npm run seed:demo` | Invokes guarded local demo-data seed (`SEED_DEMO_DATA_CONFIRM=LOCAL`) |

**Why two lockfiles?** `npm ci` installs a predictable dependency graph per package; running it only at repository root does not install either workspace because the root has no `package.json`. This repository uses npm lockfiles, not Bun; use Expo's SDK-aware `npx expo install <package>` **if adding Expo dependencies in future**.

## 4. Frontend architecture and startup flow

### 4.1 File-based navigation

The client's package `main` is **`expo-router/entry`**. `src/app/_layout.tsx` installs a root `Stack` with hidden default headers and a light/dark `ThemeProvider`. Nested `school/_layout.jsx`, `teacher/_layout.jsx` and `parent/_layout.jsx` define their own `Stack` navigation trees. There is **no bottom tab navigator** in these three role layouts.

| Screen group | Example URL/file | Role |
| --- | --- | --- |
| Public welcome | `/` → `src/app/index.tsx` | Session-aware landing and role buttons |
| Role selection | `/role-selection` | Choose School, Teacher or Parent |
| School auth | `/school/login`, `/school/register`, `/school/forgot-password`, `/school/reset-password` | School Admin |
| School workspace | `/school/dashboard`, `students`, `teachers`, `classrooms`, `parents`, `reports`, `tablets`, `profile` and ID-based detail routes | School Admin |
| Teacher auth/workspace | `/teacher/login`, `/teacher/dashboard`, `classrooms`, `students`, `hb-tests`, `tablet-doses`, ID-based detail routes | Teacher |
| Parent auth/workspace | `/parent/login`, `/parent/dashboard` | Parent |
| Legacy routes | `/login`, `/register`, `/dashboard`, `/explore` | Redirect to current entry routes |

The route screens and their complete behavior are documented in **Modules 01–04**. This module focuses on how those screens are loaded and connected, rather than repeating every form field.

### 4.2 Session restore and precedence

At `/`, `src/app/index.tsx`:

1. Checks AsyncStorage key `token` (school), calls `GET /schools/me` and redirects to `/school/dashboard` if valid.
2. Otherwise checks `teacher_token`, calls `GET /teachers/me`, redirects to `/teacher/dashboard` if valid.
3. Otherwise checks `parent_token`, calls `GET /parents/me/students`, redirects to `/parent/dashboard` if valid.
4. If none passes, renders the welcome screen.

The order is **School → Teacher → Parent**, not “whichever logged in most recently.” A network connection error may preserve the corresponding local token while allowing the restore routine to continue to the next role. Other failures may clear that role's stored keys. `src/lib/navigation.js` has a **different, lighter** `getStoredSessionDestination()` helper used at `/role-selection`: it only checks if the three keys exist, without calling the API. Consequently, route selection and server-validated restoration do not provide identical guarantees.

| Role | Key session storage fields | Typical validation call | Logout/clearing helper |
| --- | --- | --- | --- |
| School | `token`, `school_id` | `/schools/me` | `clearSchoolSession` in `school-api.js` |
| Teacher | `teacher_token`, `teacher_id`, `teacher_school_id`, teacher name/email/school name | `/teachers/me` | `clearTeacherSession` in `teacher-api.js` |
| Parent | `parent_token`, `parent_id`, `parent_phone` | `/parents/me/students` | Explicit AsyncStorage removal in parent screens/root |

Stored JWTs live on the device/browser via AsyncStorage. The backend remains the authoritative source for current permissions. No JWT refresh endpoint, session introspection dashboard or centralized auth state store appears in the checked-in code.

### 4.3 Networking and API wrapper design

`src/lib/api-config.js` contains only:

```js
const configuredUrl = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';
export const API_BASE_URL = configuredUrl.replace(/\/$/, '');
```

Two wrapper files consume this base URL:

- `src/lib/school-api.js`: School Admin calls **and** Parent OTP/invitation/child/dose calls.
- `src/lib/teacher-api.js`: Teacher login/profile/class/student/Hb/course/scheduling calls and teacher session helpers.

Both wrappers use `fetch(`${API_BASE_URL}${path}`)` with JSON headers and `credentials: 'include'`. Protected requests supply `Authorization: Bearer <token>`. The wrappers parse JSON, map common request errors, and translate network `TypeError` into an unavailable-server message. This is **not** a generated API client; endpoint paths and payloads are written manually. The shared fetch helpers are similar but **not identical**: school/parent failures retain some `error.status`/`error.code` fields that the teacher wrapper does not preserve on every branch.

There is no frontend `pg` connection string. The frontend's `EXPO_PUBLIC_API_URL` is **a public endpoint URL, not a secret**. Expo inlines `EXPO_PUBLIC_` values into client bundles; do not place JWT secrets, database passwords, Twilio tokens or Resend API keys in those variables. See [Expo's environment variables guide](https://docs.expo.dev/guides/environment-variables/).

### 4.4 Expo app identity and current app config

The checked-in `anemia-tracker/app.json` sets:

| Key | Value / implication |
| --- | --- |
| `expo.name`, `expo.slug` | `anemia-tracker` |
| `expo.version` | `1.0.0` (app metadata, not proof of a shipped binary) |
| `orientation` | `portrait` |
| `scheme` | `anemiatracker` custom URL scheme |
| `userInterfaceStyle` | `automatic`; navigation theme responds to system color scheme |
| `icon` / splash plugin | Assets under `assets/images/`, splash color `#59253e` |
| Android adaptive icon | Separate background, foreground and monochrome assets |
| `android.predictiveBackGestureEnabled` | `false` |
| `web.output` | **`static`** (critical deployment caveat in §10) |
| `plugins` | `expo-router`, `expo-splash-screen` |
| `experiments` | `typedRoutes: true`, `reactCompiler: true` |

There is **no checked-in `eas.json`**, explicit Android `package` name, or iOS `bundleIdentifier`. `ios/` and `android/` native directories are not tracked; this is consistent with an Expo project using generated native projects when needed. Do not advertise that Android/iOS store releases have already been configured. The root layout calls `SplashScreen.preventAutoHideAsync()`; no explicit `SplashScreen.hideAsync()` call appears under `src/`. This is worth a device startup verification, **not by itself proof** that the splash is stuck.

## 5. Backend startup and data flow

`anemia-tracker-api/index.js` is both **the sole route module** and the process entry. Its startup order is:

1. `dotenv` reads environment configuration.
2. Express installs CORS and JSON body parsing; the `pg` pool is constructed from `DATABASE_URL`.
3. Rate limiters, JWT/role middleware and all 69 handlers are registered.
4. When executed directly (`require.main === module`), `startServer()` validates environment variables.
5. It runs `SELECT 1` against PostgreSQL **before** listening for requests.
6. If database connection succeeds, it listens on `0.0.0.0` at `PORT` (default `3000`). If it fails, startup exits with an error.
7. SIGINT/SIGTERM close the HTTP server and database pool, with a 10-second force-exit guard.

The server exports `{app, pool}` for tests. Global request errors normally respond as JSON `{ "message": "Internal server error" }`, while malformed JSON gives 400 and unknown routes give 404. The 69 methods/paths, payloads, scope checks and error cases are documented in [Module 07](./07-full-backend-api-reference.md).

**Health/readiness distinction:**

| Endpoint | Behavior | Suitable conclusion |
| --- | --- | --- |
| `GET /health` | HTTP 200 while Express process handles requests; `{ "message": "API process is running" }` | Process reachable; **does not confirm database** |
| `GET /ready` | Runs `SELECT 1`; HTTP 200 when DB works, 503 otherwise | API-to-database connectivity at request time |

### 5.1 Persistent model

The base schema plus five numbered migrations produce an **expected 11-table application model**. Principal relationships:

- `schools` → `teachers` and `classrooms`; classroom optionally references assigned teacher.
- `classrooms` → `students`.
- `parents` ↔ `school_parents` ↔ `schools` (invitation/association state).
- `parents` ↔ `student_parents` ↔ `students` (child-link state).
- `students` → `hb_tests` → `tablet_courses` → `tablet_doses`.
- `school_password_reset_challenges` stores hashed reset authorization and expiration.

The base schema is **not** enough for the current backend; migrations add teacher activity status, school-parent associations, password recovery/session version, missing parent-contact flag and structured classroom grade/section. The schema has keys and constraints but does **not** independently enforce all authorization rules; API queries are the main security boundary. See [Module 06](./06-database-and-migrations.md) for complete table, column and FK catalog.

## 6. Configuration: two environments, different responsibilities

### 6.1 Backend `.env`

The example is at `anemia-tracker-api/.env.example`. Create your own **untracked** `anemia-tracker-api/.env` with environment-specific, safe values; **never publish real credentials**. Fields:

| Variable | Mandatory? | Source behavior / example form |
| --- | --- | --- |
| `NODE_ENV` | Optional for startup; use `production` on hosted API | Production disables mock/dev OTP output and requires explicit CORS origins |
| `PORT` | Optional | Listener port; default 3000 |
| `DATABASE_URL` | **Yes** | PostgreSQL connection URI; use a **dedicated development DB** locally |
| `JWT_SECRET` | **Yes** | Long, random server-only signing value |
| `CORS_ORIGINS` | **Required when NODE_ENV=production** | Comma-separated browser-origin allowlist; default localhost:8081 outside production |
| `OTP_SMS_PROVIDER` | Parent OTP, except explicit development gate | `mock` in nonproduction or `twilio` with credentials |
| `ALLOW_DEV_OTP` | Optional development only | Exactly `true` plus nonproduction permits OTP in API responses |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Needed for Twilio production delivery | Real SMS account configuration, server-only |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Needed for real school recovery email | Resend sender identity/credential, server-only |

The API's default allowed web origin is `http://localhost:8081`. CORS is a **browser** restriction; adding a physical mobile phone's IP as an origin will not fix an unreachable host. Production `CORS_ORIGINS` should contain the **web page origin** (scheme + hostname + optional port), not an API route or a device LAN address unless that browser origin truly needs access. The API sets `credentials: true` in CORS and also issues an HttpOnly password-reset cookie; cross-origin cookie acceptance still depends on browser policies and site context.

**Do not commit** `.env`, a credential-laden shell transcript, or screenshots showing a connection URI. The repository's `.gitignore` patterns already exclude `.env`; maintain that protection in other docs/CI systems.

### 6.2 Frontend `.env`

The **only** variable in `anemia-tracker/.env.example` is:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:3000
```

This is suitable when the frontend browser and backend are both reachable on the **same machine** and port. For a physical phone, use a backend address reachable **from that phone**, such as a correctly configured LAN host or an accessible HTTPS deployment. Change the value for the target **before bundling/exporting**; Expo's public environment variables are inlined into the JavaScript bundle rather than read from the API server at runtime. A production build containing `localhost:3000` will try to contact the end user's own device, which is almost certainly wrong.

### 6.3 Example environment pairing — concept, not deploy-ready secrets

| Environment | Expo `EXPO_PUBLIC_API_URL` | API `DATABASE_URL` | API CORS |
| --- | --- | --- | --- |
| Local browser, same PC | `http://localhost:3000` | Local **development** PostgreSQL | `http://localhost:8081` if Expo runs there |
| Physical device on LAN | `http://<reachable-computer-LAN-IP>:3000` | Local development PostgreSQL on server PC | Only browser origins as needed; phone network access requires host/firewall reachability |
| Android emulator | `http://10.0.2.2:3000` **only when the emulator-to-host mapping reaches your backend** | Local development PostgreSQL | Web browser origin list is a separate issue |
| Deployed Expo web/native | `https://<actual-API-domain>` | Hosted production PostgreSQL | Deployed **web frontend** HTTPS origin(s) |

Angle-bracket values above are placeholders, **not literal values to paste into `.env`**. Never use the same database for learning seed data and real student records.

## 7. End-to-end local installation (fresh, isolated development environment)

**Goal:** Run the Expo frontend, Express backend and a dedicated PostgreSQL database locally, without touching existing student data. These are documented instructions; they were **not executed against the user's setup**. The example commands below use Bash (`Linux`, `macOS` shell or **WSL**) and assume the commands are started from the repository root unless the heading explicitly changes directory. Windows PowerShell equivalents are in §8.3.

### 7.1 Prerequisites

| Tool | Why | Verification |
| --- | --- | --- |
| Node.js and npm, compatible with Expo SDK 57 | Client tooling, API runtime, installs | `node --version`, `npm --version` |
| Git | Obtain source and track version | `git --version` |
| PostgreSQL server **and** `psql` client | Local persistence and schema import | `psql --version`; separately confirm DB server reachable |
| Browser | Fastest first UI walkthrough | Visit Expo web dev URL |
| Optional Android phone/Expo Go or Android emulator | Native device behavior | Expo CLI/device setup |
| Optional Mac with iOS Simulator | Local iOS testing | iOS tooling (not available on standard Windows/WSL) |

The project declares **Expo 57**, so check [Expo SDK 57 documentation](https://docs.expo.dev/versions/v57.0.0/) and the [official development setup guide](https://docs.expo.dev/get-started/set-up-your-environment/) before troubleshooting SDK compatibility. No minimum Node engine is declared in this repository's two `package.json` files; select a Node version supported by the Expo SDK and PostgreSQL tooling, rather than assuming whatever is installed will work.

### 7.2 Get the pinned code and install both dependency trees

If the repository is not already on your machine:

```bash
git clone https://github.com/amitt39/anemia-tracker-app.git
cd anemia-tracker-app
```

For a **reproducible documentation reference**, inspect the checkout's commit:

```bash
git rev-parse HEAD
git status --short
```

The documentation was written against `edd63cc61ac5890bb7d9d915ab0a8f8b83783302`. A later `main` commit can legitimately differ; compare it before relying on exact route/config behavior. If you choose to reproduce the historical revision, do so in a separate safe checkout instead of overwriting any uncommitted work.

Install the packages **separately**:

```bash
cd anemia-tracker-api
npm ci
cd ../anemia-tracker
npm ci
cd ..
```

`npm ci` uses the checked-in lockfiles. Do not assume `npm install` at the root sets up either package. No `npm run build` command is declared at the repository root.

### 7.3 Create a NEW development database

Before running SQL, choose a **new, empty** local database such as `anemia_tracker_dev` and confirm the connection target. **Do not import the base dump on top of a populated database**, and do not use a production URI.

Example, if your local PostgreSQL has an accessible `postgres` role:

```bash
createdb -h 127.0.0.1 -U postgres anemia_tracker_dev
```

This is only an example; local PostgreSQL authentication varies (on WSL Ubuntu, peer authentication and Linux OS users may differ). A `createdb` permission/authentication error is a setup issue; **do not compensate by changing or dropping another database**. Use an existing authorized development database owner/role as appropriate.

From the **repository root**, apply the base dump to that specific empty database using `psql`:

```bash
psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev \
  -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql
```

The base dump contains `psql`-specific backslash commands such as `\restrict`; use a compatible `psql` executable rather than pasting the dump into a tool that only accepts plain SQL statements. Stop if import fails; don't proceed to seed/test as if the schema were complete.

Apply **all five migrations in order** to the **same** database:

```bash
psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev -v ON_ERROR_STOP=1 \
  -f anemia-tracker-api/migrations/001_add_teacher_active_status.sql

psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev -v ON_ERROR_STOP=1 \
  -f anemia-tracker-api/migrations/002_school_parent_associations.sql

psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev -v ON_ERROR_STOP=1 \
  -f anemia-tracker-api/migrations/003_school_password_reset.sql

psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev -v ON_ERROR_STOP=1 \
  -f anemia-tracker-api/migrations/004_student_parent_contact_availability.sql

psql -h 127.0.0.1 -U postgres -d anemia_tracker_dev -v ON_ERROR_STOP=1 \
  -f anemia-tracker-api/migrations/005_classroom_grade_sections.sql
```

| Migration | Adds or changes | What may fail without it |
| --- | --- | --- |
| `001_add_teacher_active_status.sql` | `teachers.is_active` | Teacher login / status guards |
| `002_school_parent_associations.sql` | `school_parents`, approval timestamps/backfill | Parent membership/invitations and verified child access |
| `003_school_password_reset.sql` | School session version and reset challenges | School authentication/session invalidation and reset routes |
| `004_student_parent_contact_availability.sql` | Student missing-contact flag | Student enrollment with new contact-availability model |
| `005_classroom_grade_sections.sql` | `grade_name`, `section_name` and unique index | Structured class/section operations |

The expected post-migration application schema contains **11 tables**. The repository provides SQL files but **no application startup migration runner** or checked-in migration ledger that automatically records which files were applied. Maintain an operations log of the schema revision and successful migration commands. The detailed migration/backfill implications are in Module 06.

### 7.4 Configure the backend and frontend files

From the root:

```bash
cp anemia-tracker-api/.env.example anemia-tracker-api/.env
cp anemia-tracker/.env.example anemia-tracker/.env
```

Edit `anemia-tracker-api/.env` in a local editor:

- Point `DATABASE_URL` to the **new** `anemia_tracker_dev` database with your proper local credentials (URI user/password, host/port and database must match).
- Set a unique, non-example `JWT_SECRET` value; never paste it into a public issue or screenshot.
- Keep `NODE_ENV=development` while explicitly testing mock/development OTP flows.
- Set `CORS_ORIGINS` to the actual browser origin from which Expo web is served (the example defaults to `http://localhost:8081`).
- For a **dev-only** OTP walkthrough, the sample `OTP_SMS_PROVIDER=mock` and `ALLOW_DEV_OTP=true` allow development OTP return. Never use those settings for a real deployment.

Edit `anemia-tracker/.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:3000
```

Adjust that URL if the browser/phone/emulator cannot reach the API on the same computer. **The frontend must use the backend URL, not the PostgreSQL URL and not the Expo Metro development URL.**

### 7.5 Start in separate terminals

Terminal **A: Express API**:

```bash
cd anemia-tracker-api
npm start
```

Expected behavior from source: the process checks `JWT_SECRET` and `DATABASE_URL`, runs `SELECT 1`, then reports that the API is running on its configured port. It is not enough to merely see npm start the process; the database probe must pass.

From a separate terminal (or browser), check HTTP responses:

```bash
curl -i http://localhost:3000/health
curl -i http://localhost:3000/ready
```

Expected `200` bodies: `{"message":"API process is running"}` and `{"message":"API is ready"}` respectively. These commands do not read private student records or mutate the database.

Terminal **B: Expo web**:

```bash
cd anemia-tracker
npm run web
```

Open the URL printed by Expo CLI (often `http://localhost:8081`; check the **actual** port). The welcome/role selection should load. The app starts with a **public screen**, so a successfully rendered landing page doesn't prove authentication, DB tables or OTP sending are working.

Terminal **C** (optional): run checks, follow logs, or use `psql` read-only queries against your designated dev database. **Do not** leave your production connection string in the shell used for test/seed commands.

### 7.6 First synthetic user walkthrough

After readiness passes and the frontend can reach the backend:

1. Create a **fake** school using School Admin registration, or on a disposable DB create demo accounts deliberately (§9.3).
2. Log in as the school, create one teacher and a class/section assigned to that teacher.
3. Enroll a fake student, either with a synthetic eligible parent phone in development mode or selecting contact unavailable.
4. Log in as the teacher, locate the assigned student and record a **synthetic** Hb test.
5. Create a course linked to that Hb record and schedule dates; inspect what persists if the second API call fails.
6. Test parent OTP/child-link rules and parent dose marking **only on synthetic accounts**.
7. Check school reports; expect the metrics to be derived from existing rows rather than automatically diagnosing anemia.

See Module 05 for the complete cross-role E2E script; Modules 01–04 contain every form/screen. No one should enter real children's medical information into an unvalidated local/demo deployment.

## 8. Browser, Android, iOS and Windows/WSL networking

### 8.1 Why `localhost` changes meaning

`localhost` resolves to **the machine executing that particular request**. A desktop browser can usually reach a local Express server at `localhost:3000`. A physical phone running Expo Go tries to reach **the phone itself** at `localhost:3000`, so the request fails even while the desktop browser works. An Android emulator has its own network namespace. A Windows app and a process inside WSL may also have forwarding/firewall boundaries depending on their configuration.

| Frontend target | Typical API URL to test | Important condition |
| --- | --- | --- |
| Browser on same machine | `http://localhost:3000` | Express listening and port 3000 reachable |
| Browser on different machine | `http://<host-LAN-IP>:3000` | Same LAN, host firewall and listener permit access |
| Physical Android/iOS device | `http://<host-LAN-IP>:3000` | Device can reach server's host; production should use HTTPS |
| Standard Android emulator | `http://10.0.2.2:3000` | Emulator host alias maps to a reachable API; if API runs inside WSL, extra forwarding may be needed |
| iOS Simulator on Mac | Host's local API address can usually be used | Only on supported macOS tooling |
| Public website | `https://<published-API-host>` | Production backend configured and HTTPS/browser origin accepted |

The **Expo development URL** and **API URL** are two independent network destinations. Expo CLI's `--tunnel` can help the device reach **Metro**, but **does not automatically tunnel your Express API**. A phone can render screens yet fail API calls until the backend's address is reachable separately. Official reference: [Expo — Start developing](https://docs.expo.dev/get-started/start-developing/).

### 8.2 Android and iOS development

For an Android phone or emulator:

```bash
cd anemia-tracker
npx expo start
```

Use the displayed QR/Expo Go workflow for a physical device; press the platform key indicated by the CLI or use `npm run android` if an Android emulator is installed. Before launching, set `EXPO_PUBLIC_API_URL` to an address that the phone/emulator can reach **and restart/reload the bundle after changes**. Expo Go compatibility with any future native package additions must be checked; a custom development build may be needed for native modules outside Expo Go.

For iOS simulation, use a properly configured **Mac** with compatible simulator tooling; the repository provides `npm run ios`, but this command alone does not make Xcode/iOS Simulator available on Windows. For hosted native builds, see §10.3. The checked-in code does **not** include native package IDs or EAS profiles, so release preparation is not complete.

### 8.3 Windows PowerShell versus WSL

**On Windows PowerShell**, open the cloned root and use PowerShell's file-copy syntax:

```powershell
Copy-Item anemia-tracker-api\.env.example anemia-tracker-api\.env
Copy-Item anemia-tracker\.env.example anemia-tracker\.env
```

Node/npm commands (`npm ci`, `npm start`, `npm run web`) are otherwise the same, provided Node is installed in the environment actually running them. PostgreSQL tooling (`psql`, `createdb`) must likewise be installed and available in that terminal.

**On Ubuntu in WSL**, use Bash syntax (`cp`, `export`, `psql`, `npm`). A common low-friction local arrangement is to run **PostgreSQL, Express, and Expo CLI in the same WSL distribution**, then open Expo web in your Windows browser through the forwarded localhost port if Windows/WSL networking supports it. This simplifies development, but it is **not a promise** that every WSL configuration forwards the API to LAN devices or an Android emulator.

For each failing connection, check the network path **from the actual requester**, in order:

1. Is the API process listening at the expected port and does `/ready` return 200 inside WSL?
2. Can the Windows browser reach the same API through the intended Windows/WSL address?
3. Can the phone/emulator independently open the `/health` endpoint using the address in `EXPO_PUBLIC_API_URL`?
4. Are Windows Firewall/WSL networking mode, Wi-Fi isolation, CORS (for web), and HTTPS policies involved?
5. If connecting through a hosted/tunneled address, are both the frontend and backend endpoints actually available, separately?

Do not blindly disable firewalls, expose PostgreSQL to the internet or forward privileged ports as a shortcut. Choose the minimal local network access appropriate to a development environment.

## 9. Checks, test suites, and safe demo data

### 9.1 Static and build checks

```bash
# Terminal in anemia-tracker-api/
npm run check

# Terminal in anemia-tracker/
npm run lint
npx tsc --noEmit
npx expo export --platform web
```

**Observed during this documentation review:** `npm run check` in the backend **passed** Node syntax checks at the pinned commit. This does **not** prove Express/database requests pass. The analysis workspace did **not** have either package's `node_modules` installed, so frontend lint/typecheck/export and API integration tests were **not run**. Their outcomes remain open verification items, not implied successes.

The frontend's `tsconfig.json` extends `expo/tsconfig.base`, enables `strict`, and maps `@/*` to `src/*`. It includes TS/TSX files but the app also has many JavaScript/JSX screens; passing TypeScript alone would not guarantee all screens or requests are correct. The ESLint config imports Expo's flat config and ignores `dist/` and `.expo/`.

### 9.2 Backend automated tests and safety gate

```bash
cd anemia-tracker-api
npm test
```

The script runs four test files sequentially:

1. `test/otp.test.js`: phone validation, mock/Twilio provider and resend/OTP state.
2. `test/email.test.js`: Resend configuration, mocked success and safe failures.
3. `test/reset-school-password.test.js`: Maintenance script's confirmation/environment conditions.
4. `test/authorization.test.js`: DB-backed role and school isolation, classroom, student and related behavior.

**Critical:** `authorization.test.js` only runs its DB-backed cases when `TEST_DATABASE_URL` is set **and differs from `DATABASE_URL`**. If not, those cases are **skipped**. Even if other test files pass, an overall process exit success is **not proof all DB authorization scenarios were executed**. On a verified **isolated test database**, supply `TEST_DATABASE_URL` according to the project's test file, ensure migrations applied, and inspect *pass, fail, skip counts*. Never point these tests at user/student/production data.

### 9.3 Demo seed, deliberately opt-in

The repository contains `scripts/seed-demo-data.js`. On a verified, empty/disposable **localhost development database**, you may run:

```bash
cd anemia-tracker-api
npm run seed:demo
```

Its guard requires `SEED_DEMO_DATA_CONFIRM=LOCAL` or `REMOTE`. The `npm run seed:demo` wrapper sets `LOCAL` and refuses non-local hostname targets. The seed uses a pinned DB transaction and insert/upsert logic; it **does not truncate tables**, but a repeat run can **update** existing demo schools, teacher passwords/activity, grades, health tests, course dates and dose statuses. It prints the demo login credentials in console output. Treat it as a **data-writing utility**, not a harmless read-only initializer.

It defines **three synthetic schools**, **12 teachers**, **12 classrooms** and **120 students** (10 students × 4 classes × 3 schools), with generated parent links, two Hb tests per student and some courses/doses. It uses `Demo@12345` for demo school/teacher accounts. The script also creates verified parent links even for some students flagged `parent_contact_unavailable`, so its state is **not a guarantee** of authentic human onboarding behavior. Full seed caveats are in Module 06.

The backend README documents a separate **explicit `REMOTE` opt-in** for hosted demo seeding. This chapter does **not recommend executing it on a production or shared student database**, and no remote seed was performed during review.

### 9.4 Schema inventory (read-only with explicit opt-in)

The API includes a catalog-inspection script, but it refuses to run without an explicit local opt-in:

```bash
cd anemia-tracker-api
ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local
```

Only run this after **manually** verifying the `DATABASE_URL` target is local, nonproduction and authorized. It refuses `NODE_ENV=production`; it lists current tables, columns, indexes and constraints. It **does not prove migration history** and does not modify data. This source analysis did not run it against a real database.

### 9.5 Maintenance scripts and limits

| Script | Purpose | Caution |
| --- | --- | --- |
| `scripts/reset-school-password.js` | Interactive maintenance password reset by school ID | Disabled in production and requires confirmation; **does not increment session_version**, unlike API password changes |
| `scripts/reset-teacher-password.js` | Teacher password maintenance | Consult the script's exact target/confirmation checks before running |
| `scripts/diagnose-parent-phones.js` | Inspect phone-related data | Use only on an authorized target; phone numbers are personal data |
| `scripts/schema-inventory.js` | Inspect catalog | Read-only but explicitly gated |
| `scripts/seed-demo-data.js` | Insert/upsert demo fixture data | Writes many rows; must never be mistaken for a test of real onboarding |

The repository has no general migration rollback tool, no generated OpenAPI contract, and no automatic cross-role E2E browser/device test in its package scripts. Module 09 will catalog testing and maintenance in greater detail.

## 10. Deployment architecture: what is configured today

### 10.1 Render blueprint deploys **only the Express API**

The repository-root `render.yaml` defines **one** service:

```yaml
services:
  - type: web
    name: anemia-tracker-api
    runtime: node
    rootDir: anemia-tracker-api
    buildCommand: npm ci
    startCommand: npm start
    healthCheckPath: /health
    plan: free
```

Its environment block declares `NODE_ENV=production` and unresolved `sync: false` fields for database, JWT, CORS, Twilio and Resend credentials. `sync: false` means the operator supplies values separately; the secrets are **not stored in this YAML file**. See [Render's Blueprint documentation](https://render.com/docs/infrastructure-as-code).

**What's missing from the blueprint:**

- No PostgreSQL instance definition (the database is expected to exist already).
- No migration execution or migration tracking.
- No Expo web/static-site service.
- No Expo Android/iOS build profiles or app-store submission.
- No separate documentation website.
- No periodic background worker, scheduler, backup job or monitoring alert definition.

Do not call this a full-stack one-click deployment. It is an **API service configuration**, and the operator must provision the database, install its schema, provide secrets and deploy frontend separately.

### 10.2 Safe API deployment checklist (not performed)

**Preflight — isolated environment:**

1. Create or select an **authorized empty hosted PostgreSQL database**. Record its region/connection policy. Ensure backups and access controls are understood **before** accepting sensitive student data.
2. Load the checked-in base dump and migrations 001–005 **into that database only**, in order. Use a migration-capable operator role, then run the application with appropriately limited DB permissions where practical. Keep credentials out of commit history and copyable logs.
3. Validate the expected schema tables/columns, especially `school_parents`, `school_password_reset_challenges`, `session_version`, `is_active`, parent-contact flag and grade/section fields. No server startup step automatically migrates these.
4. Deploy through Render's Blueprint or configure a Node web service manually with root `anemia-tracker-api`, build `npm ci` and start `npm start`. `render.yaml` specifies a `free` plan, but plan availability/pricing is a current-hosting matter and **not guaranteed by this source file**.
5. Supply the required production variables below in hosting secrets/environment, not `render.yaml` plaintext.
6. Confirm startup/database probe succeeded in deploy logs. Check both `/health` and `/ready` on the **actual deployed API URL**.
7. Configure frontend `EXPO_PUBLIC_API_URL` to that HTTPS URL **at bundle/build time**; configure browser origins in API CORS settings before web testing.
8. Verify one synthetic school login, password recovery, teacher flow and parent OTP with the intended providers; review HTTP headers and security behavior in a safe environment.
9. Only after explicit authorization and privacy/security review should the system handle real children's contact or health records.

**Production backend variable list derived from `render.yaml` and `index.js`:**

| Key | Expected production state |
| --- | --- |
| `NODE_ENV` | `production` (already specified as Blueprint value) |
| `DATABASE_URL` | Actual hosted PostgreSQL URI, secret |
| `JWT_SECRET` | Long random signing secret, secret |
| `CORS_ORIGINS` | Nonempty, explicit comma-separated deployed **web frontend origin(s)** |
| `OTP_SMS_PROVIDER` | `twilio` for real parent SMS delivery |
| `TWILIO_ACCOUNT_SID` | Configured sender account |
| `TWILIO_AUTH_TOKEN` | Secret |
| `TWILIO_FROM_NUMBER` | Authorized sending number |
| `RESEND_API_KEY` | Secret |
| `RESEND_FROM_EMAIL` | Verified sender address |
| `ALLOW_DEV_OTP` | **Unset/disabled**; production code refuses development OTP output/mock path |

**Operational observation:** Render's blueprint health-check path is `/health`, which only says the Express process is alive; `/ready` is stronger because it probes the database. The API performs a database probe **once during startup**, but a later DB outage can still leave `/health` returning 200. For meaningful readiness/alerts, monitor `/ready` separately. Don't modify health-check routing without considering platform startup expectations.

### 10.3 Native app distribution (preparation required)

The frontend is written for React Native + Expo, so Android and iOS native builds are *technically possible* from the codebase. That is **not equivalent to proof of a submitted/published app**.

What would need to be defined, checked and tested before using EAS builds:

- Expo account/project association and appropriate build profiles (no `eas.json` is checked in).
- Unique Android `package` and iOS `bundleIdentifier` in app configuration, plus certificates/signing requirements.
- Build-time production `EXPO_PUBLIC_API_URL`, app icon/splash checks and correct permission/plugin configuration.
- Compatibility of every native library with **Expo SDK 57** and current build toolchains.
- Release/privacy/legal requirements appropriate for student health and parent contact data.
- Actual Android/iOS device tests, including OTP, deep links and app restarts.

Official release references: [Expo SDK 57](https://docs.expo.dev/versions/v57.0.0/), [EAS Build](https://docs.expo.dev/build/introduction/), and [EAS CLI workflows](https://docs.expo.dev/eas/). The current frontend project uses npm; when adding build tooling, use the appropriate documented `npx eas-cli@latest` invocation, not an assumed globally installed command. This chapter **does not run a cloud build or publish an application**.

## 11. Production web export and dynamic route limitation

The Expo app sets `"web": { "output": "static" }` in `app.json`. The repository's own frontend README recommends:

```bash
cd anemia-tracker
npx expo export --platform web
```

According to [Expo's static rendering guide](https://docs.expo.dev/router/web/static-rendering/), a web export writes HTML/assets to `dist/`. This is **not** the same as a single-page app with a universal index.html fallback; static generation needs known routes at build time for parameterized paths.

The repository contains these dynamic routes:

| File-based route | Example conceptual URL | Generation status in pinned source |
| --- | --- | --- |
| `school/teachers/[teacher_id].jsx` | `/school/teachers/7` | No `generateStaticParams` found |
| `school/classrooms/[classroom_id].jsx` | `/school/classrooms/4` | No `generateStaticParams` found |
| `school/students/[student_id].jsx` | `/school/students/16` | No `generateStaticParams` found |
| `teacher/classrooms/[classroom_id].jsx` | `/teacher/classrooms/4` | No `generateStaticParams` found |
| `teacher/students/[student_id].jsx` | `/teacher/students/16` | No `generateStaticParams` found |

**Consequence:** The current configuration does **not establish** that arbitrary dynamic detail pages will work after uploading `dist/` to a static host, especially on direct navigation/browser refresh. Route strings may navigate during a running client session, but this is not proof that the corresponding deep-link HTML was exported. A safe deployment decision needs one of:

1. A verified routing/build approach that supports authenticated dynamic IDs, such as a suitable server-rendering/hosting architecture; or
2. Appropriate static route generation where route IDs are known and safe at build time (less suitable for private, changing school data); or
3. A different explicitly supported web routing/output strategy chosen after testing against Expo SDK 57.

**Do not blindly add SPA fallback rewrites** or claim `web.output=static` already supports every dynamic route. Consult the [version-matched Expo docs](https://docs.expo.dev/versions/v57.0.0/) when implementing a fix. Before publishing the web frontend, test a direct refresh on several synthetic dynamic URLs, not just the home page.

### 11.1 Browser CORS and password-reset cookies

Cross-origin web authentication is an additional deployment boundary:

- `src/lib/school-api.js` uses `credentials: 'include'` in the fetch wrapper.
- The Express CORS middleware allows credentials but requires the origin to be in `CORS_ORIGINS`.
- School password-reset verification writes an **HttpOnly, SameSite=Strict**, production **Secure** cookie, with path `/schools/password-reset`, and production does **not** return the reset token in JSON.
- The completion call submits that cookie (unless the nonproduction reset token body is used).

If frontend and API are hosted on **different sites** (not just different origins on the same site), `SameSite=Strict` can prevent the browser from sending that cookie even after CORS permits the frontend origin. This is a **source-derived integration risk**, not a runtime-confirmed failure for a specific hosting domain. Test production password recovery in the intended real domain topology, with browser developer tools. The solution may require deliberate same-site deployment and/or a reviewed reset-authorization transport design. Never weaken cookie security reflexively to get a quick demo working.

### 11.2 Production environment replacement

`EXPO_PUBLIC_API_URL` is inlined into Expo's client JavaScript during bundling, as documented by [Expo](https://docs.expo.dev/guides/environment-variables/). Therefore:

- Building with localhost and changing only the **API host's** `DATABASE_URL` or CORS settings does not fix the built frontend.
- Changing an environment variable in an already uploaded **static export** generally requires **re-exporting and redeploying the frontend**.
- Browser web origin and API URL have different meanings: the API URL points **to** the server; CORS allows the origin **from which** the browser page sends requests.
- An EAS/native build likewise needs an appropriate target API URL embedded or supplied using the supported release configuration. No frontend API URL is supplied by `render.yaml`.

## 12. Architecture and deployment findings to resolve

These items are **observations based on source/config or documented external platform behavior**, not claims that they were reproduced against a real production deployment.

| ID | Issue/consideration | Evidence | Impact / recommended validation |
| --- | --- | --- | --- |
| ARCH-01 | API-only hosting blueprint | `render.yaml` has one Node web service, no DB/frontend | Document separate DB + frontend provisioning; test a true 3-tier deployment |
| ARCH-02 | Missing migration runner/history | Base SQL and five SQL migration files; API startup only probes DB | Explicit schema version tracking, safe migrations and rollback policy needed |
| ARCH-03 | Dynamic Expo routes with static web output | `app.json` sets `web.output=static`; five `[id]` route files; no `generateStaticParams` | Deep-link/export failure risk; verify or change architecture |
| ARCH-04 | Public client API URL defaults to localhost | `api-config.js`, `.env.example` | Remote phones and deployed bundles won't reach user's PC; set reachable HTTPS origin for production |
| ARCH-05 | No native EAS release config | No tracked `eas.json`, package IDs or native project folders | Prepare signing/build IDs/profiles and real-device verification |
| ARCH-06 | Password-reset cookie site policy | `index.js` reset cookie `SameSite=Strict`, Secure in production; fetch credentials included | Cross-site hosted frontend/API reset completion may fail; verify actual domain topology |
| ARCH-07 | Render health probe is process-only | `render.yaml: healthCheckPath /health`; `/ready` does DB SELECT | Need separate DB readiness monitoring/alerts |
| ARCH-08 | Parent OTP state not horizontally durable | `index.js` process `Map` and `otp.js` resend cooldown `Map` | Restart/scale-out loses in-flight codes/cooldown state; plan shared durable service before scaling |
| ARCH-09 | Frontend role session storage is client-local | AsyncStorage keys and root restore precedence School→Teacher→Parent | Independent roles can coexist; stale tokens/ambiguous navigation need regression tests |
| ARCH-10 | Different auth wrapper error contracts | `school-api.js` versus `teacher-api.js` | Shared handling/telemetry should not assume identical error `.code`/`.status` |
| ARCH-11 | Teacher dose reporting isn't implemented | Backend returns 409 without a write; `reported_by` FK references parent | App copy must not imply teacher can record successful tablet ingestion |
| ARCH-12 | Parent revocation and teacher shared-read gaps | Source findings API-01–API-05 in Module 07 | Resolve authorization before a privacy-sensitive production claim |
| ARCH-13 | Static splash prevent without explicit hide | `src/app/_layout.tsx` calls `preventAutoHideAsync`, `src/` lacks `hideAsync` | Check splash lifecycle on web, Android and iOS; do not assume outcome from source alone |
| ARCH-14 | No deployments/URLs are evidenced in Git | Blueprint and README exist, but no release log, service ID, EAS profile or production URL | Describe configured deployment intent, not “already hosted/live” |
| ARCH-15 | Sensitive health/parent data | Student Hb/phone relational schema and mobile API | Privacy, retention, audit logs, breach controls and consent policy require separate owner review |
| ARCH-16 | Demo seed reuses and rewrites rows | `scripts/seed-demo-data.js` upserts passwords/status/health data | Never run casually on shared/prod data; document fixture-only access and credentials |
| ARCH-17 | Maintenance school reset differs from API session revocation | `scripts/reset-school-password.js` updates hash but not `session_version` | Existing school JWTs may survive a script-based password reset; fix/verify before security promises |

**Architectural non-goals not implemented by this revision:** separate Vite docs website, database row-level security policies, OAuth/SSO, webhook integration, JWT refresh flow, automatic Hb-based anemia diagnosis, server-enforced weekly cadence, scheduled job converting status to missed, full audit event stream, push notification delivery, analytics/export service, one-command full-stack deploy and production app-store release. Do not imply their existence because a library or database column sounds compatible with them.

## 13. Troubleshooting guide: symptom → likely layer → first safe check

| Symptom | Check this first | Follow-up interpretation |
| --- | --- | --- |
| `npm ci` fails | Are you in **the intended package directory** with its lockfile? | Node/npm compatibility, lockfile integrity and package registry availability |
| API exits immediately | Backend startup error (environment validation / DB probe) | Check `JWT_SECRET`, `DATABASE_URL`, DB service and networking; do not print secrets |
| `/health` works but `/ready` returns 503 | PostgreSQL connectivity/permissions | Verify intended DB, network and role; `/health` alone is insufficient |
| Browser loads UI but API calls fail | `EXPO_PUBLIC_API_URL` in current client bundle | Check address and actual API health **from browser machine**; then CORS |
| Browser console shows CORS rejection | `CORS_ORIGINS` includes the **actual frontend origin**? | Scheme, hostname and port must match; CORS is not backend connectivity |
| Phone opens Expo but can't log in | API URL still `localhost` or blocked LAN path | Phone reachability to `/health`; tunnel for Metro alone not enough |
| Windows browser succeeds but WSL-hosted API unavailable to phone | Windows/WSL/firewall/forwarding path | Test address hop by hop; don't expose PostgreSQL ports |
| School login returns `SCHOOL_NOT_REGISTERED` | Account exists in **this specific database**? | API may be pointing at wrong dev/prod DB |
| Login works, data routes error after schema import | Were all migrations 001–005 applied to **same** DB? | Compare expected columns and table objects safely |
| Parent OTP returns 503 | Delivery provider or dev gate not configured | Production needs real Twilio configuration; no magic SMS fallback |
| Password reset returns 503 | Resend missing/unavailable | Nonproduction optional dev OTP is not production email delivery |
| Password reset verifies but completion fails on hosted web | Cookies/origin/site topology | Check Secure/SameSite=Strict/Path and actual frontend domain |
| Teacher sees no assigned classes | Classroom `teacher_id` and active account state | An active teacher with no assigned class legitimately sees empty roster |
| Course saved but no doses | Separate scheduling request failed | Check existing course/doses before retrying to avoid course 409 |
| Teacher mark-taken gives 409 | Intentional backend behavior | Not a network/setup failure; feature is disabled in source |
| `npm test` reports success but role tests aren't proven | Did `authorization.test.js` skip cases? | Set up a **separate** `TEST_DATABASE_URL` safely |
| Production static web detail URL fails on refresh | `web.output=static` with dynamic `[id]` routes | Revisit routing/export strategy and generated HTML |
| One machine shows different missed/upcoming count around midnight | Device timezone vs database `CURRENT_DATE` | Date-boundary and report time semantics |

### 13.1 Debug order for a frontend beginner

When clicking a button yields “Unable to connect to the server,” trace the request **from outside in**:

1. Is the screen loaded? **UI/Expo layer**.
2. What precise URL does `API_BASE_URL` resolve to? **Frontend configuration**.
3. Does `GET <that-host>/health` work from the same device/browser? **Network/API process**.
4. Does `/ready` return 200? **API→PostgreSQL connection**.
5. Does the endpoint return 401/403/404/409 or 500? **Authentication, ownership, validation or backend handler**. The current code mostly uses 401 rather than 403 for role failures.
6. If response succeeds but the screen is empty, inspect the **response keys** expected by the wrapper/screen; the backend uses different object/list envelopes.

This sequence makes it easier to learn React state and API integration: a blank list is not always a React rendering bug, and a network failure is not necessarily a PostgreSQL bug.

## 14. Deployment readiness and walkthrough acceptance criteria

This is a verification plan, not a claim of completion. Use synthetic records and authorized non-production infrastructure.

| Category | What to demonstrate and record | Current review status |
| --- | --- | --- |
| Repository integrity | Commit hash, dependencies installed in both package roots | Source identified; installs not run |
| Database | New isolated DB, base dump + migrations 001–005, 11 expected tables | Source analyzed; no live DB used |
| API startup | Logs, `/health` and `/ready`, start/stop | Source analyzed; no HTTP start during review |
| Browser web | Landing, role choice and each auth page | Source analyzed; no screenshot walkthrough |
| School flow | Registration, teacher/class/student creation, profile, reports | Module 02; synthetic integrated demo pending |
| Teacher flow | Assigned-only records, Hb, course, doses, error branches | Module 03; integrated demo pending |
| Parent flow | OTP, school invite/child verification, dose taken | Module 04; live SMS/device demo pending |
| Cross-role sync | Teacher Hb → parent/school read; parent taken → school report | Module 05; end-to-end run pending |
| Negative authorization | Wrong school, inactive teacher/parent, revoked parent, unassigned class | Known security gaps documented; regression tests pending |
| Web export | `dist/` generated, root page and dynamic detail refresh | Not run; static routing gap identified |
| Production API | Render service deployment, secret injection, `/ready`, provider sends | Blueprint exists; no deployment performed |
| Native release | Android/iOS device behavior, EAS config, signing, permissions | No EAS config found; unverified |
| Documentation website | Screenshots, commands, copyable env templates, setup diagrams | Draft material ready; Vite documentation project not touched |

### Suggested reproducible evidence artifacts

When ready to verify Module 08 on a safe test environment, capture **redacted** evidence for the docs website:

- Directory screenshot showing separate frontend and backend projects.
- Diagram of web/mobile → Express → PostgreSQL and provider services.
- Terminal screenshot of `npm run check` / frontend lint / typecheck (with no secrets).
- Redacted `.env.example` screenshot **without** real URI/password/token.
- `GET /health` and `GET /ready` responses on the chosen test API.
- `psql` read-only table list after migrations (not rows of health records).
- Expo role-selection screen on web; same screen on a safe emulator/phone.
- API 401/404/409 examples from synthetic test accounts.
- Production web export folder listing and direct refresh of dynamic details.
- Render service topology with API/database/frontend **only if actually deployed**, without exposing configuration secrets.

## 15. Documentation website page breakdown (future content plan, not implementation)

This module can become a set of beginner-friendly pages in the Vite documentation project, while preserving this Markdown file as the source of truth:

| Proposed page | Source sections | Reader goal |
| --- | --- | --- |
| **Overview → Architecture** | §§1, 3–5 | Understand client, API, database and providers |
| **Codebase → Directory Map** | §2 | Know where routes, API wrappers, helpers, schema and assets live |
| **Getting Started → Requirements** | §§3, 7.1–7.2 | Install correct tools and dependencies |
| **Getting Started → Database** | §§5.1, 7.3 | Safely initialize a fresh dev schema |
| **Getting Started → Environment Variables** | §§6, 7.4 | Configure API/client without exposing secrets |
| **Getting Started → Run Locally** | §§7.5–7.6 | Start both processes and verify a synthetic flow |
| **Platforms → Windows/WSL/Android/iOS** | §8 | Solve different network and simulator behavior |
| **Backend → Tests and Fixtures** | §9 | Run checks and understand skipped tests/seed risk |
| **Deployment → API / Render** | §10.1–10.2 | Understand Blueprint and external DB requirements |
| **Deployment → Web and Mobile** | §§10.3, 11 | Avoid static-route and environment mistakes |
| **Operations → Troubleshooting** | §§12–13 | Map symptoms to the right layer |
| **Project Status → Verification Checklist** | §14 | Track what was actually tested vs source-inferred |

For the learning objective: architecture pages can teach **client/server separation**, the setup pages teach **environment variables and promises**, and API integration pages teach **fetch, async/await, React state and authorization**. The project can therefore support both complete product documentation and full-stack learning, without prematurely rewriting any of the original app code.

## 16. Source traceability and external references

### 16.1 File-by-file evidence

| Artifact | Review performed | Relevant chapter evidence |
| --- | --- | --- |
| Root `README.md` | Full file | Project scope, initial getting-started guide |
| Root `render.yaml` | Full file | API-only deployment service and environment metadata |
| Root `.gitignore` | Full file | Secret/dependency/build exclusions |
| Frontend `README.md`, `package.json`, `.env.example` | Full files | Scripts, platform intentions and API URL config |
| Frontend `app.json`, `tsconfig.json`, `eslint.config.js` | Full files | Expo name, web output, navigation build settings, TS/lint scope |
| Frontend `AGENTS.md` | Full file | Expo SDK-specific contribution/build guidance |
| Frontend `src/app/_layout.tsx`, `index.tsx`, `role-selection.tsx` | Full inspected screen logic (index/layout/startup only) | Root stack, role navigation, session restoration |
| Frontend `src/app/school/_layout.jsx`, `teacher/_layout.jsx`, `parent/_layout.jsx` | All three | Nested role navigation layouts |
| Frontend `src/lib/api-config.js`, `school-api.js`, `teacher-api.js`, `navigation.js` | All four in full | API base URL, fetch, token keys and recovery/role redirects |
| Frontend `src/app/` file inventory | Route filenames and targeted source searches | Grouped navigation and dynamic URL audit; detailed screens in Modules 01–04 |
| Backend `README.md`, `package.json`, `.env.example` | Full files | API runtime/config/test/deployment description |
| Backend `index.js` | API startup/shutdown/middleware revisited; all handlers analyzed fully in Module 07 | 69 routes, env validation, readiness, CORS, role checks |
| Backend `otp.js`, `email.js` | Reused full Module 07 review | Provider and OTP/email environment semantics |
| Base schema + five migrations | Post-migration requirements cross-checked; full SQL in Module 06 | DB setup order and expected 11 tables |
| `scripts/seed-demo-data.js` | Full seed behavior/guard and data flow examined | Demo safety and approximate fixture counts |
| `scripts/schema-inventory.js`, `scripts/reset-school-password.js` | Full helper files/guards examined | Read-only diagnostic and session-invalidation difference |
| `test/authorization.test.js` and package test list | Precondition/setup and test inventory | Safe test DB requirement and skipped-case behavior |

The source excerpts above refer to the pinned commit. This module intentionally **did not reread every School/Teacher/Parent visual screen in full**: those were investigated in Modules 01–04. It also did not attempt to inspect a live Render project, real database, SMS account or app-store account; configuration files are not evidence of production state.

### 16.2 Primary platform documentation checked during writing

- [Expo SDK 57 reference](https://docs.expo.dev/versions/v57.0.0/) — version-matched framework reference.
- [Expo environment variables](https://docs.expo.dev/guides/environment-variables/) — public variable inlining and build-time configuration.
- [Expo development server and devices](https://docs.expo.dev/get-started/start-developing/) — dev server, LAN/tunnel, emulator/QR flow.
- [Expo static rendering](https://docs.expo.dev/router/web/static-rendering/) — static export and dynamic route limitations.
- [Expo web publishing](https://docs.expo.dev/deploy/web/) — export/hosting considerations.
- [Render Blueprint specification](https://render.com/docs/blueprint-spec) and [Render infrastructure as code](https://render.com/docs/infrastructure-as-code) — interpretation of `render.yaml`.

These external docs may evolve after the pinned review date. The checked-in package versions and repository configuration remain the **canonical description of this particular project revision** until changed.

## 17. Final module checklist

- [x] Frontend/backend/database architecture and communication diagram
- [x] Directory structure, dependency versions, entry points and scripts
- [x] Expo Router layouts, role/session restoration and API wrappers
- [x] Environment variable inventory, secrets, CORS, cookies and client URL
- [x] Safe fresh local PostgreSQL bootstrap and complete five-migration sequence
- [x] Two-terminal web/backend launch instructions and health/readiness checks
- [x] Physical device, emulator, iOS and Windows/WSL network interpretation
- [x] npm/Expo check commands and isolated test DB safety preconditions
- [x] Demo seed and maintenance-script safety notes
- [x] Exact Render API deployment blueprint and missing pieces
- [x] Web static export/dynamic route issue, native EAS preparation requirements
- [x] Production cookie/domain and public API URL concerns
- [x] ARCH-01–ARCH-17 findings, troubleshooting and acceptance checklist
- [x] Future docs-site navigation plan and source-file traceability
- [x] Backend `npm run check` syntax task executed successfully on the pinned revision
- [ ] Install frontend/backend dependencies on a dedicated development machine
- [ ] Initialize/test a disposable PostgreSQL database and run authenticated integration tests
- [ ] Run frontend lint/typecheck/export and inspect native/web runtime behavior
- [ ] Validate WSL/Windows/Android/iOS connectivity from real target devices
- [ ] Deploy/verify in a permitted staging environment, test deep links and hosted password reset
- [ ] Resolve privacy/security findings before claiming production readiness

**Module 08 checkpoint:** The project architecture, runbook, environment matrix, database initialization, platform network behavior, actual Render blueprint, web/native release readiness, known deployment risks and documentation-site page map are now **source-documented**. **No frontend/app code was changed, no real database was accessed, no deployment or SMS/email action was performed, and the separate Vite documentation project remains untouched.** Next is **Module 09 — Testing, Troubleshooting and Maintenance**, when requested.


