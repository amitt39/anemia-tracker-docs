# System Architecture

Anemia Tracker uses a three-tier architecture: an Expo client, an Express API and a PostgreSQL database. External delivery services can support OTP and email workflows when configured, but the client never connects directly to the database.

## Architecture Overview

The Expo frontend serves School Admin, Teacher and Parent experiences. It sends JSON requests to the Express backend, which validates access, applies business rules and reads or writes PostgreSQL data through the `pg` connection pool.

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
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

| Layer | Primary responsibility |
| --- | --- |
| Expo frontend | Role-specific screens, navigation, forms, request wrappers and local session handling |
| Express backend | Authentication, authorization, validation, business logic and API responses |
| PostgreSQL | Persistent schools, users, classrooms, students, health records, courses and doses |
| External delivery services | OTP or recovery-message delivery when provider credentials and service configuration are available |

The frontend and backend are separate applications in the repository. The API is the access-control boundary. The [Authentication & Authorization reference](./01-authentication-and-role-selection.md) describes its checks and route-specific exceptions.

## Technology Stack

| Technology | Purpose |
| --- | --- |
| Expo and React Native | Cross-platform application runtime and UI primitives |
| Expo Router | File-based navigation and nested role layouts |
| React Native Web | Browser rendering for the Expo client |
| AsyncStorage | Local persistence for role session values |
| Node.js and Express | HTTP server, routing and middleware |
| `pg` and PostgreSQL | Connection pooling, parameterized queries and durable storage |
| JWT and bcrypt | Bearer-session validation and password hashing |
| `dotenv` and CORS | Server configuration and browser-origin controls |
| Twilio SMS and Resend email adapters | Optional external delivery integrations |

## Project Structure

The repository separates the Expo client from the API and SQL files.

```text
anemia-tracker-app/
├── anemia_tracker_schema.sql       # Base PostgreSQL schema
├── render.yaml                     # API service configuration
├── anemia-tracker/                 # Expo frontend
│   ├── app.json
│   ├── src/
│   │   ├── app/                    # Expo Router screens and layouts
│   │   │   ├── _layout.tsx         # Root navigation layout
│   │   │   ├── index.tsx           # Home and session restoration
│   │   │   ├── role-selection.tsx  # Workspace selector
│   │   │   ├── school/
│   │   │   ├── teacher/
│   │   │   └── parent/
│   │   ├── lib/                    # API wrappers and session helpers
│   │   └── components/             # Shared UI components
│   └── .env.example
└── anemia-tracker-api/             # Express backend
    ├── index.js                    # Server initialization and routes
    ├── otp.js                      # Parent OTP service logic
    ├── email.js                    # Email delivery adapter
    ├── migrations/                 # Incremental SQL changes
    └── .env.example
```

## Frontend Architecture

Expo Router maps `anemia-tracker/src/app` to screens. The `school`, `teacher` and `parent` directories are URL segments with nested layouts, so `school/login.jsx` maps to `/school/login`. Dynamic filenames such as `school/students/[student_id].jsx` map to record-detail routes. The legacy `/login` and `/dashboard` routes redirect to `/`, and `/register` redirects to `/school/register`.

`school-api.js` wraps School Admin and Parent requests. `teacher-api.js` wraps Teacher requests and session helpers. Both use the base URL from `api-config.js`, send JSON headers and attach bearer tokens for protected calls.

Forms provide immediate feedback before sending a request. For example, the teacher-creation form checks email format and requires an eight-character password. The API checks the teacher email's length and requires a nonempty password. Browser or native form checks do not replace API validation. [Authentication & Authorization](./01-authentication-and-role-selection.md#jwt-session-management) covers the AsyncStorage sessions and the different checks on home and role selection.

## Backend Architecture

The Express application initializes configuration, CORS, JSON parsing, the PostgreSQL pool, rate limits and authentication middleware before registering request handlers. Startup checks the database connection before the server begins accepting requests.

Express parses JSON before dispatch. Protected routes verify the bearer token, then apply the account and resource checks defined for that route. Handlers validate fields and apply business rules before issuing parameterized queries. PostgreSQL enforces the schema constraints when a write reaches the database.

The API exposes process and database readiness checks, but it does not automatically apply database migrations during startup. Endpoint contracts and route-specific authorization details are documented in the [Backend API Reference](./07-full-backend-api-reference.md).

## Database Layer

PostgreSQL stores the durable application state. Schools own teachers and classrooms; classrooms contain students; students can have Hb tests, tablet courses and scheduled doses; parent access is represented through school and student association records.

The base schema and incremental migrations together define the current relational model. The API supplies authorization and workflow rules that are not all expressed as database constraints. See [Database & Migrations](./06-database-and-migrations.md) for the table relationships, constraints and migration history.

## Request & Response Flow

A protected request passes from the Expo screen to the API and database.

```mermaid
sequenceDiagram
    participant U as User
    participant E as Expo app
    participant A as Express API
    participant P as PostgreSQL
    U->>E: Open a role screen
    E->>A: Bearer JWT + JSON request
    A->>A: Apply route auth and input checks
    A->>P: Parameterized query
    P-->>A: Rows or constraint error
    A-->>E: HTTP status + JSON
    E-->>U: Data, loading state or message
```

The frontend handles presentation and loading/error states. The backend owns access decisions and database writes. A reachable frontend does not prove that the API or database is reachable, and a successful API response does not mean an external delivery provider delivered a message.

## Environment Configuration

The frontend and backend read separate configuration.

| Area | Configuration | Visibility |
| --- | --- | --- |
| Frontend | `EXPO_PUBLIC_API_URL` selects the API base URL. If unset or empty, `api-config.js` falls back to `http://localhost:3000`. | Public and bundled into the client |
| Backend | `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS` and server behavior flags | Server-side configuration |
| Delivery providers | Twilio and Resend credentials, sender settings and provider selection | Server-side secrets and provider configuration |

### Important Notes

> - Never place database passwords, JWT secrets, Twilio credentials or Resend keys in `EXPO_PUBLIC_` variables.
> - Set `EXPO_PUBLIC_API_URL` before starting Expo or building the client. The fallback points to the client's own host, so a phone or emulator needs a URL that can reach the development API. A deployed client needs the hosted API URL.
> - Local installation and platform-specific environment setup are documented in [Installation & Local Setup](./installation.md).

## Known Limitations

> - Real SMS-based parent OTP delivery is not currently configured. Parent authentication can be exercised locally through the development OTP mechanism, but users will not receive live SMS messages.
> - The backend has no refresh-token endpoint; an expired session requires the user to authenticate again.
> - OTP codes and resend cooldown state are held in process memory, so they are not durable across a server restart or coordinated across multiple API instances.
> - Database row-level security is not configured. API authorization and school/resource scope checks remain the primary data-access boundary.
> - Database migrations are separate SQL files and are not automatically applied by API startup.

