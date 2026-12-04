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
| Failure bodies | Usually `{ "message": "..." }`; unknown school login also returns a `code` |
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
| **Shared auth** | `authMiddleware` plus route SQL | Signature/expiry and role claims are checked, but resource scope varies by route; exceptions are called out below |

`authMiddleware` extracts `school_id`, `teacher_id`, `parent_id` and `role` from the JWT. A valid signature is not permission to access arbitrary IDs. School routes normally scope by `school_id`; teacher routes generally scope by current classroom assignment; parent health reads generally require a verified child link, active school association and verified phone.

Teacher deactivation is checked on every `requireTeacherAuth` request. School password changes and reset completion increment `session_version`, invalidating earlier school JWTs. There is no general logout or token-revocation endpoint; the frontend clears its local session values.

### School authentication and password recovery

School registration and login use email/password credentials. Password recovery is implemented with a six-digit challenge delivered through Resend when configured. Local development can expose a recovery code under the development OTP gate without sending email. The recovery sequence is:

1. `POST /schools/password-reset/request` creates a hashed five-minute challenge with five attempts.
2. `POST /schools/password-reset/verify` records verification and issues a ten-minute reset authorization.
3. `POST /schools/password-reset/complete` stores the new hash, consumes the challenge and increments `session_version`.

