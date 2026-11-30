# Module 1 — Authentication, Registration & Role Selection

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Source revision:** `edd63cc61ac5890bb7d9d915ab0a8f8b83783302` (`main`, inspected 30 November 2026)  
> **Status:** Source-code documented; runtime/mobile screenshots and integration verification pending.  
> **Audience:** School administrators, teachers, parents/guardians, developers and maintainers.

This chapter is documentation-ready material for the eventual website. It describes what the checked-in code **implements**, not an assumed ideal workflow. Screen labels, request contracts and access rules reflect the source revision above. The two distinct school-to-parent onboarding paths are traced in [Module 2 — School Admin Portal](./02-school-admin-portal.md), with the parent's experience to be expanded in the Parent Portal module.

## 1. Purpose and scope

Anemia Tracker serves three authenticated roles: **school administrator**, **teacher** and **parent/guardian**. The entry experience routes users to an appropriate login or registration screen. The Express API authenticates users, creates JSON Web Tokens (JWTs), and enforces role-specific guards before protected data is returned.

This module covers:

- Entry screen, role choice, and legacy redirects.
- School registration, email/password login, profile-based password change, forgotten-password recovery, and logout.
- Teacher account provisioning, email/password login with optional School ID, inactive-account behavior, and logout.
- Parent login by registered Indian mobile number plus a six-digit OTP; introductory parent eligibility requirements and logout.
- Token storage, startup session restoration, 401/session-expired behavior, route authorization, rate limits and external email/SMS providers.
- Authentication API contracts, relevant database schema, error scenarios, verification gaps and source traceability.

**Not covered here in full:** classroom/teacher administration, school reports, Hb testing, tablet-dose scheduling, parent invitations and child-link approval workflows, except where they are prerequisites for login or protected access. These are separate module chapters and must cross-link to this one.

## 2. Roles and identity model

| Role shown to user | Backend JWT `role` | Credential | How the account becomes available | Successful destination |
| --- | --- | --- | --- | --- |
| School Admin | `school` | Registered email + password | A school self-registers | `/school/dashboard` |
| Teacher | `teacher` | Email + password; optional school ID | An authenticated admin creates/activates a teacher for their school | `/teacher/dashboard` |
| Parent | `parent` | Registered mobile + one-time SMS code | A parent record exists and is active; it can be created when a student is enrolled with parent contact **or** through a separate school invitation | `/parent/dashboard` |

**Important distinction:** Parent OTP sign-in verifies the phone number, but it does **not**, by itself, grant access to a child's health records. The parent-to-school association must be active and the student-parent link must be verified before that child appears. **When a school admin enrolls a student and provides a parent phone number, both of those links are automatically activated/verified by `POST /students`**. The separate invitation flow can instead require parent acceptance and school confirmation. See [student enrollment source](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1526-L1571) and [parent listing source](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1933-L1943).

### Authorization matrix

| Protected operation | School | Teacher | Parent |
| --- | --- | --- | --- |
| Read own school profile `/schools/me` | Yes | No | No |
| Read own teacher profile `/teachers/me` | No | Yes | No |
| Retrieve own verified children `/parents/me/students` | No | No | Yes |
| Register a school `/schools` | Public, before login | Public endpoint | Public endpoint |
| Create a teacher `/teachers` | Yes | No | No |
| Request parent login OTP | Public | Public | Public |

The API checks the token's role **and** the associated database record: a school session version must be current; a teacher must remain active in the right school; and a parent must remain active. The credentials are not interchangeable among roles.

## 3. Entry point, role choice and navigation

### 3.1 Opening the application

The default route `/` is the branded **Anemia Tracker** home screen. It displays a short school-health introduction, actions for **School Admin Login** and **Register Your School**, plus **Teacher Login** and **Parent Login**. It also shows a privacy notice and a health-program presentation card. The root stack hides normal navigation headers.

On entry, the app checks stored sessions **in this order**:

1. Read school `token`; call `GET /schools/me` if present.
2. Otherwise read `teacher_token`; call `GET /teachers/me` if present.
3. Otherwise read `parent_token`; call `GET /parents/me/students` if present.
4. Redirect to the first successfully validated dashboard; if none is valid, display the home screen.

