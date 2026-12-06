# Authentication APIs

## Authentication

### Authentication guards

| Auth label | Guard | Checks |
| --- | --- | --- |
| **Public** | No bearer middleware | Anyone can call; login and OTP routes may still be rate limited |
| **School** | `requireSchoolAuth` | Signed token, `role=school`, positive `school_id`, existing school and matching `session_version` |
| **Teacher** | `requireTeacherAuth` | Signed token, `role=teacher`, positive IDs, teacher belongs to school and `is_active=true` |
| **Parent** | `requireParentAuth` | Signed token, `role=parent`, positive `parent_id`, parent exists and has `status=active` |
| **Shared auth** | `authMiddleware` plus route SQL | Verifies the JWT and reads its claims. Each shared handler checks the role, account and resource scope it requires. |

School routes scope school-owned records by `school_id`. Dedicated teacher health routes check current classroom assignment. Dedicated parent child-record reads require a verified child link, active school association and verified phone.

### Shared authorization checks

All four shared reads below check the school session version and resource ownership for School requests. For Teacher requests, their checks differ as shown. `PATCH /tablet-doses/:dose_id` uses the dedicated Parent guard.

| Route | Role-specific checks |
| --- | --- |
| `GET /students/:student_id/tablet-courses` | Teacher must be active, belong to the school and be assigned to the student's classroom. |
| `GET /tablet-courses/:course_id` and `GET /tablet-courses/:course_id/tablet-doses` | Teacher must be active and belong to the course's school. These handlers omit the classroom assignment check. |
| `GET /students/:student_id/tablet-doses` | Teacher branch checks school membership and student ownership by that school, omitting activity and assignment. Parent branch checks verified phone, verified child link and an active school association, omitting parent account activity. |
| `PATCH /tablet-doses/:dose_id` | Checks active parent account, verified phone and verified child link. The write omits the school association check. |

In the shared Teacher branches, a teacher missing from the claimed school returns **400**. An inactive teacher returns **401** on the branches that check activity. These findings describe the source checks. Their effects have not been verified against a running API.

### School authentication and password recovery

School registration and login use email and password. Recovery uses a five-minute Resend code and a separate ten-minute reset authorization. With `ALLOW_DEV_OTP=true` outside production, the generated code is returned in JSON and delivery is skipped. Verification sets a reset cookie in all environments, adds `Secure` in production and includes `reset_token` in JSON outside production. See the [endpoint contracts](#authentication-password-recovery) and [delivery verification status](/api#known-limitations).

### Parent authentication

Parent sign-in uses a phone OTP. With delivery configured or development OTP enabled, a valid request for an unknown or inactive number can return the same acknowledgement and expiry as an eligible request. Only successful verification returns a JWT. See [Parent Authentication](./01-authentication-and-role-selection.md#parent-authentication) for the portal behavior.

### Health & Readiness

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 1 | `GET /health` | Process liveness | Public | None | `200 { "message": "API process is running" }` | Process only; does **not** check DB |
| 2 | `GET /ready` | Database readiness | Public | None | `200 { "message": "API is ready" }` | **503** if DB probe fails |

### Authentication & Password Recovery

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 6 | `POST /schools` | Register a school | Public | `school_name`, `email`, `password` | `201 { message, token, school_id }` | 400 invalid/short password; 409 email exists |
| 7 | `POST /schools/login` | Authenticate a school | Public | `email`, `password` | `200 { message, token, school_id }` | 404 + code `SCHOOL_NOT_REGISTERED`; 401 wrong password; 429 limiter |
| 8 | `POST /schools/password-reset/request` | Request school password reset | Public | `email` | `200 { message }` for an unknown email. A created challenge adds string `challenge_id`, `expires_in_seconds: 300` and development-only `otp`. | 400 bad email; 429 resend/limiter; 503 no email or development delivery configured; 500 provider failure |
| 9 | `POST /schools/password-reset/verify` | Verify school reset code | Public | `email`, `otp` as a six-digit string | `200 { expires_in_seconds: 600 }`, plus `reset_token` outside production. Sets reset cookie. | 400 malformed; 401 invalid, expired, exhausted or used code; 429 limiter |
| 10 | `POST /schools/password-reset/complete` | Complete school password reset | Public + reset credential | `password` (8+ characters), with a reset cookie or string `reset_token` in the body | `200 { message }`. Consumes the challenge and increments the school session version. | 400 missing reset authorization or short password; 401 invalid or expired authorization |
| 11 | `POST /teachers/login` | Authenticate teacher | Public | `email`, `password`, optional positive `school_id` | `200 { message, token, school_id, teacher_id, teacher }` | 400 missing fields, ambiguous same-email schools or invalid ID; 401 inactive/invalid; 429 limiter |
| 40 | `POST /parents/login/request-otp` | Request parent OTP | Public | `phone_number` string | `200 { message, expires_in_seconds: 300 }`, with `otp` only for eligible parents when the development flag is enabled. | 400 bad Indian mobile; 429 limiter or cooldown (cooldown includes `retry_after_seconds`); 503 delivery unconfigured; 500 provider failure |
| 41 | `POST /parents/login/verify-otp` | Verify parent OTP | Public | `phone_number` string and `otp` as a six-digit string | `200 { message, token, parent_id }`. Records the first phone verification time. | 400 malformed or bad phone; 401 invalid, expired, exhausted or ineligible; 429 limiter |

School registration example:

    {
      "school_name": "Example Secondary School",
      "email": "admin@example.edu",
      "password": "AnExamplePassword123!"
    }

    {
      "message": "School account created successfully",
      "token": "<school-JWT>",
      "school_id": 101
    }

Pass the email and code to the verify request. The request response's `challenge_id` is informational. If completion receives a string `reset_token` in JSON, the handler uses it before checking the cookie. Successful completion requires signing in with the new password.
