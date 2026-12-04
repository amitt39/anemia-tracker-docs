# Authentication & Authorization

Authentication confirms who is signing in. Authorization decides what that authenticated identity may read or change. Anemia Tracker uses one Express API for three roles: School Admin, Teacher and Parent.

## Authentication Overview

| Role | Identity model | Credential | Account lifecycle |
| --- | --- | --- | --- |
| School Admin | School identity | Email and password | Self-registration creates the school account |
| Teacher | Teacher identity scoped to a school | Email, password and optional School ID | A School Admin creates and activates the account |
| Parent | Phone-based parent identity | Registered Indian mobile number and one-time password | The account is created or associated through school workflows |

The client collects credentials and stores the resulting session locally. The backend validates credentials, issues a JWT and applies authorization checks on later requests. A successful login does not automatically grant access to every record: role, account status, school ownership, classroom assignment and verified parent-child relationships still apply.

The application restores saved sessions in this order: School Admin, Teacher, then Parent. The root screen validates each saved token with the backend before redirecting. The role-selection screen has a lighter presence check and may initially route based on a stored token before a protected request confirms it.

```mermaid
flowchart TD
    A["Open app / "] --> B{"Valid saved school token?"}
    B -- Yes --> C["School dashboard"]
    B -- No --> D{"Valid saved teacher token?"}
    D -- Yes --> E["Teacher dashboard"]
    D -- No --> F{"Valid saved parent token?"}
    F -- Yes --> G["Parent dashboard"]
    F -- No --> H["Home / role actions"]
```

## School Admin Authentication

School Admins register with a school name, email address and password. The backend normalizes the email, validates the input and stores only a bcrypt password hash. Login compares the submitted password with that hash and returns a school-scoped JWT when the credentials are valid.

The client collects and submits the password during registration and login; plaintext passwords are not persistently stored or returned. Password requirements and registration form behavior are covered in the [School Admin Portal guide](./school-admin-portal-guide.md).

## Teacher Authentication

Teachers cannot self-register through the public application. A School Admin creates the account for a specific school and can activate or deactivate it. Teacher login uses email and password; an optional School ID resolves cases where the same email exists in more than one school.

The backend accepts a teacher session only when the teacher exists, belongs to the JWT school and is active. Deactivating a teacher therefore blocks later protected requests even if the previously issued JWT has not expired.

## Parent Authentication

Parents authenticate with a registered Indian mobile number and a six-digit OTP rather than an email and password. A parent record must be active, but OTP verification alone does not grant access to a child. The parent must also have an active school association and a verified student-parent link before protected child records are returned.

OTP processing currently works as follows:

| Control | Behavior |
| --- | --- |
| Generation | A six-digit code is generated for the normalized phone number |
| Storage | The pending code and cooldown state are held in server process memory |
| Comparison | A SHA-256-derived hash is compared with `timingSafeEqual` |
| Expiry | Five minutes |
| Attempts | Five incorrect attempts; exhausted state is removed |
| Same-phone cooldown | 60 seconds between OTP requests |
| Rate limits | Five OTP requests per IP per 15 minutes; ten verification requests per IP per five minutes |
| Delivery | Real SMS delivery is not currently configured; local development uses the configured development OTP mechanism |

## JWT & Session Management

After successful authentication, the API issues a JWT containing role-specific identity information. The backend still checks the current database state; a signed token is not permission to access arbitrary IDs.

| Role | Session identity stored by the client | Server-side checks |
| --- | --- | --- |
| School Admin | `token` and `school_id` | School identity and current `session_version` |
| Teacher | `teacher_token`, `teacher_id` and `teacher_school_id` | Teacher identity, school and `is_active` |
| Parent | `parent_token`, `parent_id` and `parent_phone` | Parent identity and active account status |

All three JWT types expire after seven days. AsyncStorage keeps the role-specific values between launches. On startup, the app validates a stored session with the API before restoring protected content. A `401` response clears the affected local session and sends the user back to the relevant login screen.

```mermaid
sequenceDiagram
    actor User
    participant App as Expo app
    participant API as Express API
    participant DB as PostgreSQL
    User->>App: Choose role and enter credentials
    App->>API: POST matching login endpoint
    API->>DB: Validate account and state
    DB-->>API: Account record
    API-->>App: JWT and role identity
    App->>App: Save role-specific session
    App->>API: GET protected profile/data + Bearer JWT
    API->>DB: Check role and current account state
    API-->>App: Authorized resource or 401
```