This order is significant when multiple role sessions are stored. The first valid role wins at startup. An unsuccessful check caused by a network-connection error is treated differently from other errors: the home-screen code avoids removing a saved token on connection failures. Other errors cause the corresponding stored session to be cleared. The next stored role may then be tried.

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

**Other routes:** `/role-selection` provides a dedicated choice between School Admin, Teacher and Parent. It uses the shared authentication theme. Unlike the root home screen, its `getStoredSessionDestination()` helper checks **only whether token strings exist**, not whether those tokens are still valid at the API. The school/teacher/parent login screens also redirect users with a stored token toward the corresponding dashboard; protected dashboard calls subsequently validate the token. This difference is relevant to expired-session behavior.

**Legacy redirects:** `/login` redirects to `/`, `/register` redirects to `/school/register`. Do not describe these legacy pages as separate working login/registration forms.

### 3.2 Route map

| Route | Screen purpose | Entry/action |
| --- | --- | --- |
| `/` | Branded public home and session restoration | Default app launch |
| `/role-selection` | Choose School Admin / Teacher / Parent | Back links and alternate role navigation |
| `/school/register` | Create a school account | Home registration button; admin login footer |
| `/school/login` | School admin email/password login | Home, role selection, recovery return |
| `/school/forgot-password` | Request recovery code | Admin login “Forgot password?” |
| `/school/reset-password` | Verify code and choose password | After a successful recovery request |
| `/teacher/login` | Teacher login | Home or role selection |
| `/parent/login` | Parent OTP login | Home or role selection |
| `/school/dashboard` | Post-login school workspace | School session |
| `/teacher/dashboard` | Post-login teacher workspace | Teacher session |
| `/parent/dashboard` | Post-login parent workspace | Parent session |
| `/school/profile` | School account details, password change and sign out | Authenticated school workspace |

## 4. User guide — School administrator

### 4.1 Register a new school

**Before you begin:** You need the school name, an administrative email address and a password of at least eight characters. This source version implements self-service school registration; the registration endpoint itself is public.

1. Open the app and choose **Register Your School**, or open **School Admin Login** and choose the registration link.
2. On **School Registration**, enter **School Name**.
3. Enter **Official Admin Email**.
4. Enter **Create Password**, then **Confirm Password**. Eye controls allow each password to be shown/hidden.
5. Press **Register School**. Required fields and password confirmation are checked before submission.
6. On success, the app stores the received token and school ID and opens the school dashboard automatically. No separate post-registration sign-in is required.

**Field rules:** School name is required and at most 100 characters; email is required, formatted like an email address, and at most 255 characters; passwords require at least eight characters; confirmation must match. Email is trimmed and converted to lowercase before submission. The backend independently validates required fields, length, email format, password length and duplicate email.

**Possible errors:** Missing/invalid fields, mismatching passwords, an email already registered (`409`), network failure or server error. The form displays a field-specific or overall error without navigating away.

**Database result:** A row is inserted in `schools`, containing the school name, normalized email and bcrypt password hash. The response contains `school_id` and a 7-day school JWT.

### 4.2 Log in as a school admin

1. From the home screen or role selector, choose **School Admin Login**.
2. Enter the registered **Admin Email** and **Password**. The password visibility control can toggle masking.
3. Select **Sign In**.
4. On valid credentials, the app stores `token` and `school_id`, then opens `/school/dashboard`.

The frontend requires a nonempty password and a plausible email format. The backend lowercases the email, looks up the school and uses bcrypt to compare the submitted password with the stored hash. A missing school returns a special `SCHOOL_NOT_REGISTERED` code (`404`), allowing the UI to direct the user toward registration; a bad password returns `401`. Login attempts are rate limited.

**UI links:** Forgot password, Register Your School, Choose another role. If opened while a school token already exists locally, the page attempts to go directly to the school dashboard.

### 4.3 Recover a forgotten password

1. On **Admin Login**, choose **Forgot password?**.
2. Enter the registered admin email on **Password Recovery**.
3. Press **Send Reset Code**.
4. If the backend accepts the request, navigate to **Reset Password**. Enter the six-digit code associated with that email and press **Verify Code**.
5. After verification, enter **New Password** and **Confirm Password** (at least eight characters, matching each other).
6. Press **Reset Password**. The app clears its school session and returns to `/school/login` for a fresh sign-in.

