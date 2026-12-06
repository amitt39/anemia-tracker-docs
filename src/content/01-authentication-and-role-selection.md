# Authentication & Authorization

Authentication confirms who is signing in. Authorization decides what that authenticated identity may read or change. Anemia Tracker uses one Express API for three roles: School Admin, Teacher and Parent.

## Authentication Overview

| Role | Identity model | Credential | Account lifecycle |
| --- | --- | --- | --- |
| School Admin | School identity | Email and password | Self-registration creates the school account |
| Teacher | Teacher identity scoped to a school | Email, password and optional School ID | A School Admin creates and activates the account |
| Parent | Phone-based parent identity | Registered Indian mobile number and one-time password | The account is created or associated through school workflows |

The client collects credentials and stores the resulting session locally. The backend validates credentials, issues a JWT and applies authorization checks on later requests. A successful login does not automatically grant access to every record: role, account status, school ownership, classroom assignment and verified parent-child relationships still apply.

On `/`, the app tries saved sessions in School Admin, Teacher, then Parent order. It opens the dashboard for the first successful API check.

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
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

The client collects and submits the password during registration and login. Persistent storage and API responses contain no plaintext password. See the [School Admin Portal guide](./02-school-admin-portal.md) for the registration form and password requirements.

## Teacher Authentication

Teachers cannot self-register through the public application. A School Admin creates the account for a specific school and can activate or deactivate it. Teacher login uses email and password; an optional School ID resolves cases where the same email exists in more than one school.

The dedicated Teacher guard checks that the teacher exists, belongs to the JWT school and is active. Deactivation blocks requests through that guard even while an issued token is unexpired. Shared routes have their own checks, described below.

## Parent Authentication

Parents sign in with a registered Indian mobile number and a six-digit OTP. Verification requires an active parent account and sets the phone-verification timestamp on first success. It returns a parent JWT, while child-record reads apply separate relationship checks.

The request endpoint can acknowledge a syntactically valid number even when there is no eligible account. The portal shows the OTP input after this acknowledgement. Only successful verification signs the parent in.

| Control | Behavior |
| --- | --- |
| Generation | A six-digit code is generated for the normalized phone number |
| Storage | The pending code and cooldown state are held in server process memory |
| Comparison | A SHA-256-derived hash is compared with `timingSafeEqual` |
| Expiry | Five minutes |
| Attempts | Five incorrect attempts; exhausted state is removed |
| Same-phone cooldown | 60 seconds between OTP requests |
| Rate limits | Five OTP requests per IP per 15 minutes; ten verification requests per IP per five minutes |
| Development response | With `ALLOW_DEV_OTP=true` outside production, the API includes `otp` for an eligible parent. The Parent Portal does not display or prefill it. See [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md) for local testing. |

## JWT & Session Management

After successful authentication, the API issues a JWT containing role-specific identity information. The backend still checks the current database state; a signed token is not permission to access arbitrary IDs.

| Role | Session identity stored by the client | Server-side checks |
| --- | --- | --- |
| School Admin | `token` and `school_id` | School identity and current `session_version` |
| Teacher | `teacher_token`, `teacher_id` and `teacher_school_id` | Teacher identity, school and `is_active` |
| Parent | `parent_token`, `parent_id` and `parent_phone` | Parent identity and active account status |

All three JWT types expire after seven days. The home screen checks saved credentials with `GET /schools/me`, `GET /teachers/me` or `GET /parents/me/students`. It retains stored values on a connection error and tries the next saved role. Other validation errors clear that role's saved values. Role selection and some login screens redirect based on token presence, before dashboard requests check the session.

The request wrappers tag a protected `401` as `SESSION_EXPIRED`. The calling screen decides whether to clear storage and redirect, so handling varies by screen. Public `401` responses are treated as credential errors. The School/Parent wrapper substitutes an email-and-password message even for public OTP verification failures.