Production uses an `HttpOnly`, `SameSite=Strict`, `Secure` reset cookie scoped to the reset path. Non-production can return a reset token in the response. Actual email delivery and the complete end-to-end recovery flow remain unverified; see [Known Limitations](#known-limitations).

### Parent authentication

Parent sign-in is a two-step phone OTP flow. The request endpoint returns a generic success message for unknown or ineligible numbers; verification is the authentication decision. Parent OTP state and cooldowns are process-local. Live SMS delivery is currently unavailable in the documented deployment; local development can use the configured development mechanism.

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
| **503** | Database readiness failure, unavailable OTP/email delivery, or recognized missing migration column |
| **500** | Unhandled exception; response is usually `{ "message": "Internal server error" }` and the source logs the error |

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
| School email | Trimmed/lowercased; basic `^\\S+@\\S+\\.\\S+$` check; maximum 255 characters |
| Teacher email | Trimmed/lowercased; maximum 255 characters; no explicit email regex |
| Password | School registration/change/reset require at least 8 characters; teacher creation requires only a nonempty string |
| Names | Trimmed, nonempty and at most 50 characters on teacher/student create and update |
| Class fields | `grade_name` is `Class 1`–`Class 12`; `section_name` is uppercase, at most 20 characters and limited to letters, digits, spaces, `.`, `_` and `-`; legacy `class_name` is at most 50 characters |
| Roll number | Positive integer; unique within a classroom |
| Parent phone | Most current paths validate and normalize an Indian mobile to `+91` plus 10 digits starting 6–9; legacy `POST /parents` only trims and limits length |
| Relationship | Enrollment accepts `Mother`, `Father`, `Guardian` or `Other` with a 1–30 character description; legacy manual linking is less restrictive |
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
| School reset cooldown | School reset request | 60 seconds per existing school's active reset challenge, in the database |

The parent OTP and school-reset endpoints share the request and verification limiter instances. A request in one family can therefore consume the remote-address budget for the other family.

## API Endpoints

The catalog below contains all 69 source-declared routes. `Auth` uses the guard names from [Authentication](#authentication). All protected routes can additionally return **401** for invalid credentials, and unhandled database errors can reach **500**; rows list the route-specific errors that matter for integration.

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
| 8 | `POST /schools/password-reset/request` | Request school password reset | Public | `email` | `200 { message }`; eligible adds `challenge_id`, `expires_in_seconds`, optional development `otp` | 400 bad email; 429 resend/limiter; 503 email unconfigured; generic success for unknown email |
| 9 | `POST /schools/password-reset/verify` | Verify school reset code | Public | `email`, six-digit `otp` | `200 { expires_in_seconds }`; optional development `reset_token`; sets reset cookie | 400 malformed; 401 wrong/expired/used code; 429 limiter |
| 10 | `POST /schools/password-reset/complete` | Complete school password reset | Public + reset credential | `password`; optional `reset_token` body or reset cookie | `200 { message }` | 400 absent credential/short password; 401 invalid/expired reset authorization; increments session version |
| 11 | `POST /teachers/login` | Authenticate teacher | Public | `email`, `password`, optional `school_id` | `200 { message, token, school_id, teacher_id, teacher }` | 400 ambiguous same-email schools or invalid ID; 401 inactive/invalid; 429 limiter |
| 40 | `POST /parents/login/request-otp` | Request parent OTP | Public | `phone_number` | `200 { message, expires_in_seconds }`; optional development `otp` | 400 bad Indian mobile; 429 limiter/cooldown; 503 provider unavailable; generic for unknown/inactive parent |
| 41 | `POST /parents/login/verify-otp` | Verify parent OTP | Public | `phone_number`, six-digit `otp` | `200 { message, token, parent_id }` | 400 malformed; 401 invalid/expired/exhausted; 429 limiter; sets phone verified timestamp |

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

Password recovery uses `POST /schools/password-reset/request`, then `/verify`, then `/complete`. Resend delivers the email when configured; local development may expose the code. The production email and end-to-end cookie flow are not runtime-verified.

### School Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 3 | `GET /schools/me` | Read current school profile | School | None | `200 { school }` | 404 if school disappears |
| 4 | `PATCH /schools/me` | Update school profile | School | One or both of `school_name`, `email` | `200 { message, school }` | 400 empty/invalid; 409 duplicate email |
| 5 | `POST /schools/me/password` | Change school password | School | `current_password`, `new_password` | `200 { message, token, school_id }` | 400 incorrect current password / new password under 8; rotates school session version |

### Teacher Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 12 | `GET /teachers/me` | Read current teacher profile | Teacher | None | `200 { teacher }` with school name/activity | 404 missing teacher after guard |
| 24 | `POST /teachers` | Create teacher | School | Names, `email`, `password` | `201 { message }` | 400 invalid; 409 duplicate email per school; teacher response **does not include new ID** |
| 25 | `GET /teachers` | List school teachers | School | None | `200 { teachers: [...] }` | School-only, safe fields (no hash) |
| 26 | `GET /teachers/:teacher_id` | Read school teacher | School | Path `teacher_id` | `200 { teacher }` | 404 foreign/missing |
| 27 | `PATCH /teachers/:teacher_id` | Update teacher profile | School | One or more of names/email | `200 { teacher }` | 400 no supported fields; 409 duplicate email; password update **not** supported |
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
| 32 | `PATCH /classrooms/:classroom_id` | Update classroom | School | Class fields; optional `teacher_id` or null | `200 { classroom }` | 400 invalid/no fields/inactive teacher; 404 missing; 409 duplicate |
| 33 | `DELETE /classrooms/:classroom_id` | Delete classroom | School | Path `classroom_id` | `200 { message }` | 404 missing; 409 related records prevent deletion |
| 34 | `GET /classrooms/:classroom_id/students` | List classroom students | School | Path `classroom_id` | `200 { students: [...] }` | 404 foreign/missing class |

Structured classroom creation example:

    {
      "grade_name": "Class 7",
      "section_name": "A",
      "teacher_id": 205
    }

The server derives a legacy-compatible `class_name` such as `Class 7 - A`. A classroom can be left unassigned by omitting `teacher_id` on creation or sending `teacher_id: null` on update.

### Student Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 16 | `GET /teacher/students` | List assigned teacher students | Teacher | None | `200 { students: [...] }` with class labels | Assigned-class students only |
| 17 | `GET /teacher/students/:student_id` | Read assigned teacher student | Teacher | Path `student_id` | `200 { student }` with `parent_contacts[]` | 404 unassigned; contacts require verified link, active school membership & parent account (but not OTP verification) |
| 35 | `POST /students` | Enroll student | School | `classroom_id`, `roll_number`, names, and parent fields or `parent_contact_unavailable: true` | `201 { student, parent_contact? }` | 400 invalid, 404 class, 409 duplicate roll, 503 missing migration column; full transaction |
| 36 | `GET /students` | List school students | School | None | `200 { students: [...] }` | School-wide, newest enrollment first |
| 37 | `GET /students/:student_id` | Read school student | School | Path `student_id` | `200 { student }` | 404 foreign/missing |
| 38 | `PATCH /students/:student_id` | Update student | School | Classroom/roll/name fields and/or `is_flagged` | `200 { student }` | 400 invalid; 404 student/class; 409 duplicate roll; no parent-contact edit support |
| 39 | `DELETE /students/:student_id` | Delete student | School | Path `student_id` | `200 { message }` | 404 missing; 409 related records block deletion |

Enrollment with a parent contact writes the student and related parent/link records in one transaction. The response's `parent_contact.status` may be `"pending"` even when the persisted child link is initialized as verified; treat the response label and stored link state as separate fields. With `parent_contact_unavailable: true`, no parent/link is inserted.

### Parent Management & Verification

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 42 | `GET /parents/me/students` | List parent-linked students | Parent | None | `200 { students: [...] }` with school/class labels | Visible only for verified link + active school association + verified phone |
| 43 | `GET /parents/me/pending-student-links` | List pending child links | Parent | None | `200 { student_links: [...] }` | Pending links, limited to active school associations |
| 46 | `POST /school/parents/invitations` | Invite parent to school | School | `phone_number` | `201 { invitation, parent }` | 400 malformed; invites/reuses globally identified parent; existing `declined` is not reset |
| 47 | `GET /school/parents` | List school parent associations | School | None | `200 { parents: [...] }` with association status/timestamps | Parent and association status/timestamps, current school only |
| 48 | `PATCH /school/parents/:parent_id/revoke` | Revoke school parent association | School | Path `parent_id`; JSON body required, `{}` accepted | `200 { association }` | 404 association missing; sets `revoked` and timestamp |
| 49 | `GET /parents/me/school-invitations` | List parent school invitations | Parent | None | `200 { invitations: [...] }` for pending invitations | Only status `pending` |
| 50 | `PATCH /parents/me/school-invitations/:school_id` | Accept or decline school invitation | Parent | status `active` or `declined` | `200 { association }` | 400 unsupported status; 404 no pending invitation; `active` stamps accepted time |
| 51 | `POST /parents` | Create legacy parent record | School | `phone_number` string, maximum 20 characters | `201 { parent }` | 400 missing/long; 409 duplicate phone; **does not establish school membership** |
| 52 | `GET /parents` | List school parents | School | None | `200 { parents: [...] }` | Only parents having `school_parents` row for school; status columns differ from `/school/parents` |
| 53 | `POST /students/:student_id/parents` | Link parent to student | School | `parent_id`, optional `relationship` | `201 { student_parent }` | 404 student or parent without active school association; 409 duplicate link; starts `pending` |
| 54 | `GET /students/:student_id/parents` | List student parent links | School | Path `student_id` | `200 { parents: [...] }` with link/association states | 404 foreign student; requires joined association row |
| 55 | `PATCH /parents/me/students/:student_id/accept` | Accept or decline child link | Parent | `accepted: true` or `accepted: false` | `200 { student_parent }` | 400 wrong type; 404 no pending eligible link; `false` **does not erase pending link** |
| 56 | `PATCH /students/:student_id/parents/:parent_id` | Verify or reset child link | School | status `verified` or `pending` | `200 { student_parent }` | 400 status; 404 unknown/not in active association; 409 verify before parent acceptance |

The school-association lifecycle is represented by `school_parents.status`:

```mermaid
stateDiagram-v2
    [*] --> Pending: School invitation
    Pending --> Active: Parent accepts
    Pending --> Declined: Parent declines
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
| 57 | `POST /students/:student_id/hb-tests` | Record Hb test | Teacher | `hb_level`, `test_date` | `201 { hb_test }` | 400 Hb/date, 404 unassigned student, 409 duplicate DB constraint, 400 FK/check constraint |
| 58 | `GET /students/:student_id/hb-tests` | List school student Hb tests | School | Path `student_id` | `200 { hb_tests: [...] }` | 404 foreign student |
| 59 | `GET /hb-tests/:test_id` | Read school Hb test | School | Path `test_id` | `200 { hb_test }` | 404 foreign/missing |
| 67 | `GET /hb-tests` | List school Hb tests | School | None | `200 { hb_tests: [...] }` with class/student labels | All school Hb rows; no page size |

Recording a test does not automatically flag a student or create a course. `hb_level` is a screening measurement; clinical interpretation remains outside this API.

### Tablet Courses

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 20 | `GET /teacher/students/:student_id/tablet-courses` | List assigned student tablet courses | Teacher | Path `student_id` | `200 { tablet_courses: [...] }` | 404 unassigned |
| 45 | `GET /parents/me/students/:student_id/tablet-courses` | Read parent-linked student courses | Parent | Path `student_id` | `200 { tablet_courses: [...] }` | Same 404 conditions as Hb read |
| 60 | `POST /students/:student_id/tablet-courses` | Create tablet course | Teacher | `test_id`, `start_date`, `end_date` | `201 { tablet_course }` | 400 invalid dates/test, 404 unassigned student, 409 same student/test course |
| 61 | `GET /students/:student_id/tablet-courses` | List student tablet courses | School/Teacher | Path `student_id` | `200 { tablet_courses: [...] }` | 404 unassigned student for teacher; explicit per-role session/activity checks |
| 62 | `GET /tablet-courses/:course_id` | Read tablet course | School/Teacher | Path `course_id` | `200 { tablet_course }` | 404 if other school; **teacher only checked for school, not classroom assignment** |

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
| 63 | `POST /tablet-courses/:course_id/tablet-doses` | Schedule tablet doses | Teacher | `{ "scheduled_dates": ["YYYY-MM-DD", ...] }` | `201 { tablet_doses: [...] }` | 400 invalid/duplicate/outside-range; 404 unassigned course; 409 existing date; transactional batch |
| 64 | `GET /tablet-courses/:course_id/tablet-doses` | List course doses | School/Teacher | Path `course_id` | `200 { tablet_doses: [...] }` | 404 other school; **teacher classroom assignment omitted** |
| 65 | `GET /students/:student_id/tablet-doses` | List student doses | School/Teacher/Parent | Path `student_id` | `200 { tablet_doses: [...] }` | 404 foreign student/unverified parent; **teacher classroom assignment and activity checks omitted**; parent account status check omitted |
| 66 | `PATCH /tablet-doses/:dose_id` | Mark dose taken | Parent | Exactly `{ "status": "taken" }` | `200 { tablet_dose }` | 400 other payload/repeat; 404 unlinked; **school association not checked** on write |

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
| 68 | `GET /school/tablet-courses` | List school tablet course overview | School | None | `200 { tablet_courses: [...] }` with student, class, Hb and dose-count fields | Derived `missed`/`upcoming` by `CURRENT_DATE` |
| 69 | `GET /school/reports` | Read school health report | School | None | `200 { summary, classrooms, follow_up_queue }` | Multiple aggregate queries; no params; definitions in §6.5 |

## Response Objects

Success wrappers are route-specific. The following fields are the normal resource shapes; joined reads add context and some endpoints intentionally omit fields.

| Resource | Normal fields | Route-specific additions or differences |
| --- | --- | --- |
| `school` | `school_id`, `school_name`, `email`, `created_at` | Password hash is never returned |
| `teacher` | `teacher_id`, names, `email`, `is_active`, `created_at` | `/teachers/me` adds school context; login's nested teacher uses a different subset |
| `classroom` | `classroom_id`, `class_name`, `grade_name`, `section_name`, `teacher_id`, `created_at` | Create adds `school_id`; teacher reads add `student_count` and school context but can omit `teacher_id` |
| `student` | `student_id`, `classroom_id`, `roll_number`, names, `is_flagged`, usually `created_at` | Joined lists add class labels; teacher detail adds `parent_contacts[]`; some updates omit `parent_contact_unavailable` |
| `parent` | `parent_id`, `phone_number`, `phone_verified_at`, `status`, `created_at` | Association lists add association status/dates; link lists add link and approval fields |
| `student_parent` | `student_id`, `parent_id`, `relationship`, `status`, `created_at` | Approval endpoints add timestamps; school lists may call `status` `link_status` |
| `hb_test` | `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by`, `created_at` | All-tests reads add student, roll and classroom fields |
| `tablet_course` | `course_id`, `student_id`, `test_id`, dates, `created_at` | School overview adds student, class, Hb and dose-count fields |
| `tablet_dose` | `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | Teacher reads can add course range and student/class context |

Do not infer a universal wrapper or field set from one route. In particular, `POST /teachers` returns no teacher ID, teacher and school classroom shapes differ, and response labels can differ from persisted association state.

## Reporting & Aggregation

### `GET /school/tablet-courses`

The response is shaped as follows; values are synthetic:

    {
      "tablet_courses": [
        {
          "course_id": 701,
          "student_id": 301,
          "test_id": 501,
          "start_date": "2026-11-23",
          "end_date": "2026-12-21",
          "created_at": "2026-11-20T10:00:00.000Z",
          "first_name": "Riya",
          "last_name": "Patel",
          "roll_number": 12,
          "is_flagged": false,
          "classroom_id": 7,
          "class_name": "Class 7 - A",
          "grade_name": "Class 7",
          "section_name": "A",
          "hb_level": 10.5,
          "test_date": "2026-11-20",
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

The response has three top-level keys:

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
          "latest_hb_level": 10.5,
          "latest_hb_date": "2026-11-20"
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

The school dashboard's distinct screened-student count is derived from Hb rows in another read; `/school/reports` intentionally returns `total_hb_tests`, not `screened_students`.

## Known Limitations

> These are source-reviewed implementation observations, not reproduced runtime incidents. They should not be presented as proof of exploitation, and they are distinct from intentional role restrictions.
>
> **Intentional role restrictions**
>
> - `POST /teacher/tablet-doses/:dose_id/take` returns **409** without mutation because the schema attributes `tablet_doses.reported_by` to parents. Document teacher dose reporting as unavailable, not as a successful endpoint.
> - There is no teacher password-change endpoint in the current API. Teacher creation accepts any nonempty password, while school password flows require eight characters; frontend validation is not a backend invariant.
>
> **Implementation limitations and source-reviewed concerns**
>
> - Shared teacher reads for a course, course doses and student doses use weaker assignment checks than dedicated teacher routes. Some branches also omit the teacher activity check; shared parent dose reads omit the normal parent-account activity check. These are least-privilege concerns requiring targeted testing, not confirmed runtime incidents.
> - `PATCH /tablet-doses/:dose_id` checks parent identity, phone verification and the child link but does not recheck active `school_parents` membership. A revoked association may therefore have a different read/write result until this path is fixed.
> - Student enrollment can persist an already verified child link and active school association while returning `parent_contact.status: "pending"`. Treat the response inconsistency as a contract limitation.
> - Parent invitation and child-link lifecycle states are incomplete: declined school invitations are not reopened by the invitation upsert, `accepted:false` leaves a child link pending, and there is no distinct declined/rejected `student_parents` state.
> - The invitation transaction uses pool-level `BEGIN`/`COMMIT` calls rather than a pinned client. Course creation and dose scheduling are separate HTTP transactions, so a course can persist without a complete schedule if the second operation fails.
> - Dose reporting records `taken_at = now()` and the parent ID only. Future dates are accepted, there is no reverse/skip/correction endpoint, and the timestamp does not prove ingestion.
> - Legacy `POST /parents` creates a global parent without a `school_parents` row and uses weaker phone validation. Prefer invitation/enrollment paths for new integrations.
> - Parent OTP storage, OTP cooldowns and IP rate limits are process-local. Restart loses them and multiple API instances do not share them; remote-address handling depends on deployment proxy configuration.
> - Collections and reports have no server pagination, query filtering or formal OpenAPI/JSON Schema. Large school datasets can become expensive and the contract must be maintained manually.
> - Report SQL uses `CURRENT_DATE`, while some frontend views use device-local dates; missed/upcoming counts can differ at timezone boundaries.
> - Live parent SMS delivery is currently unavailable. The source includes provider/development adapters, but actual SMS delivery is not established in the documented deployment.
> - School password recovery is implemented with Resend and local development-code support, but actual email delivery and the complete end-to-end recovery flow—including reset-cookie behavior across hosting topologies—remain unverified.
>
> Historical Hb rows retain their original `recorded_by` teacher even if classroom assignment later changes; current teacher record-browser views use current assignment rather than historical authorship alone. Keep all examples and integration fixtures synthetic, especially phone numbers and health data.
