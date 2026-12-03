# System Architecture

Anemia Tracker uses a three-tier architecture: an Expo client, an Express API and a PostgreSQL database. External delivery services can support OTP and email workflows when configured, but the client never connects directly to the database.

## Architecture Overview

The Expo frontend serves School Admin, Teacher and Parent experiences. It sends JSON requests to the Express backend, which validates access, applies business rules and reads or writes PostgreSQL data through the `pg` connection pool.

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

| Layer | Primary responsibility |
| --- | --- |
| Expo frontend | Role-specific screens, navigation, forms, request wrappers and local session handling |
| Express backend | Authentication, authorization, validation, business logic and API responses |
| PostgreSQL | Persistent schools, users, classrooms, students, health records, courses and doses |
| External delivery services | OTP or recovery-message delivery when provider credentials and service configuration are available |

The frontend and backend are separate applications in the repository. Authentication and role boundaries are enforced by the backend; see [Authentication & Authorization](./01-authentication-and-role-selection.md) for the identity model.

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

The important repository areas are:

```text
anemia-tracker-app/
├── anemia_tracker_schema.sql       # Base PostgreSQL schema
├── render.yaml                     # API service configuration
├── anemia-tracker/                 # Expo frontend
│   ├── app.json
│   ├── src/
│   │   ├── app/                    # Expo Router screens and layouts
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

Expo Router maps files under `src/app` to screens and nested layouts. School Admin, Teacher and Parent screens have separate route groups, while shared components keep repeated interface patterns consistent.

The frontend uses small API wrapper modules instead of connecting to PostgreSQL directly. School and Parent requests are grouped in the school API wrapper; Teacher requests and teacher session helpers are grouped separately. The wrappers add the configured API base URL, JSON headers and bearer token where required.

Session values are stored locally with AsyncStorage. On startup, the app checks stored role sessions and asks the backend to validate them before restoring a protected screen. The backend remains authoritative if a token is expired, revoked or no longer matches the user's role or school.

## Backend Architecture

The Express application initializes configuration, CORS, JSON parsing, the PostgreSQL pool, rate limits and authentication middleware before registering request handlers. Startup checks the database connection before the server begins accepting requests.

Requests pass through these responsibilities:

1. Parse the request and validate its input.
2. Authenticate the bearer token when the route is protected.
3. Check role, school ownership and resource scope.
4. Apply business rules and execute parameterized PostgreSQL queries.
5. Return a JSON response with an appropriate HTTP status.

The API exposes process and database readiness checks, but it does not automatically apply database migrations during startup. Endpoint contracts and route-specific authorization details are documented in the [Backend API Reference](./07-full-backend-api-reference.md).

## Database Layer

PostgreSQL stores the durable application state. Schools own teachers and classrooms; classrooms contain students; students can have Hb tests, tablet courses and scheduled doses; parent access is represented through school and student association records.

The base schema and incremental migrations together define the current relational model. The API supplies authorization and workflow rules that are not all expressed as database constraints. See [Database & Migrations](./06-database-and-migrations.md) for the table relationships, constraints and migration history.

## Request & Response Flow

The normal request path is:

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

The frontend handles presentation and loading/error states. The backend owns access decisions and database writes. A reachable frontend does not prove that the API or database is reachable, and a successful API response does not mean an external delivery provider delivered a message.

## Environment Configuration

The two applications use separate configuration responsibilities:

| Area | Configuration | Visibility |
| --- | --- | --- |
| Frontend | `EXPO_PUBLIC_API_URL` selects the Express API base URL | Public; bundled into the client |
| Backend | `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS` and server behavior flags | Server-side configuration |
| Delivery providers | Twilio and Resend credentials, sender settings and provider selection | Server-side secrets and provider configuration |

### Important Notes

> - Never place database passwords, JWT secrets, Twilio credentials or Resend keys in `EXPO_PUBLIC_` variables.
> - The frontend API URL is selected at build time; changing backend settings does not rewrite an already-built client bundle.
> - Local installation and platform-specific environment setup are documented in [Installation & Local Setup](./installation.md).

## Known Limitations

> - Real SMS-based parent OTP delivery is not currently configured. Parent authentication can be exercised locally through the development OTP mechanism, but users will not receive live SMS messages.
> - The backend has no refresh-token endpoint; an expired session requires the user to authenticate again.
> - OTP codes and resend cooldown state are held in process memory, so they are not durable across a server restart or coordinated across multiple API instances.
> - Database row-level security is not configured. API authorization and school/resource scope checks remain the primary data-access boundary.
> - Database migrations are separate SQL files and are not automatically applied by API startup.