```mermaid
sequenceDiagram
    actor User
    participant App as Expo app
    participant API as Express API
    participant DB as PostgreSQL
    User->>App: Choose role and sign in
    alt School Admin or Teacher
        App->>API: Submit email and password
        API->>DB: Look up account and password hash
    else Parent
        App->>API: Request phone OTP, then submit code
        API->>API: Check the process-local OTP challenge
        API->>DB: Verify active parent and record phone verification
    end
    DB-->>API: Account record
    API-->>App: JWT and role identity
    App->>App: Save role-specific session
    App->>API: GET protected profile/data + Bearer JWT
    API->>DB: Check role and current account state
    API-->>App: Resource or route-specific error
```

Logout only clears the current role's values from AsyncStorage for all three roles. School password changes and completed resets separately increment `session_version`, invalidating earlier school JWTs on routes that check it.

## Password Recovery

School Admin password recovery uses Resend to send a six-digit recovery code. With the development OTP flag enabled outside production, the API generates a code and returns it in the response for the app to prefill, bypassing email delivery.

1. The backend creates a hashed recovery challenge that expires after five minutes and allows up to five incorrect attempts.
2. Verification creates a one-time reset authorization valid for ten minutes.
3. Password completion stores a new bcrypt hash, consumes the authorization and increments the school's `session_version`.

Verification sets an `HttpOnly`, `SameSite=Strict` cookie scoped to `/schools/password-reset`. Production adds `Secure` and returns only the expiry in JSON. Outside production the response also includes `reset_token`. Completion accepts the reset cookie or a string `reset_token` in the JSON body. A request for an unknown email returns just the generic message when recovery is configured. A new challenge also returns its ID and expiry.

Changing a password while signed in follows the same hashing and session-version rules and returns a replacement school JWT.

## Role-Based Authorization

The common JWT middleware verifies the signature and expiry and extracts identity claims. Dedicated role guards check the account. The route then applies the resource scope shown below.

| Access boundary | Rule |
| --- | --- |
| School scope | School-owned records are queried within the authenticated `school_id` |
| Teacher scope | Dedicated teacher reads and writes for student health records check current classroom assignment |
| Parent scope | Dedicated child-record reads require a verified phone, active school association and verified child link |

### Important Notes

> Classroom assignment and verified child links are intentional access controls. The shared course and dose routes apply some of these checks differently. See the [route-by-route authorization checks](./07-full-backend-api-reference.md#shared-authorization-checks).

## Security Controls

- School and teacher passwords use bcrypt. The accounts retain only the password hash.
- Login, OTP and recovery rate limits are listed in the [Backend API Reference](./07-full-backend-api-reference.md#rate-limits).
- `CORS_ORIGINS` controls which browser origins may read credentialed responses. Database, JWT signing and delivery-provider credentials stay in backend configuration.

For endpoint contracts and detailed authorization findings, see the [Backend API Reference](./07-full-backend-api-reference.md). Database fields and migration history are documented in [Database & Migrations](./06-database-and-migrations.md).

## Known Limitations

> **Confirmed implementation limitations**
>
> - Real SMS-based parent OTP delivery is currently unavailable. Users will not receive an OTP on their mobile phones; local development can use the configured development OTP mechanism.
> - Pending OTPs, cooldowns and rate-limit counters are stored in process memory. They are lost on restart and are not coordinated across multiple API instances.
> - There is no refresh-token endpoint. After a seven-day JWT expires, the user must authenticate again.
> - Shared course and course-dose reads check teacher activity and school membership but omit classroom assignment. The shared student-dose read also omits teacher activity and parent account activity checks on their respective branches. Parent dose writes check the active parent account, phone and verified child link, and omit the active school association check.
>
> **Unverified behavior requiring further testing**
>
> - Session handling across entry points and the practical effects of the authorization exceptions need runtime verification.
> - Actual Resend email delivery and the complete end-to-end school password recovery process, especially cookie-based reset authorization across supported platforms, have not been verified.