**Recovery protections and limits:**

- The request uses a generic response for unknown emails to avoid revealing account existence.
- Codes are generated as six random digits; their hashes, not plaintext codes, are stored in `school_password_reset_challenges`.
- A code expires in **5 minutes** and permits up to **5 incorrect attempts**.
- A newly requested code supersedes previous unconsumed codes. Resending for the same school within **60 seconds** returns `429`.
- Verification creates a separate one-time reset authorization valid for **10 minutes**. In production, it is set in an `HttpOnly`, `SameSite=Strict`, `Secure` cookie scoped to `/schools/password-reset`; outside production the response may return a reset token directly.
- Completion marks the challenge consumed, hashes the new password, increments `schools.session_version`, and invalidates earlier school tokens.
- In development with `ALLOW_DEV_OTP=true`, the reset request can return the code for prefill. Production disables this behavior. Production recovery requires working email delivery configuration.

**Implementation note:** The Expo client sends `credentials: 'include'` for API requests and sends an explicit `reset_token` only when one was returned. The production cookie-based completion flow needs a real device/browser integration test before we state that it is verified across platforms.

### 4.4 Change password while logged in

From the authenticated **School Profile** page:

1. Open the password-change form.
2. Enter the current password, new password and matching confirmation.
3. Submit the change.
4. The backend verifies the old password, hashes the new one, increments `session_version` and returns a **replacement JWT**.
5. The app replaces its stored school token, keeps the user in the current session and shows success. Previous school sessions with the old session version fail later authorization checks.

The screen also allows the authenticated admin to edit the school name and email; those are school-profile features that should be described in depth in the Admin Portal chapter.

### 4.5 Sign out

Use **Sign out** in the School Profile. This removes `token` and `school_id` from local AsyncStorage, then navigates to `/school/login`. Sign-out is **client-side storage cleanup**, not a server-side token blacklist or revocation endpoint. The school session-version mechanism specifically handles password-change/password-reset invalidation.

## 5. User guide — Teacher

### 5.1 How a teacher obtains an account

Teachers do **not** self-register through the public app. An authenticated school administrator uses teacher management to create a teacher with **first name, last name, email and password**. The new record belongs to the admin's school and defaults to `is_active = true`. An admin can subsequently deactivate/reactivate the teacher. Teacher provisioning and status management will be documented fully in the Admin Portal module.

### 5.2 Teacher login

1. Open **Teacher Login** from Home or Role Selection.
2. Enter **Email address** and **Password**.
3. Leave **School ID** blank if the email identifies a single active teacher account. Enter the school's numeric ID if the same email exists in more than one school.
4. Press **Sign in**.
5. On success, the app stores the teacher JWT, teacher ID, school ID and available teacher/school profile labels; then navigates to `/teacher/dashboard`.

The backend searches **active** teachers only. If no School ID was supplied and the email matches multiple active teacher accounts, it returns `400` and asks for `school_id`. If the credentials are invalid or the account is inactive, login returns `401`. School ID must be a positive integer. Teachers are instructed on screen to contact an administrator for account creation or activation.

**Technical validation nuance:** The UI uses `parseInt()` for the optional School ID rather than requiring the whole string to be digits. Thus an input beginning with a positive integer and followed by extra text may be parsed to that integer before sending. The API validates its received numeric ID; this is a code observation, not a recommended input format.

### 5.3 Teacher session and logout

The teacher dashboard reads the stored teacher session and fetches classroom/student data. Protected API calls can detect a `401` and clear the teacher session, redirecting to `/teacher/login?reason=session_expired`. The dashboard's **Sign Out** action clears teacher token/metadata and navigates to `/teacher/login`.

**Inactive teachers:** Each protected teacher route checks that the teacher still exists, belongs to the JWT school and has `is_active = true`. Deactivation can therefore block an already-issued teacher token on its next protected request.

## 6. User guide — Parent/guardian

### 6.1 Eligibility and entry