Logout removes the current role's values from AsyncStorage. It is local cleanup, not a general server-side token revocation operation. School password changes and recovery also increment `session_version`, which invalidates earlier school JWTs.

## Password Recovery

School admin password recovery is implemented as a six-digit recovery-code flow using Resend for email delivery. Local development supports using a configured recovery code without sending email. The flow then uses a separate reset authorization:

1. The backend creates a hashed recovery challenge that expires after five minutes and allows up to five incorrect attempts.
2. Verification creates a one-time reset authorization valid for ten minutes.
3. Password completion stores a new bcrypt hash, consumes the authorization and increments the school's `session_version`.

In production, the reset authorization is sent through an `HttpOnly`, `SameSite=Strict`, `Secure` cookie. Non-production configurations may return a reset token for local testing. The Resend adapter and recovery endpoints are implemented, but actual email delivery and the complete end-to-end password recovery process remain unverified, including cross-platform cookie behavior.

Changing a password while signed in follows the same hashing and session-version rules and returns a replacement school JWT.

## Role-Based Authorization

The Express middleware authenticates the bearer token, extracts the role and identity claims, and checks the corresponding account record. Authorization then applies resource-specific rules:

| Access boundary | Rule |
| --- | --- |
| Role permissions | School Admin, Teacher and Parent tokens are not interchangeable |
| School isolation | School-owned queries are scoped to the authenticated `school_id` |
| Teacher assignment | Teacher reads and actions are generally limited to active teachers and assigned classrooms |
| Parent child access | Parent reads require phone verification, an active school association and a verified child link |
| Record ownership | A valid role does not authorize access to arbitrary student, course or dose IDs |

### Important Notes

> - A phone OTP authenticates the parent identity; it does not independently authorize access to a child's health records.
> - Teacher classroom restrictions and parent verified-link requirements are intentional access controls, not missing features.
> - Parent dose reporting and teacher monitoring are separate responsibilities; authentication does not change those role boundaries.

## Security Controls

- **Password hashing:** bcrypt is used for school and teacher passwords.
- **JWT validation:** Protected requests verify the signature and expiry, then re-check role and account state.
- **OTP protection:** Codes are hashed for comparison, expire, limit failed attempts and are rate limited.
- **Request rate limiting:** Login and OTP request limits reduce repeated credential and code attempts. The counters are process-local.
- **CORS:** `CORS_ORIGINS` controls permitted browser origins when credentials are used.
- **Server-side secrets:** `DATABASE_URL`, `JWT_SECRET`, Twilio credentials and Resend credentials stay in backend configuration. The frontend's `EXPO_PUBLIC_API_URL` is a public endpoint value, not a secret.

For endpoint contracts and detailed authorization findings, see the [Backend API Reference](./07-full-backend-api-reference.md). Database fields and migration history are documented in [Database & Migrations](./06-database-and-migrations.md).

## Known Limitations

> **Confirmed implementation limitations**
>
> - Real SMS-based parent OTP delivery is currently unavailable. Users will not receive an OTP on their mobile phones; local development can use the configured development OTP mechanism.
> - Pending OTPs, cooldowns and rate-limit counters are stored in process memory. They are lost on restart and are not coordinated across multiple API instances.
> - There is no refresh-token endpoint. After a seven-day JWT expires, the user must authenticate again.
> - Logout only clears the local session for School Admin, Teacher and Parent; it does not generally revoke an unexpired JWT. Separately, school password changes and password resets increment `session_version` and invalidate previous school tokens.
>
> **Unverified behavior requiring further testing**
>
> - Root session restoration validates saved tokens with the API, but role selection can initially route based on token presence alone. Expired-session behavior should be tested across entry points.
> - Actual Resend email delivery and the complete end-to-end school password recovery process, especially cookie-based reset authorization across supported platforms, have not been verified.
> - Some shared course and dose reads require further authorization review: certain teacher paths check school ownership without consistently checking current classroom assignment, and some parent dose paths may not recheck school-association revocation. These are source-reviewed concerns, not claims of a reproduced exploit.
