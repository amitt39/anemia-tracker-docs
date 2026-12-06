# Backend API Reference

This is the developer-facing reference for the Express API. It documents the current source contract, including authentication guards, request shapes, success responses, relevant errors, intentional role restrictions and source-reviewed limitations. It is not an OpenAPI schema and does not claim that any endpoint has been verified against a running service.

## API Overview

The current [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/index.js) declares **69 application routes**: 38 `GET`, 19 `POST`, 10 `PATCH` and 2 `DELETE`. Express's catch-all 404 and error middleware are not counted. Routes are rooted at the host URL; there is no global `/api` prefix.

| Contract | Behavior |
| --- | --- |
| Runtime | Node.js, Express 5 and `pg` PostgreSQL access |
| Transport | JSON requests and responses; JSON writes use `Content-Type: application/json` |
| Authentication | `Authorization: Bearer <JWT>` on protected routes |
| Token lifetime | School, teacher and parent JWTs expire after seven days; there is no refresh-token endpoint |
| IDs and dates | Route IDs are positive decimal integers; write dates use `YYYY-MM-DD` |
| Success bodies | No universal wrapper: common top-level keys include `school`, `teacher`, `students`, `tablet_course`, `tablet_doses` and `message` |
| Failure bodies | `{ "message": "..." }`, with `code` for an unregistered school login and `retry_after_seconds` for the parent phone resend cooldown |
| Collections | Responses are unpaginated and generally return all matching rows with route-specific ordering |
| Readiness | `/health` checks the process; `/ready` performs a database probe |

The frontend does not connect directly to PostgreSQL. For the database contract, see [Database & Migrations](./06-database-and-migrations.md); for the broader request path, see [System Architecture](./08-architecture-local-setup-and-deployment.md). Authentication and authorization concepts are summarized in [Authentication & Authorization](./01-authentication-and-role-selection.md).

### Important Notes

> - The route count and response descriptions are source-derived from the current backend; no API process, live database or external delivery provider was used for this reference.
> - Request and response examples use synthetic names, IDs, dates, phone numbers and placeholder tokens. They are illustrative, not captured records.
> - A route's presence does not mean the mobile application calls it, and a successful source-path description does not prove runtime behavior in a deployed topology.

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