A parent signs in with a phone number already known to the system, not an email/password pair. School management can create the parent record by **registering a student with parent contact** or by inviting the parent phone number. The API's OTP request looks for a parent with `status = 'active'`. For an unknown or inactive number it returns a generic successful-looking response without creating a usable OTP. This avoids explicitly disclosing whether a phone number belongs to a parent.

### 6.2 Request and verify OTP

1. Select **Parent Login** from Home or Role Selection.
2. Enter the registered **10-digit Indian mobile number**. The app accepts supported `+91` international form as well and normalizes to `+91XXXXXXXXXX`.
3. Press **Send OTP**.
4. When the request succeeds, the form shows a six-digit **One-time password** field and a success message. The number field becomes non-editable while on this step.
5. Enter the six-digit code and press **Verify OTP**.
6. On success, the app saves `parent_token`, `parent_id` and `parent_phone`, then opens `/parent/dashboard`.

The screen offers **Use a different phone number** to return to step 2 (there is no separate one-tap “Resend OTP” control on this screen). A parent who successfully signs in may still see no children if an invitation is pending or a child link has not been verified; **student enrollment with supplied parent contact automatically establishes verified links**, while the separate invitation process can require additional acceptance and confirmation. See Module 2, Section 8.

**Phone format:** After trimming and removing permitted spaces/parentheses/periods/hyphens, the national part must be exactly 10 digits and begin with **6, 7, 8 or 9**. A leading `+91` is supported. The server and client both validate this. A bare `91` prefix without `+` is rejected rather than treated as a country code.

### 6.3 OTP rules

| Rule | Implemented behavior |
| --- | --- |
| OTP length | Six digits |
| OTP validity | Five minutes |
| Incorrect attempts | Five; state deleted when exhausted |
| Same-phone request cooldown | 60 seconds |
| General request rate limit | Five requests per IP per 15 minutes |
| General verification rate limit | Ten requests per IP per five minutes |
| Storage of outstanding parent OTP | Server **in-memory** Map keyed by normalized phone |
| Verification comparison | SHA-256-derived hash compared with `timingSafeEqual` |
| On successful verification | `parents.phone_verified_at` populated if missing; OTP state removed; 7-day JWT issued |
| Production SMS | Twilio credentials/configuration required |

Because parent OTP state is in process memory, restarting the API or routing verification to a different process without shared state can invalidate pending codes. The cooldown and rate-limit Maps are also process-local. These are deployment limitations, not promised durable behavior.

### 6.4 Parent session and logout

The parent dashboard requires `parent_token`; its protected requests check the parent's active status. On an expired session it removes all three parent session values and redirects to `/parent/login?reason=session_expired`. **Sign out** does the same local cleanup and goes to `/parent/login`.

## 7. End-to-end authentication sequence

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

For parent login, the credential step consists of **two API calls** (`request-otp`, then `verify-otp`) with SMS delivery between them. For school password recovery, there are **three API calls** (`request`, `verify`, `complete`).

## 8. API reference — Authentication and identity

Base URL is supplied by Expo's `EXPO_PUBLIC_API_URL`, defaulting to `http://localhost:3000` (a physical mobile device usually needs a reachable host address rather than its own `localhost`). Protected requests use `Authorization: Bearer <JWT>` and JSON request/response bodies.

### 8.1 Endpoint index

| Method | Endpoint | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/schools` | Public | Create school and return school JWT |
| `POST` | `/schools/login` | Public; rate-limited | Authenticate administrator |
| `POST` | `/schools/password-reset/request` | Public; rate-limited | Request admin reset code |
| `POST` | `/schools/password-reset/verify` | Public; rate-limited | Verify admin reset code |
| `POST` | `/schools/password-reset/complete` | Public with reset authorization | Consume reset authorization/change password |
| `GET` | `/schools/me` | School JWT | Fetch current school identity |
| `PATCH` | `/schools/me` | School JWT | Update school name/email |
| `POST` | `/schools/me/password` | School JWT | Change own password and rotate token |
| `POST` | `/teachers/login` | Public; rate-limited | Authenticate active teacher |
| `GET` | `/teachers/me` | Teacher JWT | Fetch own teacher identity |
| `POST` | `/teachers` | School JWT | Admin provisions teacher account |
| `POST` | `/parents/login/request-otp` | Public; rate-limited | Request phone verification code |
| `POST` | `/parents/login/verify-otp` | Public; rate-limited | Verify phone and issue parent JWT |
| `GET` | `/parents/me/students` | Parent JWT | Validate parent session and retrieve verified children |
| `POST` | `/school/parents/invitations` | School JWT | Invite/provision parent phone (cross-module) |
| `GET` | `/health` | Public | Process health check, **not** database check |
| `GET` | `/ready` | Public | Database readiness check |

### 8.2 Request and response examples

Illustrative identifiers/tokens below are placeholders; do not use them as credentials.

**School registration**

```http
POST /schools
Content-Type: application/json

{"school_name":"Example School","email":"admin@example.edu","password":"<secure-password>"}
```

Successful result: `201`, with `{ "message": "School account created successfully", "token": "<jwt>", "school_id": 1 }`. Existing email: `409`.

**School login**

```http
POST /schools/login
Content-Type: application/json

{"email":"admin@example.edu","password":"<password>"}
```

Successful result: `200`, with JWT and `school_id`. Unknown school: `404` plus `code: "SCHOOL_NOT_REGISTERED"`. Wrong password: `401`. Rate limit: `429`.

**School recovery**

```http
POST /schools/password-reset/request
{"email":"admin@example.edu"}

POST /schools/password-reset/verify
{"email":"admin@example.edu","otp":"123456"}

POST /schools/password-reset/complete
{"password":"<new-secure-password>"}
```

The final request requires the verified reset authorization cookie in production (or a `reset_token` field in supported non-production configurations). The six-digit string above is only a format example, not a real code. Verification may return `expires_in_seconds: 600`; completed reset returns success message only and requires a new login.

**Authenticated school password change**

```http
POST /schools/me/password
Authorization: Bearer <school-jwt>
Content-Type: application/json

{"current_password":"<current>","new_password":"<new>"}
```

Successful response contains replacement `token` and `school_id`.

**Teacher login**

```http
POST /teachers/login
Content-Type: application/json

{"email":"teacher@example.edu","password":"<password>"}
```

When email is shared between schools, include `"school_id": 1`. Response: `token`, `school_id`, `teacher_id`, and a `teacher` object (names, email, school name). This route rejects inactive accounts.

**Parent login**

```http
POST /parents/login/request-otp
Content-Type: application/json

{"phone_number":"+919876543210"}

POST /parents/login/verify-otp
Content-Type: application/json