School registration and login use email and password. Recovery uses a five-minute Resend code and a separate ten-minute reset authorization. With `ALLOW_DEV_OTP=true` outside production, the generated code is returned in JSON and delivery is skipped. Verification sets a reset cookie in all environments, adds `Secure` in production and includes `reset_token` in JSON outside production. See the [endpoint contracts](#authentication-password-recovery) and [delivery verification status](#known-limitations).

### Parent authentication

Parent sign-in uses a phone OTP. With delivery configured or development OTP enabled, a valid request for an unknown or inactive number can return the same acknowledgement and expiry as an eligible request. Only successful verification returns a JWT. See [Parent Authentication](./01-authentication-and-role-selection.md#parent-authentication) for the portal behavior.

## Status Codes & Error Handling

| Status | Meaning in this implementation |
| --- | --- |
| **200** | Successful read, update, login, verification or acknowledged operation |
| **201** | Created resource or link |
| **400** | Missing/invalid body or parameters, invalid field values, failed current-password check, repeated dose report or route-level precondition failure |
| **401** | Missing/invalid bearer token, wrong role, inactive account, bad credentials, OTP or reset authorization |
| **404** | Missing resource, resource hidden by scope, unknown route, or unknown school login (`SCHOOL_NOT_REGISTERED`) |
| **409** | Unique conflict, related-data deletion restriction, confirmation precondition or intentionally disabled teacher dose action |
| **429** | IP rate limit, OTP request cooldown or school-reset resend cooldown |
| **503** | Database readiness failure, delivery configuration unavailable, or a missing enrollment column detected by the handler |
| **500** | Unhandled error, including a delivery failure after a provider is selected. The error handler logs the error and returns `{ "message": "Internal server error" }`. |

Most errors use a single `message` field. Useful examples:

    { "message": "student_id must be a positive integer" }

    { "message": "Teacher authentication required" }

    {
      "code": "SCHOOL_NOT_REGISTERED",
      "message": "School not registered yet. Please register your school first."
    }

JSON parse errors return **400** with `Invalid JSON body`. A missing body returns **400** `Request body is required` on routes using `requireJsonBody`; an empty `{}` is then validated by the route handler. Unexpected properties are normally ignored, except `PATCH /tablet-doses/:dose_id`, which requires exactly `{ "status": "taken" }`.

## Validation & Rate Limits

### Common field rules

| Field or rule | Backend behavior |
| --- | --- |
| School profile and registration | `school_name` is trimmed and limited to 100 characters. `email` is trimmed, lowercased and checked for a basic address shape, with a 255-character maximum. |
| Teacher email | Trimmed and lowercased. Create and update limit it to 255 characters and do not apply an email-format check. |
| Password | School registration, change and reset require at least 8 characters. Teacher creation accepts a non-blank string of any length, while the School Admin form requires 8 characters. |
| Names | Trimmed, nonempty and at most 50 characters on teacher/student create and update |
| Class fields | `grade_name` is `Class 1`–`Class 12`. `section_name` is trimmed and uppercased, starts with a letter or digit, and allows letters, digits, spaces, `.`, `_` and `-` up to 20 characters. Legacy `class_name` is at most 50 characters. |
| Roll number | Positive integer; unique within a classroom |
| Parent phone | Most current paths validate and normalize an Indian mobile to `+91` plus 10 digits starting 6–9; legacy `POST /parents` only trims and limits length |
| Relationship | Enrollment accepts `Mother`, `Father`, `Guardian` or `Other`. `Other` requires a 1–30 character `relationship_description`. Manual linking takes an optional nullable relationship string of up to 30 characters. |
| Hb level | Numeric-coercible 2.0–25.0; this is a measurement, not an automatic anemia diagnosis |
| Course dates | `end_date >= start_date`; referenced Hb test must belong to the same student |
| Dose dates | Nonempty unique date array, each within the course range; weekly cadence is generated by the client, not guaranteed by the API |
| Dose state | New rows are `scheduled`; a parent can move a row to `taken`; `missed` is derived, not stored |

### Rate limits

Rate limiters use `req.socket.remoteAddress` and in-memory `Map` state. They are not persistent or shared across API instances.

| Limiter | Routes | Rule |
| --- | --- | --- |
| School login | `POST /schools/login` | 10 requests per 15 minutes per remote address |
| Teacher login | `POST /teachers/login` | 10 per 15 minutes per remote address |
| OTP request | `POST /parents/login/request-otp`, `POST /schools/password-reset/request` | Shared 5 per 15 minutes per remote address |
| OTP verification | `POST /parents/login/verify-otp`, `POST /schools/password-reset/verify` | Shared 10 per 5 minutes per remote address |
| Parent phone cooldown | Parent OTP request | 60 seconds per normalized phone, in memory |
| School reset cooldown | School reset request | 60 seconds from the latest unconsumed challenge's `last_sent_at`, in the database |

The parent OTP and school-reset endpoints share the request and verification limiter instances. A request in one family can therefore consume the remote-address budget for the other family.

## API Endpoints

The catalog contains all 69 source-declared routes. `Auth` uses the guard names from [Authentication](#authentication), including the checks listed for shared reads. Invalid path IDs and missing JSON on routes requiring a body return **400**. Protected routes can return **401**, and unhandled errors return **500**. The rows list additional route-specific behavior.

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

### School Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 3 | `GET /schools/me` | Read current school profile | School | None | `200 { school }` | 404 if school disappears |
| 4 | `PATCH /schools/me` | Update school profile | School | One or both of `school_name`, `email` | `200 { message, school }` | 400 empty/invalid; 404 missing school; 409 duplicate email |
| 5 | `POST /schools/me/password` | Change school password | School | `current_password`, `new_password` | `200 { message, token, school_id }` with replacement JWT | 400 missing fields, incorrect current password or new password under 8; 404 missing school |

### Teacher Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 12 | `GET /teachers/me` | Read current teacher profile | Teacher | None | `200 { teacher }` with school name/activity | 404 missing teacher after guard |
| 24 | `POST /teachers` | Create teacher | School | `first_name`, `last_name`, `email`, `password` | `201 { message }` | 400 invalid; 409 duplicate email per school |
| 25 | `GET /teachers` | List school teachers | School | None | `200 { teachers: [...] }` | School-only, safe fields (no hash) |
| 26 | `GET /teachers/:teacher_id` | Read school teacher | School | Path `teacher_id` | `200 { teacher }` | 404 foreign/missing |
| 27 | `PATCH /teachers/:teacher_id` | Update teacher profile | School | Path `teacher_id`. One or more of `first_name`, `last_name`, `email`. | `200 { teacher }` | 400 invalid or no supported fields; 404 missing/foreign; 409 duplicate email |
| 28 | `PATCH /teachers/:teacher_id/status` | Update teacher active status | School | `{ "is_active": boolean }` | `200 { teacher }` | 400 wrong type; 404 missing/foreign; disables active teacher's bearer access |

Teacher creation example:

    {
      "first_name": "Anita",
      "last_name": "Shah",
      "email": "teacher@example.edu",
      "password": "TeacherPass123!"
    }

`POST /teachers` returns only a message. Retrieve the teacher through `GET /teachers` or `GET /teachers/:teacher_id` when the ID is known.

### Classroom Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 13 | `GET /teacher/classrooms` | List assigned teacher classrooms | Teacher | None | `200 { classrooms: [...] }` with `student_count` | Assigned classes only |
| 14 | `GET /teacher/classrooms/:classroom_id` | Read assigned teacher classroom | Teacher | Path `classroom_id` | `200 { classroom }` with `student_count` | 404 foreign/unassigned class |
| 15 | `GET /teacher/classrooms/:classroom_id/students` | List students in assigned teacher classroom | Teacher | Path `classroom_id` | `200 { students: [...] }` | 404 foreign/unassigned class |
| 29 | `POST /classrooms` | Create classroom | School | `grade_name` + `section_name` or legacy `class_name`; optional `teacher_id` | `201 { classroom }` | 400 invalid class, teacher or inactive teacher; 409 duplicate grade/section/name |
| 30 | `GET /classrooms` | List school classrooms | School | None | `200 { classrooms: [...] }` | School roster, newest first |
| 31 | `GET /classrooms/:classroom_id` | Read school classroom | School | Path `classroom_id` | `200 { classroom }` | 404 foreign/missing |
| 32 | `PATCH /classrooms/:classroom_id` | Update classroom | School | Path `classroom_id`. `grade_name` and/or `section_name`, or legacy `class_name`. Optional `teacher_id` or null. | `200 { classroom }` | 400 invalid/no fields/inactive teacher; 404 missing; 409 duplicate |
| 33 | `DELETE /classrooms/:classroom_id` | Delete classroom | School | Path `classroom_id` | `200 { message }` | 404 missing; 409 related records prevent deletion |
| 34 | `GET /classrooms/:classroom_id/students` | List classroom students | School | Path `classroom_id` | `200 { students: [...] }` without `parent_contact_unavailable` | 404 foreign/missing class |

Structured classroom creation example:

    {
      "grade_name": "Class 7",
      "section_name": "A",
      "teacher_id": 205
    }

The server derives `class_name`, for example `Class 7 - A`. On update, one structured field can reuse the other from the existing row, provided the resulting pair is valid. Omit `teacher_id` on creation for an unassigned classroom. Send `teacher_id: null` on update to remove an assignment.

### Student Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 16 | `GET /teacher/students` | List assigned teacher students | Teacher | None | `200 { students: [...] }` with class labels | Assigned-class students only |
| 17 | `GET /teacher/students/:student_id` | Read assigned teacher student | Teacher | Path `student_id` | `200 { student }` with `parent_contacts[]` | 404 unassigned; contacts require verified link, active school membership & parent account (but not OTP verification) |
| 35 | `POST /students` | Enroll student | School | `classroom_id`, `roll_number`, `first_name`, `last_name`. Also `parent_phone` and `relationship` (with `relationship_description` for `Other`), or `parent_contact_unavailable: true` without contact fields. | `201 { student, parent_contact? }` | 400 invalid or conflicting contact input; 404 class; 409 duplicate roll; 503 missing migration column |
| 36 | `GET /students` | List school students | School | None | `200 { students: [...] }` | School-wide, newest enrollment first |
| 37 | `GET /students/:student_id` | Read school student | School | Path `student_id` | `200 { student }` | 404 foreign/missing |
| 38 | `PATCH /students/:student_id` | Update student | School | Path `student_id`. One or more of `classroom_id`, `roll_number`, `first_name`, `last_name`, `is_flagged` (boolean). | `200 { student }` without `parent_contact_unavailable` | 400 invalid or no supported fields; 404 student/class; 409 duplicate roll |
| 39 | `DELETE /students/:student_id` | Delete student | School | Path `student_id` | `200 { message }` | 404 missing; 409 related records block deletion |

Enrollment with contact details writes the student and parent/link records in one transaction. `parent_contact` includes `parent_id`, `phone_number`, `relationship` and `status`. Its status is `"pending"` even though enrollment sets the child link to verified and the school association to active. With `parent_contact_unavailable: true`, the response omits `parent_contact` and enrollment writes no parent or link. `PATCH /students/:student_id` cannot edit parent contact details.

### Parent Management & Verification

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 42 | `GET /parents/me/students` | List parent-linked students | Parent | None | `200 { students: [...] }` with school/class labels | Visible only for verified link + active school association + verified phone |
| 43 | `GET /parents/me/pending-student-links` | List pending child links | Parent | None | `200 { student_links: [...] }` | Pending links, limited to active school associations |
| 46 | `POST /school/parents/invitations` | Invite parent to school | School | `phone_number` | `201 { invitation, parent }` | 400 malformed; invites/reuses globally identified parent; existing `declined` is not reset |
| 47 | `GET /school/parents` | List school parent associations | School | None | `200 { parents: [...] }` with association status/timestamps | Parent and association status/timestamps, current school only |
| 48 | `PATCH /school/parents/:parent_id/revoke` | Revoke school parent association | School | Path `parent_id`; JSON body required, `{}` accepted | `200 { association }` | 404 association missing; sets `revoked` and timestamp |
| 49 | `GET /parents/me/school-invitations` | List parent school invitations | Parent | None | `200 { invitations: [...] }` for pending invitations | Only status `pending` |
| 50 | `PATCH /parents/me/school-invitations/:school_id` | Accept or decline school invitation | Parent | Path `school_id`. `status` of `active` or `declined`. | `200 { association }`. Acceptance sets `accepted_at`. | 400 unsupported status; 404 no pending invitation |
| 51 | `POST /parents` | Create legacy parent record | School | `phone_number` string, maximum 20 characters | `201 { parent }` | 400 missing/long; 409 duplicate phone; **does not establish school membership** |
| 52 | `GET /parents` | List school parents | School | None | `200 { parents: [...] }` | Only parents having `school_parents` row for school; status columns differ from `/school/parents` |
| 53 | `POST /students/:student_id/parents` | Link parent to student | School | Path `student_id`. Positive `parent_id`, optional nullable `relationship`. | `201 { student_parent }` with `status: "pending"` | 400 malformed; 404 student or parent without active school association; 409 duplicate link |
| 54 | `GET /students/:student_id/parents` | List student parent links | School | Path `student_id` | `200 { parents: [...] }` with link/association states | 404 foreign student; requires joined association row |
| 55 | `PATCH /parents/me/students/:student_id/accept` | Accept or decline child link | Parent | Path `student_id`. `accepted` boolean. | `200 { student_parent }`. Decline clears `parent_accepted_at` and leaves `status: "pending"`. | 400 wrong type; 404 no pending eligible link |
| 56 | `PATCH /students/:student_id/parents/:parent_id` | Verify or reset child link | School | Path `student_id` and `parent_id`. `status` of `verified` or `pending`. | `200 { student_parent }`. Sets or clears `school_confirmed_at`. | 400 invalid status or link data; 404 missing eligible link; 409 verification before parent acceptance |

Invitations and revocation update `school_parents.status`. Enrollment with parent contact separately sets the association to active.

```mermaid
stateDiagram-v2
    [*] --> Pending: School invitation
    Pending --> Active: Parent accepts
    Pending --> Declined: Parent declines
    Pending --> Revoked: School revokes
    Declined --> Revoked: School revokes
    Active --> Revoked: School revokes
    Revoked --> Pending: School re-invites
```

Alternate invitation flow:

    POST /school/parents/invitations
    { "phone_number": "+919876543210" }

    PATCH /parents/me/school-invitations/101
    { "status": "active" }

    POST /students/301/parents
    { "parent_id": 410, "relationship": "Mother" }

`POST /parents` is a legacy school-protected global insert. It does not establish `school_parents` membership, so it is not the complete invitation/onboarding flow.

### Hb Testing

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 18 | `GET /teacher/students/:student_id/hb-tests` | List assigned student Hb tests | Teacher | Path `student_id` | `200 { hb_tests: [...] }` | 404 unassigned |
| 19 | `GET /teacher/hb-tests` | List assigned-class Hb tests | Teacher | None | `200 { hb_tests: [...] }` with class/student labels | Assigned-class history only |
| 44 | `GET /parents/me/students/:student_id/hb-tests` | Read parent-linked student Hb tests | Parent | Path `student_id` | `200 { hb_tests: [...] }` | 404 if parent lacks verified link/active school/phone check |
| 57 | `POST /students/:student_id/hb-tests` | Record Hb test | Teacher | Path `student_id`. `hb_level` and `test_date`. | `201 { hb_test }` | 400 invalid Hb/date or FK/check failure; 404 unassigned student; 409 on unique violation |
| 58 | `GET /students/:student_id/hb-tests` | List school student Hb tests | School | Path `student_id` | `200 { hb_tests: [...] }` | 404 foreign student |
| 59 | `GET /hb-tests/:test_id` | Read school Hb test | School | Path `test_id` | `200 { hb_test }` | 404 foreign/missing |
| 67 | `GET /hb-tests` | List school Hb tests | School | None | `200 { hb_tests: [...] }` with class/student labels | All school Hb rows; no page size |

`hb_level` is a screening measurement. Multiple tests for a student on the same date are valid under the current schema, even though the create handler maps a database unique violation to **409**. Recording a test leaves course and follow-up flag decisions to the relevant users.

### Tablet Courses

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 20 | `GET /teacher/students/:student_id/tablet-courses` | List assigned student tablet courses | Teacher | Path `student_id` | `200 { tablet_courses: [...] }` | 404 unassigned |
| 45 | `GET /parents/me/students/:student_id/tablet-courses` | Read parent-linked student courses | Parent | Path `student_id` | `200 { tablet_courses: [...] }` | Same 404 conditions as Hb read |
| 60 | `POST /students/:student_id/tablet-courses` | Create tablet course | Teacher | Path `student_id`. `test_id`, `start_date`, `end_date`. | `201 { tablet_course }` | 400 invalid dates/test/data; 404 unassigned student; 409 same student/test course |
| 61 | `GET /students/:student_id/tablet-courses` | List student tablet courses | School/Teacher | Path `student_id` | `200 { tablet_courses: [...] }` | 404 unassigned student for teacher; explicit per-role session/activity checks |
| 62 | `GET /tablet-courses/:course_id` | Read tablet course | School/Teacher | Path `course_id` | `200 { tablet_course }` | 404 missing or outside school; see [shared checks](#shared-authorization-checks) |

Course creation example:

    {
      "test_id": 501,
      "start_date": "2026-11-23",
      "end_date": "2026-12-21"
    }

The course must reference an Hb test for the same student, but creation does not generate dose rows. Course and schedule are separate HTTP operations.

### Tablet Doses

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 21 | `GET /teacher/students/:student_id/tablet-doses` | List assigned student tablet doses | Teacher | Path `student_id` | `200 { tablet_doses: [...] }` with course range | 404 unassigned |
| 22 | `GET /teacher/tablet-doses` | List assigned tablet doses | Teacher | None | `200 { tablet_doses: [...] }` with student/class joins | Assigned-class doses only |
| 23 | `POST /teacher/tablet-doses/:dose_id/take` | Attempt teacher dose completion | Teacher | Path `dose_id`; body ignored | No successful mutation | **404** unassigned; **409** already taken or feature unavailable due to parent-only reporter FK |
| 63 | `POST /tablet-courses/:course_id/tablet-doses` | Schedule tablet doses | Teacher | Path `course_id`. `{ "scheduled_dates": ["YYYY-MM-DD", ...] }`. | `201 { tablet_doses: [...] }` for a saved batch | 400 invalid, duplicate within the batch or outside course range; 404 unassigned course; 409 stored date conflict |
| 64 | `GET /tablet-courses/:course_id/tablet-doses` | List course doses | School/Teacher | Path `course_id` | `200 { tablet_doses: [...] }` | 404 missing or outside school; see [shared checks](#shared-authorization-checks) |
| 65 | `GET /students/:student_id/tablet-doses` | List student doses | School/Teacher/Parent | Path `student_id` | `200 { tablet_doses: [...] }` | 404 missing or outside the role's scope; see [shared checks](#shared-authorization-checks) |
| 66 | `PATCH /tablet-doses/:dose_id` | Mark dose taken | Parent | Path `dose_id`. Exactly `{ "status": "taken" }`. | `200 { tablet_dose }` | 400 invalid payload, repeat or invalid data; 404 missing or ineligible link; see [write checks](#shared-authorization-checks) |

Scheduling example:

    {
      "scheduled_dates": [
        "2026-11-23",
        "2026-11-30",
        "2026-12-07",
        "2026-12-14",
        "2026-12-21"
      ]
    }

New rows are `scheduled` with null `taken_at` and `reported_by`. A parent reports a dose with:

    PATCH /tablet-doses/601 HTTP/1.1
    Authorization: Bearer <parent-JWT>
    Content-Type: application/json

    {"status":"taken"}

The write is one-way: there is no endpoint here to reverse `taken`, record a teacher, record a missed action or attach proof of ingestion. The API also does not reject a future scheduled date.

### Health Reports

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 68 | `GET /school/tablet-courses` | List school tablet course overview | School | None | `200 { tablet_courses: [...] }` with student, class, Hb and dose-count fields | See the [course overview response](#get-school-tablet-courses) |
| 69 | `GET /school/reports` | Read school health report | School | None | `200 { summary, classrooms, follow_up_queue }` | See the [health report response](#get-school-reports) |

## Response Objects

Success wrappers are route-specific. The following fields are the normal resource shapes; joined reads add context and some endpoints intentionally omit fields.

| Resource | Normal fields | Route-specific additions or differences |
| --- | --- | --- |
| `school` | `school_id`, `school_name`, `email`, `created_at` | Password hash is never returned |
| `teacher` | `teacher_id`, `first_name`, `last_name`, `email`, `is_active`, `created_at` | `GET /teachers/me` adds `school_id` and `school_name` and omits `created_at`. The nested login `teacher` also omits `is_active`. |
| `classroom` | `classroom_id`, `class_name`, `grade_name`, `section_name`, `teacher_id`, `created_at` | Create adds `school_id`. Teacher reads return `school_id` and numeric `student_count` in place of `teacher_id`. |
| `student` | `student_id`, `classroom_id`, `roll_number`, `first_name`, `last_name`, `is_flagged`, usually `created_at` | School and teacher roster reads commonly include `parent_contact_unavailable`. The school classroom roster and update response omit it. Teacher detail adds `parent_contacts[]` with `phone_number` and `relationship`. The parent's linked-child list returns identity and school/class labels, with no follow-up flag. |
| `parent` | `parent_id`, `phone_number`, `phone_verified_at`, `status`, `created_at` | `GET /school/parents` returns `parent_status` and `association_status`; legacy `GET /parents` uses `status` and `association_status`. |
| `association` / `invitation` | `school_id`, `parent_id`, `status`, `invited_at`, `accepted_at`, `revoked_at` | The parent invitation list returns `school_id`, `school_name`, `status`, `invited_at`, `accepted_at`. |
| `student_parent` | `student_id`, `parent_id`, `relationship`, `status`, `created_at` | Creation and confirmation responses omit approval timestamps. The pending-link list and school parent-link list include `parent_accepted_at` and `school_confirmed_at`. School parent-link reads call the child-link status `link_status`. |
| `hb_test` | `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by`, `created_at` | All-tests reads add student, roll and classroom fields |
| `tablet_course` | `course_id`, `student_id`, `test_id`, dates, `created_at` | School overview adds student, class, Hb and dose-count fields |
| `tablet_dose` | `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | Teacher reads can add course range and student/class context |

PostgreSQL `integer` values and counts cast to `int` serialize as JSON numbers. With the default `pg` parsers, `numeric` measurements such as `hb_level` and `latest_hb_level` are strings, and the `BIGSERIAL` `challenge_id` is returned as a string. Nullable columns remain `null` where selected.

Submit calendar dates as `YYYY-MM-DD`. The API returns uncast SQL `date` and `timestamp without time zone` fields as ISO timestamp strings via `pg` and JavaScript `Date` serialization. The driver interprets them in the API process's timezone. The UTC examples below show one possible serialization. Use the value as a calendar date for date-only fields and account for the server timezone when interpreting it.

## Reporting & Aggregation

### `GET /school/tablet-courses`

This example uses synthetic values and an API process running in UTC.

    {
      "tablet_courses": [
        {
          "course_id": 701,
          "student_id": 301,
          "test_id": 501,
          "start_date": "2026-11-23T00:00:00.000Z",
          "end_date": "2026-12-21T00:00:00.000Z",
          "created_at": "2026-11-20T10:00:00.000Z",
          "first_name": "Riya",
          "last_name": "Patel",
          "roll_number": 12,
          "is_flagged": true,
          "classroom_id": 7,
          "class_name": "Class 7 - A",
          "grade_name": "Class 7",
          "section_name": "A",
          "hb_level": "10.5",
          "test_date": "2026-11-20T00:00:00.000Z",
          "total_doses": 5,
          "taken_doses": 3,
          "missed_doses": 1,
          "upcoming_doses": 1
        }
      ]
    }

| Field group | Fields and meaning |
| --- | --- |
| Course | `course_id`, `student_id`, `test_id`, dates, `created_at` |
| Student | `first_name`, `last_name`, `roll_number`, `is_flagged` |
| Classroom | `classroom_id`, `class_name`, `grade_name`, `section_name` |
| Hb context | `hb_level`, `test_date` |
| Dose counts | `total_doses`, `taken_doses`, `missed_doses`, `upcoming_doses` |

All count fields are cast to integers. `missed_doses` counts rows still `scheduled` before database `CURRENT_DATE`; `upcoming_doses` counts rows still `scheduled` today or later. A course with no dose rows has zero counts. The API does not guarantee that `total_doses` equals an expected weekly schedule.

### `GET /school/reports`

The response has `summary`, `classrooms` and `follow_up_queue` keys. The array entries below are excerpts from a synthetic report.

    {
      "summary": {
        "total_students": 100,
        "flagged_students": 9,
        "total_classrooms": 4,
        "total_hb_tests": 67,
        "total_courses": 12,
        "active_courses": 8,
        "completed_courses": 4,
        "total_doses": 48,
        "taken_doses": 30,
        "missed_doses": 6,
        "upcoming_doses": 12,
        "adherence_rate": 83
      },
      "classrooms": [
        {
          "classroom_id": 7,
          "class_name": "Class 7 - A",
          "grade_name": "Class 7",
          "section_name": "A",
          "student_count": 25,
          "flagged_count": 2,
          "course_count": 4,
          "taken_doses": 10,
          "missed_doses": 2
        }
      ],
      "follow_up_queue": [
        {
          "student_id": 301,
          "first_name": "Riya",
          "last_name": "Patel",
          "roll_number": 12,
          "classroom_id": 7,
          "class_name": "Class 7 - A",
          "grade_name": "Class 7",
          "section_name": "A",
          "is_flagged": true,
          "missed_doses": 1,
          "taken_doses": 3,
          "latest_hb_level": "10.5",
          "latest_hb_date": "2026-11-20T00:00:00.000Z"
        }
      ]
    }

| Summary field | Definition |
| --- | --- |
| `total_students` | Students attached to classrooms in the authenticated school |
| `flagged_students` | Students with manual `is_flagged = true` |
| `total_classrooms` | Number of school classrooms |
| `total_hb_tests` | **Total Hb test rows**, not distinct screened students |
| `total_courses` | All school courses |
| `active_courses` | `end_date >= CURRENT_DATE`, including courses not yet started |
| `completed_courses` | `end_date < CURRENT_DATE`; date-based, not adherence-based |
| `total_doses` | All stored `scheduled` and `taken` dose rows |
| `taken_doses` | Stored rows with `status = 'taken'` |
| `missed_doses` | Stored `scheduled` rows whose date is before database today |
| `upcoming_doses` | Stored `scheduled` rows today or later |
| `adherence_rate` | `round(taken_doses / (taken_doses + missed_doses) * 100)`; `null` when denominator is zero; upcoming doses excluded |

`classrooms[]` contains classroom identity/name/grade/section, `student_count`, `flagged_count`, `course_count`, `taken_doses` and `missed_doses`. Student, flag and course counts use distinct IDs; dose counts reflect joined dose rows.

`follow_up_queue[]` contains students where `is_flagged = true` **or** at least one past-due `scheduled` dose exists. Entries include student identity/name/roll, classroom context, `is_flagged`, `missed_doses`, `taken_doses`, `latest_hb_level` and `latest_hb_date`. The latest Hb is selected by `test_date DESC, created_at DESC` and may be null. The queue sorts flagged students first, then missed-dose count descending, then surname. It is not a clinical diagnosis or anemia-severity classification.

### Stored dose status versus derived timing

- The database stores only `scheduled` and `taken`.
- A `scheduled` row before `CURRENT_DATE` is counted as **missed**; no database update changes its stored status to `missed`.
- A `scheduled` row on or after `CURRENT_DATE` is counted as **upcoming**, including today.
- A previously overdue row can later be marked `taken`.
- Parent UI date labels may use the device's local calendar date, while report SQL uses database `CURRENT_DATE`, so boundary-day results can differ by timezone.
- The API does not reject a `taken` report before its scheduled date or after it becomes overdue.

The School Reports screen derives its screened-student count from the distinct `student_id` values returned by `GET /hb-tests`. `GET /school/reports` returns the total number of Hb rows as `total_hb_tests`.

## Known Limitations

> These findings come from source review. Live service behavior was outside the verification scope.
>
> **Intentional role restrictions**
>
> - `POST /teacher/tablet-doses/:dose_id/take` intentionally returns **409** for an assigned dose without changing state. The schema attributes reports to parents.
>
> **Implementation limitations and source-reviewed concerns**
>
> - The shared reads and Parent dose write use different authorization checks from dedicated resource reads. The effects of the documented omissions need runtime verification. See [Shared authorization checks](#shared-authorization-checks).
> - The API has no teacher password-change or recovery endpoint. Teacher-creation validation differs between the School Admin form and the backend.
> - Student enrollment can persist an already verified child link and active school association while returning `parent_contact.status: "pending"`. Treat the response inconsistency as a contract limitation.
> - Parent invitation and child-link lifecycle states are incomplete: declined school invitations are not reopened by the invitation upsert, `accepted:false` leaves a child link pending, and there is no distinct declined/rejected `student_parents` state.
> - The child-link confirmation SQL needs PostgreSQL integration verification. Both confirmation updates refer to the update target from a `FROM` join condition.
> - The invitation transaction uses pool-level `BEGIN`/`COMMIT` calls rather than a pinned client. Course creation and dose scheduling are separate HTTP transactions, so a course can persist without a complete schedule if the second operation fails.
> - Dose reporting records `taken_at = now()` and the parent ID only. Future dates are accepted, there is no reverse/skip/correction endpoint, and the timestamp does not prove ingestion.
> - Legacy `POST /parents` creates a global parent without a `school_parents` row and uses weaker phone validation. Prefer invitation/enrollment paths for new integrations.
> - Parent OTP storage, OTP cooldowns and IP rate limits are process-local. Restart loses them and multiple API instances do not share them; remote-address handling depends on deployment proxy configuration.
> - Collections and reports return the full matching set without pagination or query filters. The repository has no formal OpenAPI schema.
> - Report SQL uses `CURRENT_DATE`, while some frontend views use device-local dates; missed/upcoming counts can differ at timezone boundaries.
> - Live parent SMS delivery is currently unavailable. The source includes provider/development adapters, but actual SMS delivery is not established in the documented deployment.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery and the complete end-to-end recovery flow—including reset-cookie behavior across hosting topologies—remain unverified.
>
> Historical Hb rows retain their original `recorded_by` teacher even if classroom assignment later changes; current teacher record-browser views use current assignment rather than historical authorship alone. Keep all examples and integration fixtures synthetic, especially phone numbers and health data.