{"phone_number":"+919876543210","otp":"123456"}
```

The request endpoint intentionally returns a generic `200` message for unrecognized numbers. The verification endpoint returns `token` and `parent_id` on success; invalid, expired or exhausted OTPs yield `401`.

**Authorization handling:** For protected calls, a missing/bad/expired JWT produces `401`. Cross-role requests also return `401`. Generic malformed JSON returns `400`; unsupported paths return `404`; unhandled server errors return a generic `500` body.

### 8.3 Client-facing error behavior

Both API wrappers convert protected-route `401` responses into `SESSION_EXPIRED` errors so screens can clear the stored session. On public routes, `401` errors are treated as invalid credentials. One display nuance: the shared **school-api** wrapper turns any public `401` into the generic *email or password is incorrect* text, including parent OTP verification, even though the backend's actual message may be *Invalid or expired OTP*. This is an observed client wording discrepancy. The teacher API wrapper preserves the backend's message on public `401`.

## 9. Database and persistent state

| Table | Authentication-relevant fields | Role in module |
| --- | --- | --- |
| `schools` | `school_id`, `school_name`, `email`, `password_hash`, `session_version`, `created_at` | Admin identity, password, session invalidation |
| `teachers` | `teacher_id`, `school_id`, names, `email`, `password_hash`, `is_active` | Teacher identity scoped to school and enabled status |
| `parents` | `parent_id`, `phone_number`, `phone_verified_at`, `status` | Phone-based parent identity and activation |
| `school_password_reset_challenges` | `challenge_id`, `school_id`, `otp_hash`, `expires_at`, `attempts_remaining`, `verified_at`, `reset_token_hash`, `reset_expires_at`, `consumed_at` | School recovery challenge and one-time reset authorization |
| `school_parents` | `school_id`, `parent_id`, `status`, `invited_at`, `accepted_at`, `revoked_at` | Parent invitation/association eligibility |
| `student_parents` | `student_id`, `parent_id`, `status`, acceptance/confirmation timestamps | Whether parent may view a child (expanded in Parent module) |

**Migrations are required:** The base SQL schema does not include every current authentication field. Apply migrations in ascending order: `001` adds teacher `is_active`; `002` adds school-parent associations and link-confirmation timestamps; `003` adds school `session_version` and the reset challenge table. Migrations `004` and `005` are also required for the **complete** app but belong primarily to other modules. Do not present the base schema as independently sufficient for the current backend.

**Storage comparison:**

| State | Location | Persistence |
| --- | --- | --- |
| School JWT/ID | Device AsyncStorage keys `token`, `school_id` | Persists until removed |
| Teacher JWT/metadata | Device AsyncStorage keys `teacher_token`, `teacher_id`, `teacher_school_id`, `teacher_name`, `teacher_email`, `teacher_school_name` | Persists until removed |
| Parent JWT/identity | Device AsyncStorage keys `parent_token`, `parent_id`, `parent_phone` | Persists until removed |
| Parent pending OTP | Node process Map | Lost on process restart |
| Parent OTP cooldown and API request limit counters | Node process Maps | Lost on process restart |
| School reset challenges | PostgreSQL | Persisted until cleaned/expired/consumed |

All three login JWTs expire after **seven days**. Signing out of one role cleans that role's own local keys, not necessarily all other roles' keys. This is why stored multi-role sessions can influence the startup priority.

## 10. Security controls and deployment configuration

- **Password hashing:** bcrypt with cost factor 10 is used when registering schools, creating teachers and changing/resetting school passwords. Login uses bcrypt comparison.
- **JWT signing:** `jsonwebtoken` signs role-identified tokens using `JWT_SECRET`; protected endpoints verify signatures/expiration.
- **Role and account checks:** `requireSchoolAuth`, `requireTeacherAuth`, `requireParentAuth` enforce corresponding identities and database state.
- **Brute-force mitigation:** In-memory IP-keyed request counters limit school and teacher logins to 10 requests/15 minutes each, OTP requests to 5/15 minutes, and OTP verification to 10/5 minutes. These limits are not centralized across backend replicas.
- **SMS:** `OTP_SMS_PROVIDER=twilio` plus account SID, auth token and sender number are required for production parent OTP delivery. Mock SMS and `ALLOW_DEV_OTP` are development-only mechanisms.
- **Email:** Resend requires `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for production school reset email delivery. On absent delivery configuration, the recovery route fails closed with `503` unless explicitly in development OTP mode.
- **CORS:** `CORS_ORIGINS` restricts permitted web origins; production startup requires it. `DATABASE_URL` and `JWT_SECRET` are also startup requirements.
- **Secrets:** Never put production credentials in Expo's public environment variables, documentation examples, or client code. The frontend's public variable is only the API base URL.

The source advertises privacy and verification in portions of the UI, but these labels alone should **not** be treated as evidence of an external clinical certification or a security audit.

## 11. Exceptional scenarios and expected outcomes

| Scenario | Expected code-level outcome |
| --- | --- |
| Open app with no saved login | Show public home |
| Open app with valid school and teacher tokens | School dashboard takes precedence |
| Open app with invalid saved token | Attempt clear that role; try remaining role tokens |
| Open app while API unreachable | Avoid clearing session solely for connection error; display public home if none validates |
| Open role selector with a stored but expired token | It may redirect based on token presence; dashboard later rejects it |
| Register with duplicate school email | `409` and form-level error |
| Admin login with unregistered email | `404` `SCHOOL_NOT_REGISTERED`; registration guidance |
| Admin login with wrong password | `401`; client displays credentials error |
| Teacher login with shared email, no School ID | `400`; ask for School ID |
| Teacher is deactivated after login | Next protected teacher request returns `401` |
| Parent requests OTP for unknown phone | Generic `200` response, no usable code |
| Parent requests another OTP inside cooldown | `429`; retry-after seconds in response |
| Parent enters wrong or expired OTP | Backend `401`; client displays its generic public-401 wording |
| Parent OTP request when SMS provider missing | `503` |
| Admin reset with unknown email | Generic success response; no challenge created |
| Admin reset code expired or 5 incorrect tries | `401` |
| Reset token expired or already used | `401` |
| Password changed/reset | School `session_version` increments; earlier school JWTs become invalid |
| Logout | Local role session cleared; login screen shown |

## 12. Known limitations and items requiring confirmation

These are **observations from source inspection**, not claims of tested failures:

1. **Authentication validation differs by entry route.** `/` contacts the API to validate stored sessions, whereas `/role-selection` and dedicated login pages initially check token presence. Confirm the complete expired-token redirect UX on physical devices.
2. **Parent OTP state is process-local.** Restart/multi-worker behavior and load-balancer affinity are unverified; distributed OTP storage would be needed for robust multi-instance behavior.
3. **Production school reset cookie flow needs mobile QA.** Confirm that cookie persistence and sending work on Android, iOS, and any web build actually supported by this app.
4. **Public `401` error wording is overgeneralized** in `school-api.js`; parent users may see email/password wording for an invalid OTP.
5. **Teacher School ID client parsing is permissive** (`parseInt`); stricter whole-value validation could improve form quality.
6. **Application-level signout is local.** There is no examined logout endpoint that revokes an arbitrary teacher/parent JWT before its normal expiry. Account deactivation is separately enforced server-side.
7. **Role switching with multiple stored tokens** should be tested to confirm the intended priority, especially if one user uses more than one role on the same device.
8. **School claims in UI** such as “Verified Clinical Hb Protocol” and “verification notices” are visual copy; there is no evidence in this module that registration requires real-world institutional verification or sends a registration confirmation email.
9. **Invitation and student-link flow** needs a separate full walkthrough. Parent sign-in must not be documented as immediate permission to view any child.
10. **Tests were inspected, not executed against a live database.** The authorization suite deliberately requires a dedicated `TEST_DATABASE_URL` different from `DATABASE_URL`; do not run it against a user's production/shared database.

## 13. Screenshot and demonstration checklist

Capture real screenshots from the running app before publishing the website; placeholders here are intentional.

- [ ] Public home screen, including all role action buttons.
- [ ] Dedicated Role Selection screen.
- [ ] School Registration screen, empty form, validation errors, successful transition.
- [ ] School Admin Login, invalid credential message, password visibility and alternate links.
- [ ] Forgot Password entry, code verification, new-password screen and completion state.
- [ ] School Profile password-change form and logout action.
- [ ] Teacher Login with optional School ID and multiple-school error state.
- [ ] Parent Login phone step, OTP step, validation messages and successful dashboard transition.
- [ ] Expired-session redirect for each role.
- [ ] Protected access denial/inactive account demonstration in a safe test environment.

Use **synthetic/demo identities** and redact phone numbers, email addresses, real student data, OTPs and JWTs.

## 14. Verification checklist for QA

- [ ] Compare actual app entry behavior to the session-priority flow.
- [ ] Test admin register/login/logout and school-profile password change.
- [ ] Test admin reset success, unknown email, wrong code, expired code, cooldown and reused reset authorization.
- [ ] Test teacher single-school login, duplicate-email School ID case, inactive account and logout.
- [ ] Test parent input validation, unknown phone, SMS send, wrong OTP, five-attempt lockout, expiration and logout.
- [ ] Test 401 with wrong role, expired JWT and removed/deactivated accounts.
- [ ] Validate account isolation and parent child-link gate using synthetic fixtures.
- [ ] Check iOS/Android cookie behavior for password reset; do not assume web and native work identically.
- [ ] Confirm screenshots match the same Git commit as the written documentation.
- [ ] Confirm backend migrations are applied in order in the test environment.

## 15. Source references and file-by-file coverage

Source links point to the pinned commit, not a moving `main` branch. **Reviewed** means examined for Module 1; cross-cutting files are partially reviewed for the authentication-specific functions only.

### Primary frontend screens and helpers

| File | Authentication-specific responsibility | Coverage |
| --- | --- | --- |
| [`src/app/_layout.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/_layout.tsx) | Global stack/theme; hidden headers | Reviewed |
| [`src/app/index.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/index.tsx) | Home and API-validated startup session selection | Reviewed auth behavior |
| [`src/app/role-selection.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/role-selection.tsx) | Three role buttons; presence-based session redirect | Reviewed |
| [`src/app/login.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/login.tsx) | Legacy redirect to `/` | Reviewed |
| [`src/app/register.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/register.tsx) | Legacy redirect to school registration | Reviewed |
| [`src/app/school/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/login.jsx) | Admin sign-in form/session | Reviewed |
| [`src/app/school/register.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/register.jsx) | School registration form/session | Reviewed |
| [`src/app/school/forgot-password.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/forgot-password.jsx) | Email-based recovery request | Reviewed |
| [`src/app/school/reset-password.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/reset-password.jsx) | OTP verification and password reset | Reviewed |
| [`src/app/teacher/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/login.jsx) | Teacher sign-in and optional school ID | Reviewed |
| [`src/app/parent/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/parent/login.jsx) | Phone OTP login and session save | Reviewed |
| [`src/lib/navigation.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/navigation.js) | Token-presence routing helpers | Reviewed |
| [`src/lib/school-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/school-api.js) | Admin/parent auth API wrappers and session helpers | Reviewed relevant exports |
| [`src/lib/teacher-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/teacher-api.js) | Teacher auth API, storage and cleanup | Reviewed |
| [`src/lib/api-config.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/api-config.js) | Base URL configuration | Reviewed |
| [`src/components/auth-ui.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/components/auth-ui.jsx) | Shared form and auth-page components | Reviewed |

### Backend, database, test and contextual sources

| File | Authentication-specific responsibility | Coverage |
| --- | --- | --- |
| [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js) | All auth endpoints, guards, startup requirements and error handling | Reviewed relevant sections |
| [`anemia-tracker-api/otp.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/otp.js) | Phone validation, SMS delivery, development gates, cooldown | Reviewed |
| [`anemia-tracker-api/email.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/email.js) | Resend email adapter | Reviewed |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia_tracker_schema.sql) | Base school/teacher/parent identity tables | Reviewed relevant definitions |
| [`migrations/001_add_teacher_active_status.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | Active teacher flag | Reviewed |
| [`migrations/002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/002_school_parent_associations.sql) | Parent association states | Reviewed |
| [`migrations/003_school_password_reset.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/003_school_password_reset.sql) | Session version/reset challenge schema | Reviewed |
| [`src/app/school/profile.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/profile.jsx) | Password change/session update/sign out | Auth-related portions reviewed |
| [`src/app/teacher/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/dashboard.jsx) | Teacher protected session and sign out | Auth-related portions reviewed |
| [`src/app/parent/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/parent/dashboard.jsx) | Parent protected session and sign out | Auth-related portions reviewed |
| [`test/otp.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/otp.test.js) | OTP validation, provider gates, expiry and attempts | Relevant test cases inspected |
| [`test/email.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/email.test.js) | Email adapter scenarios | Test inventory inspected |
| [`test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/authorization.test.js) | Role and record authorization | Relevant cases inspected; requires dedicated DB |
| [`test/reset-school-password.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/reset-school-password.test.js) | Admin reset script scenarios | Test inventory inspected |
| [Backend `.env.example`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/.env.example) / [Frontend `.env.example`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/.env.example) | Deployment configuration examples | Reviewed |

## 16. Hand-off to subsequent modules

1. **Admin Portal:** Full teacher provisioning, account activation/deactivation, school profile fields and admin navigation.
2. **Parent Portal:** Invitation lifecycle (`pending` → `active`/`declined`), student-link consent, school confirmation, visibility and revocation.
3. **Technical/API chapter:** Full endpoint-by-endpoint OpenAPI schema, reusable response schemas and authorization tests.
4. **Deployment chapter:** Physical-device API connectivity, hosted PostgreSQL migrations, production email/SMS configuration and multi-instance OTP limitations.

> **Verification boundary:** This file is a faithful source-code walkthrough of the specified commit, not a claim that each flow has been manually tested in the running application. Complete the QA and screenshot checklists before labeling the website's instructions as end-to-end verified.
