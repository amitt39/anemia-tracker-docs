# Module 7 — Complete Backend and API Reference

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned revision:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302)  
> **Reviewed:** 30 November 2026  
> **Status:** Source-documented, **not** claimed live-integrated or production-certified.  
> **Primary source:** [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/index.js) (all route declarations and handlers checked).  
> **Audience:** Full-stack developers, API integrators, maintainers, testers, project evaluators.  
> **Previous chapters:** [01 Authentication](./01-authentication-and-role-selection.md) · [02 School Admin](./02-school-admin-portal.md) · [03 Teacher](./03-teacher-portal.md) · [04 Parent](./04-parent-portal.md) · [05 End-to-End Workflows](./05-cross-role-end-to-end-workflows.md) · [06 Database](./06-database-and-migrations.md).

## 1. Purpose, exact inventory, and source boundary

This is the developer-facing API contract for the **currently checked-in Express implementation**, including real authorization gates and implementation limitations. It is not an OpenAPI schema, a promise that a route is invoked by the mobile app, or evidence that routes work against a running database.

The 3,415-line `index.js` declares **69 routes**: **38 GET, 19 POST, 10 PATCH, and 2 DELETE**. Each is listed **once** in the catalog in §4; shared path names with different methods are separate routes. No other route modules are imported: these handlers live in this one file. Express additionally has a catch-all 404 and centralized error middleware; those are **not** counted as routes. The implementation also imports `otp.js` and `email.js`, uses `pg`, and exports `app`/`pool` for test usage.

### What was checked / not checked

- **Checked in source:** Every route's method/path, guards, normal request fields, success body, validation and notable failure branches; middleware/startup; OTP/email adapters; package scripts; backend README; sample environment; authorization/OTP/email test inventory; relevant schema and past modules.
- **Not performed:** No live PostgreSQL queries, HTTP service startup, real OTP/email send, writes to a hosted account, device walkthrough, screenshot capture or deployment. Response examples below are **illustrative**, not actual server captures.
- **Authorization distinction:** An endpoint guarded by `authMiddleware` alone may implement a weaker or different check than `requireSchoolAuth`, `requireTeacherAuth`, or `requireParentAuth`. The catalog highlights these cases.

## 2. Runtime, transport, and common contract

| Property | Checked-in behavior |
| --- | --- |
| Platform | Node.js, CommonJS, Express **5**, `pg` PostgreSQL pool |
| Start | `npm start` → `node index.js`; binds `0.0.0.0:${PORT || 3000}` after DB probe |
| Server root | No global `/api` prefix; paths below are rooted at the host URL |
| Request/response | JSON; `express.json()` parser; `Content-Type: application/json` for JSON writes |
| Authentication | `Authorization: Bearer <JWT>` on protected routes; no refresh-token endpoint |
| Token duration | School, teacher and parent JWTs are signed with `{expiresIn: '7d'}` |
| IDs | Route ID parameters must be positive decimal integers, otherwise **400** |
| Dates | Use actual `YYYY-MM-DD` strings on writes; PostgreSQL date values may serialize differently by driver/timezone and are not guaranteed to be identical display strings without client formatting |
| Timestamps | PostgreSQL time fields are returned through `pg` and then serialized as JSON; use client-side date formatting |
| Success shape | No universal wrapper: objects are usually `{school:...}`, `{students:[...]}`, etc.; mutations may return `{message:...}` |
| Failure shape | Usually `{ "message": "..." }`; school-not-registered login adds `code` |
| Lists | Return all matching rows, usually with a documented `ORDER BY`; no server pagination, search, filtering, or pagination metadata |
| CORS | `credentials: true`; `CORS_ORIGINS` comma-separated allowlist; default `http://localhost:8081`; no Origin header is accepted |
| Required config | `DATABASE_URL`, `JWT_SECRET`; additionally `CORS_ORIGINS` must be nonempty in production |
| Process | `GET /health` checks process, `GET /ready` queries database; SIGINT/SIGTERM attempt graceful shutdown, with 10-second timeout |

### 2.1 Authentication guards, precisely

| Catalog label | Source mechanism | What it verifies |
| --- | --- | --- |
| **Public** | No bearer middleware | Anyone can call; login and OTP routes may have rate limits |
| **School** | `requireSchoolAuth` | Signed token, `role=school`, positive `school_id`, existing school, matching `session_version` |
| **Teacher** | `requireTeacherAuth` | Signed token, `role=teacher`, positive IDs, teacher belongs to school, `is_active=true` |
| **Parent** | `requireParentAuth` | Signed token, `role=parent`, positive `parent_id`, parents row exists with `status=active` |
| **School/Teacher†** | `authMiddleware` + route-specific SQL | Checks signed token, allowed role, school session or teacher activity; some routes omit teacher's specific classroom assignment |
| **School/Teacher/Parent†** | `authMiddleware` + route-specific SQL | As above; parent branch verifies link/phone/school association **but skips the normal parent-account status check** |

`authMiddleware` validates JWT signature/expiration and extracts `school_id`, `teacher_id`, `parent_id` and `role` into request properties. A signed role is **not by itself** permission to touch arbitrary IDs. School endpoints normally scope via `WHERE school_id = req.school_id`. Teacher-specific reads normally require a current classroom assignment (`c.teacher_id = req.teacher_id`), with exceptions flagged in §7. Parent-specific protected reads normally require **all** of: verified child link, active `school_parents` association, and non-null `phone_verified_at`.

Teacher deactivation is enforced on each `requireTeacherAuth` request. School password change/reset increments `session_version`, invalidating earlier school JWTs. Parent tokens are not versioned. There is **no general logout/token-revocation route**; frontend logout clears local session storage.

### 2.2 Request validation, status codes, rate limits

`requireJsonBody` returns **400** if `req.body` is null/undefined; an empty `{}` is parsed and subsequently checked by the handler (unless an endpoint requires no properties). Unexpected properties are typically ignored, **except** `PATCH /tablet-doses/:dose_id`, which rejects extra properties. JSON parse errors return **400** `Invalid JSON body`.

| HTTP code | Meaning in this implementation |
| --- | --- |
| **200** | Successful read, update, login, verification or acknowledged operation |
| **201** | Created resource or link |
| **400** | Missing/invalid parameters, invalid field values, already-reported dose, failed current-password check, or some ownership preconditions |
| **401** | Missing/invalid bearer token, wrong role, inactive account, bad credentials/OTP/reset authorization |
| **404** | Missing resource, resource hidden by scoping, unknown route; school login also uses 404 with `SCHOOL_NOT_REGISTERED` |
| **409** | Unique conflict, related-data deletion restriction, confirmation precondition, or deliberately disabled teacher dose action |
| **429** | IP rate limiter, OTP request cooldown, school-reset resend cooldown |
| **503** | Database readiness failed; missing OTP/email delivery; student schema migration missing in a recognized case |
| **500** | Unhandled exception, generic `Internal server error`; the source logs error messages server-side |

In-memory rate limiting is keyed to `req.socket.remoteAddress` (no persistent/shared backing store):

| Limiter | Routes sharing the same limiter instance | Rule |
| --- | --- | --- |
| School login | `POST /schools/login` | 10 requests / 15 minutes / remote address |
| Teacher login | `POST /teachers/login` | 10 / 15 minutes / remote address |
| OTP request | `POST /parents/login/request-otp`; `POST /schools/password-reset/request` | **Shared** 5 / 15 minutes / remote address |
| OTP verify | `POST /parents/login/verify-otp`; `POST /schools/password-reset/verify` | **Shared** 10 / 5 minutes / remote address |
| Parent number cooldown | Parent OTP request only | 60 seconds between requests per normalized phone (in memory) |
| School reset cooldown | School reset request only | 60 seconds per existing school's active reset challenge (in database) |

The two OTP families share limiter budgets; e.g., school-reset requests can count against the same remote-address request budget used by parent login. This is an implementation detail worth surfacing in troubleshooting.

## 3. Field, scope, and naming conventions

| Concept | Definition / validation |
| --- | --- |
| School ID | Positive integer, provided by school JWT; teacher JWT also embeds a school ID |
| `first_name`, `last_name` | Trimmed, 1–50 characters for teacher/student creation; same maximum on their update routes |
| Teacher email | Trimmed/lowercased on create/login/update; max 255 characters, **no explicit email regex on create/update** |
| School email | Trimmed/lowercased and basic `^\S+@\S+\.\S+$` check; max 255 on registration/update |
| Password | School registration/change/reset require 8+ characters; teacher creation checks only nonempty string (UI may enforce stricter rule) |
| Class fields | Structured `grade_name`: `Class 1`…`Class 12`; `section_name`: uppercase, ≤20, allowed `A-Z`, `0-9`, space, `.`, `_`, `-`; legacy `class_name` alternative, ≤50 |
| Roll number | Positive integer; uniqueness is within one classroom |
| Parent number | Most OTP/invitation/enrollment paths normalize a valid Indian mobile to `+91` + 10 digits starting 6–9; **legacy** `POST /parents` only trims and limits length, without the same validator |
| Parent relationship | Student enrollment: `Mother`, `Father`, `Guardian`, or `Other` with 1–30 character description; legacy manual link accepts an arbitrary nonempty relationship up to 30 characters or null |
| Hb level | Numeric-coercible `2.0`–`25.0`; `hb_level` is a screening measurement, not an automatically applied anemia diagnosis |
| Course dates | Inclusive date boundaries (`end_date >= start_date`); must reference an Hb test for the same student |
| Dose dates | Nonempty unique array of valid dates, each within the stored course range; weekly cadence is generated by the **client**, not guaranteed by the API |
| Dose status | Created as `scheduled`; parent action can move to `taken`; overdue scheduled rows are **computed as missed**, not stored as status `missed` |

## 4. Exhaustive endpoint catalog (all 69 declarations)

**How to read:** `Auth` refers to §2.1. All successes are JSON. For catalog brevity, `→` denotes the **top-level response keys**, not an exact entire payload. All authenticated routes additionally can return **401** for bad/expired credentials, and all handlers may pass unexpected database errors to the **500** handler. Positive-integer `:id` checks return **400**, unless the route has no parameter. More exact schemas and examples appear in §§5–6.

### 4.1 Infrastructure and school identity — 9 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | `index.js` |
| ---: | --- | --- | --- | --- | --- | ---: |
| 1 | `GET /health` | Public | — | **200** `message` | Process only; does **not** check DB | 162 |
| 2 | `GET /ready` | Public | — | **200** `message` | **503** if DB probe fails | 169 |
| 3 | `GET /schools/me` | School | — | **200** `school` | 404 if school disappears | 300 |
| 4 | `PATCH /schools/me` | School | Any of `school_name`, `email` | **200** `message`, `school` | 400 empty/invalid; 409 duplicate email | 321 |
| 5 | `POST /schools/me/password` | School | `current_password`, `new_password` | **200** `message`, `token`, `school_id` | 400 incorrect current password / new password under 8; rotates school session version | 381 |
| 6 | `POST /schools` | Public | `school_name`, `email`, `password` | **201** `message`, `token`, `school_id` | 400 invalid/short password; 409 email exists | 436 |
| 7 | `POST /schools/login` | Public | `email`, `password` | **200** `message`, `token`, `school_id` | 404 + code `SCHOOL_NOT_REGISTERED`; 401 wrong password; 429 limiter | 507 |
| 8 | `POST /schools/password-reset/request` | Public | `email` | **200** `message`; eligible: `challenge_id`, `expires_in_seconds`, optional development `otp` | 400 bad email; 429 resend/limiter; 503 email unconfigured; generic success for unknown email | 590 |
| 9 | `POST /schools/password-reset/verify` | Public | `email`, `otp` | **200** `expires_in_seconds`, optional development `reset_token`; sets `school_reset_token` cookie | 400 malformed; 401 wrong/expired/used code; 429 limiter | 618 |

### 4.2 Remaining login and teacher-scoped reads — 12 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 10 | `POST /schools/password-reset/complete` | Public (reset credential required) | `password` (8+); optional `reset_token` body, else reset cookie | **200** `message` | 400 absent credential/short password; 401 invalid/expired reset authorization; increments session version | 638 |
| 11 | `POST /teachers/login` | Public | `email`, `password`, optional `school_id` | **200** `message`, `token`, `school_id`, `teacher_id`, `teacher` | 400 ambiguous same-email schools or invalid ID; 401 inactive/invalid; 429 limiter | 655 |
| 12 | `GET /teachers/me` | Teacher | — | **200** `teacher` including school name/activity | 404 missing teacher after guard | 748 |
| 13 | `GET /teacher/classrooms` | Teacher | — | **200** `classrooms[]` with `student_count` | Assigned classes only | 763 |
| 14 | `GET /teacher/classrooms/:classroom_id` | Teacher | Path `classroom_id` | **200** `classroom` with `student_count` | 404 foreign/unassigned class | 781 |
| 15 | `GET /teacher/classrooms/:classroom_id/students` | Teacher | Path `classroom_id` | **200** `students[]` | 404 foreign/unassigned class | 802 |
| 16 | `GET /teacher/students` | Teacher | — | **200** `students[]` with class labels | Assigned-class students only | 822 |
| 17 | `GET /teacher/students/:student_id` | Teacher | Path `student_id` | **200** `student` incl. `parent_contacts[]` | 404 unassigned; contacts require verified link, active school membership & parent account (but not OTP verification) | 839 |
| 18 | `GET /teacher/students/:student_id/hb-tests` | Teacher | Path `student_id` | **200** `hb_tests[]` | 404 unassigned | 882 |
| 19 | `GET /teacher/hb-tests` | Teacher | — | **200** `hb_tests[]` enriched with class/student names | Assigned-class history only | 902 |
| 20 | `GET /teacher/students/:student_id/tablet-courses` | Teacher | Path `student_id` | **200** `tablet_courses[]` | 404 unassigned | 921 |
| 21 | `GET /teacher/students/:student_id/tablet-doses` | Teacher | Path `student_id` | **200** `tablet_doses[]` incl. course range | 404 unassigned | 941 |

### 4.3 Teacher administration, teaching action and classrooms — 12 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 22 | `GET /teacher/tablet-doses` | Teacher | — | **200** `tablet_doses[]`, joined student/class data | Assigned-class doses only | 965 |
| 23 | `POST /teacher/tablet-doses/:dose_id/take` | Teacher | Path `dose_id`; no body used | **No successful mutation** | **404** unassigned; **409** already taken or feature unavailable due to parent-only reporter FK | 986 |
| 24 | `POST /teachers` | School | `first_name`, `last_name`, `email`, `password` | **201** `message` | 400 invalid; 409 duplicate email per school; teacher response **does not include new ID** | 1018 |
| 25 | `GET /teachers` | School | — | **200** `teachers[]` | School-only, safe fields (no hash) | 1077 |
| 26 | `GET /teachers/:teacher_id` | School | Path `teacher_id` | **200** `teacher` | 404 foreign/missing | 1094 |
| 27 | `PATCH /teachers/:teacher_id` | School | One or more of `first_name`, `last_name`, `email` | **200** `teacher` | 400 no supported fields; 409 duplicate email; password update **not** supported | 1120 |
| 28 | `PATCH /teachers/:teacher_id/status` | School | `is_active: boolean` | **200** `teacher` | 400 wrong type; 404 missing/foreign; disables active teacher's bearer access | 1184 |
| 29 | `POST /classrooms` | School | `grade_name` + `section_name` **or** legacy `class_name`; optional `teacher_id` | **201** `classroom` | 400 invalid class, teacher or inactive teacher; 409 duplicate grade/section/name | 1201 |
| 30 | `GET /classrooms` | School | — | **200** `classrooms[]` | School roster, newest first | 1273 |
| 31 | `GET /classrooms/:classroom_id` | School | Path `classroom_id` | **200** `classroom` | 404 foreign/missing | 1289 |
| 32 | `PATCH /classrooms/:classroom_id` | School | `grade_name`, `section_name`, or legacy `class_name`; optional `teacher_id` (integer or `null` to unassign) | **200** `classroom` | 400 invalid/no fields/inactive teacher; 404 missing; 409 duplicate | 1312 |
| 33 | `DELETE /classrooms/:classroom_id` | School | Path `classroom_id` | **200** `message` | 404 missing; 409 related records prevent deletion | 1422 |

### 4.4 Student administration and parent sign-in — 10 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 34 | `GET /classrooms/:classroom_id/students` | School | Path `classroom_id` | **200** `students[]` | 404 foreign/missing class | 1451 |
| 35 | `POST /students` | School | `classroom_id`, `roll_number`, `first_name`, `last_name`, **and** parent contact fields **or** `parent_contact_unavailable:true` | **201** `student`, optional `parent_contact` | 400 invalid, 404 class, 409 duplicate roll, 503 missing migration column; full transaction | 1469 |
| 36 | `GET /students` | School | — | **200** `students[]` | School-wide, newest enrollment first | 1585 |
| 37 | `GET /students/:student_id` | School | Path `student_id` | **200** `student` | 404 foreign/missing | 1601 |
| 38 | `PATCH /students/:student_id` | School | `classroom_id`, `roll_number`, `first_name`, `last_name`, and/or `is_flagged` | **200** `student` | 400 invalid; 404 student/class; 409 duplicate roll; no parent-contact edit support | 1624 |
| 39 | `DELETE /students/:student_id` | School | Path `student_id` | **200** `message` | 404 missing; 409 related records block deletion | 1738 |
| 40 | `POST /parents/login/request-otp` | Public | `phone_number` | **200** `message`, `expires_in_seconds`, optional dev `otp` | 400 bad Indian mobile; 429 limiter/cooldown; 503 provider unavailable; generic for unknown/inactive parent | 1782 |
| 41 | `POST /parents/login/verify-otp` | Public | `phone_number`, six-digit `otp` | **200** `message`, `token`, `parent_id` | 400 malformed; 401 invalid/expired/exhausted; 429 limiter; sets phone verified timestamp | 1843 |
| 42 | `GET /parents/me/students` | Parent | — | **200** `students[]` with school/class labels | Visible only for verified link + active school association + verified phone | 1933 |
| 43 | `GET /parents/me/pending-student-links` | Parent | — | **200** `student_links[]` | Pending links, limited to active school associations | 1949 |

### 4.5 Parent health reads, invitations and membership — 11 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 44 | `GET /parents/me/students/:student_id/hb-tests` | Parent | Path `student_id` | **200** `hb_tests[]` | 404 if parent lacks verified link/active school/phone check | 1959 |
| 45 | `GET /parents/me/students/:student_id/tablet-courses` | Parent | Path `student_id` | **200** `tablet_courses[]` | Same 404 conditions as Hb read | 1993 |
| 46 | `POST /school/parents/invitations` | School | `phone_number` | **201** `invitation`, `parent` | 400 malformed; invites/reuses globally identified parent; existing `declined` is not reset | 2027 |
| 47 | `GET /school/parents` | School | — | **200** `parents[]` | Parent and association status/timestamps, current school only | 2049 |
| 48 | `PATCH /school/parents/:parent_id/revoke` | School | Path `parent_id`; JSON body required (may be `{}`) | **200** `association` | 404 association missing; sets `revoked` and timestamp | 2059 |
| 49 | `GET /parents/me/school-invitations` | Parent | — | **200** `invitations[]` | Only status `pending` | 2068 |
| 50 | `PATCH /parents/me/school-invitations/:school_id` | Parent | `{ "status": "active" }` or `"declined"` | **200** `association` | 400 unsupported status; 404 no pending invitation; `active` stamps accepted time | 2075 |
| 51 | `POST /parents` | School | `phone_number` (legacy string, max 20) | **201** `parent` | 400 missing/long; 409 duplicate phone; **does not establish school membership** | 2085 |
| 52 | `GET /parents` | School | — | **200** `parents[]` | Only parents having `school_parents` row for school; status columns differ from `/school/parents` | 2119 |
| 53 | `POST /students/:student_id/parents` | School | `parent_id`, optional `relationship` | **201** `student_parent` | 404 student or parent without active school association; 409 duplicate link; starts `pending` | 2135 |
| 54 | `GET /students/:student_id/parents` | School | Path `student_id` | **200** `parents[]` including link and association states | 404 foreign student; requires joined association row | 2216 |

### 4.6 Child-link actions, Hb and course creation — 9 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 55 | `PATCH /parents/me/students/:student_id/accept` | Parent | `{ "accepted": true/false }` | **200** `student_parent` | 400 wrong type; 404 no pending eligible link; `false` **does not erase pending link** | 2249 |
| 56 | `PATCH /students/:student_id/parents/:parent_id` | School | `status: "verified"` or `"pending"` | **200** `student_parent` | 400 status; 404 unknown/not in active association; 409 verify before parent acceptance | 2259 |
| 57 | `POST /students/:student_id/hb-tests` | Teacher | `hb_level`, `test_date` | **201** `hb_test` | 400 Hb/date, 404 unassigned student, 409 duplicate DB constraint, 400 FK/check constraint | 2316 |
| 58 | `GET /students/:student_id/hb-tests` | School | Path `student_id` | **200** `hb_tests[]` | 404 foreign student | 2391 |
| 59 | `GET /hb-tests/:test_id` | School | Path `test_id` | **200** `hb_test` | 404 foreign/missing | 2426 |
| 60 | `POST /students/:student_id/tablet-courses` | Teacher | `test_id`, `start_date`, `end_date` | **201** `tablet_course` | 400 invalid dates/test, 404 unassigned student, 409 same student/test course | 2451 |
| 61 | `GET /students/:student_id/tablet-courses` | School/Teacher† | Path `student_id` | **200** `tablet_courses[]` | 404 unassigned student for teacher; explicit per-role session/activity checks | 2590 |
| 62 | `GET /tablet-courses/:course_id` | School/Teacher† | Path `course_id` | **200** `tablet_course` | 404 if other school; **teacher only checked for school, not classroom assignment** | 2669 |
| 63 | `POST /tablet-courses/:course_id/tablet-doses` | Teacher | `scheduled_dates: string[]` | **201** `tablet_doses[]` | 400 invalid/duplicate/outside-range; 404 unassigned course; 409 existing date; transactional batch | 2733 |

### 4.7 Dose records, monitoring and reporting — 6 routes

| # | Method and endpoint | Auth | Request | Success | Main errors and nuances | Line |
| ---: | --- | --- | --- | --- | --- | ---: |
| 64 | `GET /tablet-courses/:course_id/tablet-doses` | School/Teacher† | Path `course_id` | **200** `tablet_doses[]` | 404 other school; **teacher classroom assignment omitted** | 2887 |
| 65 | `GET /students/:student_id/tablet-doses` | School/Teacher/Parent† | Path `student_id` | **200** `tablet_doses[]` | 404 foreign student/unverified parent; **teacher classroom assignment and activity checks omitted**; parent account status check omitted | 2948 |
| 66 | `PATCH /tablet-doses/:dose_id` | Parent | **Exactly** `{ "status": "taken" }` | **200** `tablet_dose` | 400 other payload/repeat; 404 unlinked; **school association not checked** on write | 3050 |
| 67 | `GET /hb-tests` | School | — | **200** `hb_tests[]` with class/student labels | All school Hb rows; no page size | 3112 |
| 68 | `GET /school/tablet-courses` | School | — | **200** `tablet_courses[]` with counts and Hb/student/class | Derived `missed`/`upcoming` by `CURRENT_DATE` | 3124 |
| 69 | `GET /school/reports` | School | — | **200** `summary`, `classrooms[]`, `follow_up_queue[]` | Multiple aggregate queries; no params; definitions in §6.5 | 3167 |

**Catalog check:** 9 + 12 + 12 + 10 + 11 + 9 + 6 = **69** entries, numbered consecutively 1–69. Teacher-only route prefix `/teacher` and school-side `/teachers` are separate namespaces. The singular `/school` parent/report routes and plural `/schools` account routes are also intentionally distinct.

## 5. Request/response contract examples

These examples demonstrate field names and nesting. They contain invented IDs/names and stand-in JWTs; **never copy the sample identifiers as evidence of actual records**. Fields labeled as optional in the inventory may be absent from actual responses. A real `pg` date/timestamp representation can differ from the human-readable values below.

### 5.1 Register, log in, and authenticate the school

`POST /schools` accepts:

```json
{
  "school_name": "Example Secondary School",
  "email": "admin@example.edu",
  "password": "AnExamplePassword123!"
}
```

The success body is shaped as:

```json
{
  "message": "School account created successfully",
  "token": "<school-JWT>",
  "school_id": 101
}
```

Use that token on **School** endpoints:

```http
GET /schools/me HTTP/1.1
Authorization: Bearer <school-JWT>
```

The response is `{ "school": { "school_id", "school_name", "email", "created_at" } }`. Login uses `POST /schools/login` with `{ "email", "password" }`; it produces the same essential token and school ID but says `Login successful`. School profile edit returns the updated `school` and message. School password change returns a **replacement school token**, invalidating prior school tokens through `session_version`.

### 5.2 Password recovery — email code + reset authorization

1. `POST /schools/password-reset/request` with `{ "email": "admin@example.edu" }`.
2. For a registered school, the backend creates a **SHA-256-hashed**, five-minute six-digit challenge with five attempts. The eligible response contains `challenge_id` and `expires_in_seconds: 300`; the `otp` key is only present when nonproduction `ALLOW_DEV_OTP=true`. Unknown email produces a generic 200 message without challenge metadata.
3. `POST /schools/password-reset/verify` with `{ "email": "admin@example.edu", "otp": "123456" }`. On success, the API sets a 10-minute `school_reset_token` **HttpOnly**, **SameSite=Strict** cookie scoped to `/schools/password-reset`, adding `Secure` in production. In nonproduction, it also includes a `reset_token` in the JSON body.
4. `POST /schools/password-reset/complete` with `{ "password": "NewExamplePassword123!" }`, using the cookie, **or** providing `{ "reset_token": "<one-time-reset-token>", "password": "..." }`. It consumes the challenge and increments the school's session version. It does **not** automatically log the school in or return a new login JWT.

Important: the request rate limiter also applies to parent OTP requests (§2.2). The reset cookie's `Path` is limited to the password-reset URL family; clients using the cookie must send requests through that path with credentials/cookies appropriately handled. Production response bodies do not include the reset token. Email sending requires Resend configuration unless the explicit development OTP gate is active.

### 5.3 Teacher account, class, and student

```json
{
  "first_name": "Anita",
  "last_name": "Shah",
  "email": "teacher@example.edu",
  "password": "TeacherPass123!"
}
```

This is the **School** body's shape for `POST /teachers`. Success is only `{ "message": "Teacher created successfully" }`, so an integration needing the new numeric teacher ID must retrieve the school teacher list or use another discovery path. `POST /teachers/login` accepts the same email/password, optionally `school_id` to disambiguate accounts with the same email in different schools. It returns:

```json
{
  "message": "Login successful",
  "token": "<teacher-JWT>",
  "school_id": 101,
  "teacher_id": 205,
  "teacher": {
    "teacher_id": 205,
    "school_id": 101,
    "first_name": "Anita",
    "last_name": "Shah",
    "email": "teacher@example.edu",
    "school_name": "Example Secondary School"
  }
}
```

Class creation (`POST /classrooms`, **School**) uses, for example:

```json
{
  "grade_name": "Class 7",
  "section_name": "A",
  "teacher_id": 205
}
```

The server creates `class_name: "Class 7 - A"` and returns `{ "classroom": {...} }`. A classroom can be left unassigned by omitting `teacher_id` on creation or providing `teacher_id:null` to the **PATCH** endpoint. The class detail's school-side shape includes `classroom_id`, `class_name`, `grade_name`, `section_name`, `teacher_id`, `created_at`. The teacher-side detail additionally includes `school_id` and a computed `student_count`. Teacher ID assignments must be active and belong to the requesting school.

### 5.4 Student enrollment and parent contact alternatives

**With parent contact** (`POST /students`, **School**):

```json
{
  "classroom_id": 301,
  "roll_number": 12,
  "first_name": "Riya",
  "last_name": "Patel",
  "parent_phone": "+919876543210",
  "relationship": "Mother"
}
```

`relationship: "Other"` additionally requires a 1–30 character `relationship_description`; no description is permitted with the other three relationship options. **Without available contact**:

```json
{
  "classroom_id": 301,
  "roll_number": 12,
  "first_name": "Riya",
  "last_name": "Patel",
  "parent_contact_unavailable": true
}
```

If a parent phone was given, the backend **in one pinned PostgreSQL transaction** creates the student; upserts `parents` by normalized phone; inserts/activates `school_parents`; and creates a `student_parents` link with `status='verified'`, `parent_accepted_at=now()` and `school_confirmed_at=now()`. Yet the JSON response's optional `parent_contact.status` is literally **`"pending"`**. **Do not equate that response label to persisted child-link status.** If the `parent_contact_unavailable` branch is used, no parent/link is inserted.

Student updates can transfer a student between classes in the *same school*, potentially changing which teacher can subsequently see the record. They do not update the original parent phone/relationship through `PATCH /students/:student_id`.

### 5.5 Alternate parent invitation and approval pathway

This is **different from auto-verified contact at student creation**:

1. School calls `POST /school/parents/invitations` with `{ "phone_number": "+919876543210" }`. It creates/reuses the parent, with a school association normally initially `pending`.
2. Parent requests/verifies OTP and calls `GET /parents/me/school-invitations`. Accept via `PATCH /parents/me/school-invitations/:school_id` with `{ "status": "active" }`, or decline with `{ "status": "declined" }`.
3. School calls `POST /students/:student_id/parents` with `{ "parent_id": 410, "relationship": "Mother" }` once the parent has an **active** school association. That child link is **`pending`**.
4. Parent calls `PATCH /parents/me/students/:student_id/accept` with `{ "accepted": true }`. The parent acceptance timestamp is set, but the child link stays pending unless the school previously confirmed it.
5. School calls `PATCH /students/:student_id/parents/:parent_id` with `{ "status": "verified" }`. This requires prior parent acceptance. Parent child/Hb/course views become visible once the link is verified and the other gates hold.

The school may set an already linked student back to `pending` using the same PATCH route. The parent `accepted:false` endpoint **does not remove or mark the link declined**; its pending status remains. Likewise, re-inviting an association already marked `declined` currently leaves it declined; only `revoked` is reset to pending by the invitation upsert. Record these as limitations rather than documenting a working decline/reinvite lifecycle.

`POST /parents` is a **legacy school-protected global parent insert** with a weaker phone validator. It neither joins `school_parents` nor makes the created parent appear in `GET /parents` for that school. Prefer describing the invitation and student-enrollment paths when writing end-user documentation, while preserving `/parents` in the complete developer API reference.

### 5.6 Hb screening → tablet course → dose schedule

Teacher, for an **assigned student**, submits the Hb reading:

```json
{
  "test_date": "2026-11-20",
  "hb_level": 10.5
}
```

`POST /students/:student_id/hb-tests` returns **201** with an `hb_test` object whose fields are `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by` (teacher ID) and `created_at`. Recording a test does **not** automatically flag a student or create a treatment course.

Teacher then submits a course referencing that student's Hb test:

```json
{
  "test_id": 501,
  "start_date": "2026-11-23",
  "end_date": "2026-12-21"
}
```

`POST /students/:student_id/tablet-courses` returns **201** `{ "tablet_course": { "course_id", "student_id", "test_id", "start_date", "end_date", "created_at" } }`. The server checks assigned student ownership, Hb ownership, chronological dates, and uniqueness of the `(student_id,test_id)` pair.

Schedule the course through the **separate** `POST /tablet-courses/:course_id/tablet-doses` call:

```json
{
  "scheduled_dates": [
    "2026-11-23",
    "2026-11-30",
    "2026-12-07",
    "2026-12-14",
    "2026-12-21"
  ]
}
```

The backend verifies current teacher assignment, all date shapes/ranges, and duplicates. Successful creation returns **201** `{ "tablet_doses": [ { "dose_id", "course_id", "scheduled_date", "status", "taken_at", "reported_by" }, ... ] }`. Newly inserted doses are `scheduled` with null taken timestamp/reporter. The entire dose array is inserted on **one pinned PostgreSQL transaction**. There is **no server-side 7-day-interval validation**: a caller could request daily or irregular dates as long as they are distinct and in range.

Course creation and schedule insertion are **two different HTTP transactions**. If the second fails, the course stays stored with zero or partial previously created dose rows. Retrying course creation returns **409** for the same Hb test; a client could recover by reading the existing course and separately scheduling missing dates, but the current user flow may not expose a complete recovery affordance. Never claim the two endpoints commit atomically as a unit.

### 5.7 Parent dose reporting

For a parent who has logged in, completed phone verification, and has a `verified` link to the student, the write is:

```http
PATCH /tablet-doses/601 HTTP/1.1
Authorization: Bearer <parent-JWT>
Content-Type: application/json

{"status":"taken"}
```

The success body is `{ "tablet_dose": { "dose_id", "course_id", "scheduled_date", "status":"taken", "taken_at", "reported_by" } }`. `reported_by` is the **parent ID**. It is **one-way**: subsequent attempts return **400**; there is no API here to reverse taken, mark missed, record a teacher as reporter, or attach an actual swallowed-at timestamp. A dose dated in the future is **not rejected by the backend**. The source checks parent account active status through `requireParentAuth`, but **does not recheck active `school_parents` association in this mutation**, unlike the parent read routes; see §7.

### 5.8 Response object reference — fields by resource

| Resource | Normal returned fields | Parent/teacher/school variants |
| --- | --- | --- |
| `school` | `school_id`, `school_name`, `email`, `created_at` | No password hash returned |
| `teacher` | `teacher_id`, `first_name`, `last_name`, `email`, `is_active`, `created_at` | `/teachers/me` adds `school_id`, `school_name`; login's `teacher` also has school context but omits `is_active`/`created_at` |
| `classroom` | `classroom_id`, `class_name`, `grade_name`, `section_name`, `teacher_id`, `created_at` | Create response adds `school_id`; teacher's assigned class responses add `student_count` and school context but **omit `teacher_id`** |
| `student` | `student_id`, `classroom_id`, `roll_number`, names, `is_flagged`, usually `created_at` | Teacher/student list can have class labels, `parent_contact_unavailable`; teacher detail adds `parent_contacts[]`; school **PATCH** result omits `parent_contact_unavailable` |
| `parent` | `parent_id`, `phone_number`, `phone_verified_at`, `status`, `created_at` | School association lists add `association_status`/dates; link list adds `link_status`, relationship, parent/school approval dates |
| `student_parent` | `student_id`, `parent_id`, `relationship`, `status`, `created_at` | Approval endpoints return these fields; school list uses `link_status` alias and approval dates |
| `hb_test` | `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by`, `created_at` | School/teacher all-tests routes add student name, roll and class data |
| `tablet_course` | `course_id`, `student_id`, `test_id`, `start_date`, `end_date`, `created_at` | School course overview adds student, class, Hb and dose counts |
| `tablet_dose` | `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | Teacher assigned-student route joins course range; teacher global list also joins student/class fields |

**Keys are route-specific:** Do not assume all `student` or `classroom` resources expose the same set of properties on every endpoint. The exact selection is visible in each SQL `SELECT`/`RETURNING` list.

## 6. Read permissions, aggregation and state semantics

### 6.1 School, teacher and parent read access

| Dataset | School admin | Teacher | Parent |
| --- | --- | --- | --- |
| School identity, roster, teacher and student management | School-scoped CRUD | Teacher self-profile only | No access |
| Class/student roster | All within school | Current assigned classrooms/students | Only verified linked children; class/school labels included |
| Hb tests | School-wide/child test reads | Assigned-class test reads; can create Hb test for assigned student | Only verified child, active school association, phone verified |
| Tablet courses | All school courses and overview | Assigned-student list or shared course-ID read (weaker assignment check) | Verified child, active school association, phone verified |
| Dose schedules | All school and linked child dose views | Assigned-class views or shared endpoints (weaker assignment/activity check) | Verified child read; requires active school association on the read path |
| Mark dose `taken` | Not authorized | Intentionally returns 409; no mutation | Allowed by parent write check, which **does not require active school association** |
| Parent association management | Invite/revoke/link/confirm within school | Can see eligible contact data only on assigned student | Can accept school invitation and pending child link |

### 6.2 Parent-school versus parent-student lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: School invitation
    Pending --> Active: Parent accepts
    Pending --> Declined: Parent declines
    Active --> Revoked: School revokes
    Revoked --> Pending: School re-invites
```

The states above belong to **`school_parents.status`**, *not* `student_parents.status`. Existing `declined` associations are not reopened by the invitation upsert. Direct student enrollment with a supplied parent phone creates an **already active** school association; it bypasses the pending invitation state.

For **`student_parents`**, a manually added link starts `pending`, may accumulate parent acceptance, and is school-confirmed as `verified` only when accepted. A newly enrolled student with parent contact is initialized as already `verified`. Demoting `verified` back to `pending` is supported by School; successful decline/removal of the pending child link is not exposed as a distinct state.

### 6.3 Dose status versus derived timing

- **Stored** `status` is `scheduled` until a successful parent PATCH changes it to `taken`.
- A still-scheduled dose with `scheduled_date < CURRENT_DATE` is **missed** in SQL aggregate reports.
- A still-scheduled dose with `scheduled_date >= CURRENT_DATE` is **upcoming** in SQL aggregate reports. That includes **today**.
- There is no separate SQL update converting overdue `scheduled` rows to stored `missed`.
- The frontend also derives some date labels locally, so app/device timezone and database `CURRENT_DATE` can produce a boundary-day discrepancy.
- The API imposes no restriction against submitting `taken` before its scheduled date or after it is overdue.

### 6.4 `GET /school/tablet-courses`: school course overview

Each entry in `tablet_courses[]` contains:

| Fields | Meaning |
| --- | --- |
| `course_id`, `student_id`, `test_id`, `start_date`, `end_date`, `created_at` | Stored course identity/timing |
| `first_name`, `last_name`, `roll_number`, `is_flagged` | Student context |
| `classroom_id`, `class_name`, `grade_name`, `section_name` | Classroom context |
| `hb_level`, `test_date` | Referenced Hb test context |
| `total_doses` | Number of joined dose rows |
| `taken_doses` | Dose rows with `status='taken'` |
| `missed_doses` | Still-`scheduled` with date before database today |
| `upcoming_doses` | Still-`scheduled` with date today or later |

All count fields are cast to integers in SQL. A course with no doses has counts of zero. Nothing in the API guarantees that `total_doses` matches the number of expected weekly doses unless the client successfully submitted them.

### 6.5 `GET /school/reports`: exact aggregate contract

The successful response has three top-level keys:

```json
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
  "classrooms": [],
  "follow_up_queue": []
}
```

These numbers are invented to demonstrate nesting; the example adherence rate is `round(30/(30+6)*100) = 83`.

| Summary field | Source SQL definition |
| --- | --- |
| `total_students` | Students attached to classrooms of authenticated school |
| `flagged_students` | Students with manual `is_flagged = true` |
| `total_classrooms` | Number of school classrooms |
| `total_hb_tests` | **Total test rows**, not distinct screened students |
| `total_courses` | All school courses |
| `active_courses` | Courses whose `end_date >= CURRENT_DATE` (even if not yet started) |
| `completed_courses` | Courses with `end_date < CURRENT_DATE` (by dates, **not** verified adherence) |
| `total_doses` | All scheduled/taken dose rows |
| `taken_doses` | Stored taken doses |
| `missed_doses` | Stored scheduled doses whose date is before database today |
| `upcoming_doses` | Stored scheduled doses dated today or later |
| `adherence_rate` | `round(taken_doses / (taken_doses + missed_doses) × 100)`; `null` when denominator zero; **upcoming doses excluded** |

`classrooms[]` returns `classroom_id`, name/grade/section, `student_count`, `flagged_count`, `course_count`, `taken_doses` and `missed_doses`. Its query uses `COUNT(DISTINCT ...)` for students/flags/courses, but regular counts for dose rows; dose counts reflect joined dose records.

`follow_up_queue[]` includes students where **manual `is_flagged=true` OR at least one past-due still-scheduled dose exists**. Each entry includes student identity/name/roll, classroom context, `is_flagged`, `missed_doses`, `taken_doses`, `latest_hb_level`, `latest_hb_date`; the latest Hb is chosen by `test_date DESC, created_at DESC` and may be null. The queue sorts flagged students first, then missed-dose count descending, then surname. It is **not a medically validated diagnosis or automatically determined anemia-severity classification**.

The school dashboard's distinct-student screening count is derived from another read (`/hb-tests`) on the frontend, **not** returned as `screened_students` by `/school/reports`.

## 7. Confirmed source findings, gaps and non-goals

These are **source review observations**, not claims of exploitation or tested runtime incidents. Fixes require separate authorization; no application files were changed for this chapter.

| ID | Finding | Source evidence and consequence | Documentation/product implication |
| --- | --- | --- | --- |
| API-01 | **Shared course read is broader for teacher** | `GET /tablet-courses/:course_id` verifies school ownership and teacher active status, but not `c.teacher_id=teacher_id` (around 2669–2732) | Same-school unassigned teacher may read another class's course by ID; do not claim teacher-wide assignment isolation |
| API-02 | **Shared course-dose read is broader for teacher** | `GET /tablet-courses/:course_id/tablet-doses` uses school ID, not teacher's current class assignment (around 2887–2947) | Same-school cross-class dose visibility needs a regression test/fix |
| API-03 | **Shared student-dose read lacks assignment/activity checks** | `GET /students/:student_id/tablet-doses` teacher branch validates teacher exists in school and student belongs to school; it does **not** filter current class assignment or `is_active` (around 2948–3049) | Inactive teacher with otherwise-valid 7-day JWT may still read school students' dose data on this one endpoint |
| API-04 | **Shared parent dose read skips account activity** | Same shared endpoint's parent branch uses `authMiddleware`, verifies child link/phone and active school association, but does **not** check `parents.status='active'` (around 2948–3049) | An inactive parent with unexpired token and otherwise-valid link may still read doses; dedicated parent routes use `requireParentAuth` |
| API-05 | **Parent dose write ignores school revocation** | `PATCH /tablet-doses/:dose_id` requires active parent and verified child link/phone, but joins neither classrooms nor `school_parents` (around 3050–3111) | Parent whose association is revoked may retain dose-writing capability while losing normal child views |
| API-06 | **Teacher dose action intentionally disabled** | `POST /teacher/tablet-doses/:dose_id/take` ends in 409 without mutation; `tablet_doses.reported_by` FK targets parents (around 986–1017) | Document as unavailable, not as successful teacher reporting |
| API-07 | **Enrollment response conflicts with persisted link** | `POST /students` saves child link `verified` and active school membership, but emits `parent_contact.status='pending'` (around 1469–1584) | UI/test assertions must distinguish response label from persisted authorization |
| API-08 | **Invitation transaction is not pinned** | `POST /school/parents/invitations` runs `pool.query('BEGIN')`, multiple `pool.query(...)`, `pool.query('COMMIT')` (around 2027–2048) | `pg` pool may dispatch queries to different connections; atomicity is not guaranteed; refactor before relying on transaction safety |
| API-09 | **Declined invitation cannot simply be re-invited** | Invitation upsert resets only `revoked`, not `declined` (around 2034–2042) | Requires explicit retry/reopen policy and UI guidance |
| API-10 | **`accepted:false` does not truly decline a child link** | Child-link parent PATCH preserves `pending` and clears acceptance timestamp (around 2249–2258) | Pending card may keep reappearing; lack of distinct declined/rejected link status |
| API-11 | **Create course and doses is not atomic** | Two HTTP endpoints, separate writes and transactions (2451–2886) | Need recovery path for a course created without schedule, and safe retry reconciliation |
| API-12 | **Dose timing/report attribution limitations** | Parent PATCH allows future dates, only marks taken, records `taken_at=now`, `reported_by=parent_id` (3050–3111) | Not proof of actual ingestion time; no skip/correction mechanism |
| API-13 | **Legacy parent create lacks authorization association** | `POST /parents` creates globally, with no `school_parents` row and weak phone validation (2085–2118) | Avoid presenting it as full parent onboarding; standardize validation |
| API-14 | **Rate limits and parent OTP store are in process memory** | `createRateLimiter` and `parentOtpStore` Maps in `index.js`; cooldown Map in `otp.js` | Restart loses parent challenges/limits; multiple API instances do not share state; reverse-proxy IP handling needs review |
| API-15 | **Teacher account password contract inconsistent** | `POST /teachers` accepts nonempty password, unlike school 8+ requirement; no edit-password route in `PATCH /teachers/:id` | Frontend restrictions are not a backend invariant; document realistic password-management limitations |
| API-16 | **No API pagination or formal machine-readable schema** | All 69 handlers in `index.js` without cursor/offset/query pagination or OpenAPI file | Large school lists and reporting queries can become expensive; contract must be maintained manually |
| API-17 | **Server-side timing may differ from user device** | Report SQL uses `CURRENT_DATE`, frontend uses local date comparisons in some views | Boundary-day `missed`/`upcoming` counts need multi-timezone verification |

Additional caveat: an active teacher's class assignment can change while old Hb records retain `recorded_by`; the teacher's current record-browser lists are filtered by **current class assignment**, not solely by which historical tests they authored. All school/teacher/parent data in screenshots or examples should be synthetic, especially phone numbers and health information.

## 8. Error examples and frontend integration tips

Example validation failure:

```json
{ "message": "student_id must be a positive integer" }
```

Example wrong-role access:

```json
{ "message": "Teacher authentication required" }
```

Example ambiguous teacher account:

```json
{ "message": "Multiple schools found with this email. Please provide school_id." }
```

Example unregistered school login:

```json
{
  "code": "SCHOOL_NOT_REGISTERED",
  "message": "School not registered yet. Please register your school first."
}
```

Integration guidance when building a documentation site or second client:

1. Use **three distinct session contexts**: the same user-facing action may require school, teacher or parent JWT; don't infer access from route naming alone.
2. Read `response.ok` and parse `message` on failures; **409** can mean duplicate data, disallowed state, or a deliberately unsupported action, so handle **route-specific** cases.
3. For parent OTP login, a generic request success does not prove the number is registered; the verify step is the actual authentication decision.
4. Avoid caching parent child lists across changes to school association or child verification. A prior visible child can disappear from read endpoints after revocation.
5. Keep `YYYY-MM-DD` dates as calendar dates for schedules; avoid accidentally shifting days through UTC conversion when displaying local health workflows.
6. Use success shape defined per endpoint; do not assume every create returns a new ID. `POST /teachers` is the clearest counterexample.
7. Distinguish **stored dose status** from the **report's derived missed/upcoming buckets**.
8. Do not invent unsupported endpoints such as `/auth/refresh`, `/teacher/change-password`, `/tablet-doses/:id/missed`, `/school/reports/export` or server pagination without implementing them.

## 9. API review and regression test matrix

The repository has `npm test` combining `test/otp.test.js`, `test/email.test.js`, `test/reset-school-password.test.js` and `test/authorization.test.js`. The authorization suite contains DB-dependent cases that can be **skipped** when its test DB preconditions are unavailable. Do **not** treat `npm test` invocation alone as proof that every authorization test ran.

| Scenario | Expected behavior to verify | Source-related risk |
| --- | --- | --- |
| No token / expired / wrong role | 401 on protected school, teacher, parent endpoints | Baseline role isolation |
| Password changed or recovered | Old school bearer rejected, new token from change works | `session_version` correctness |
| Teacher deactivation | Dedicated teacher routes reject immediately | Shared student-dose endpoint may not reject |
| Teacher reads another class's course ID | Should be blocked for least-privilege design; **source currently checks only school** | API-01, API-02 |
| Teacher reads another class's student doses | Should be blocked; **source only checks school** | API-03 |
| Inactive parent with still-valid JWT | Dedicated parent child reads 401; shared dose read must be investigated | API-04 |
| Revoked parent tries direct dose PATCH | Should be blocked for consent policy; source has no school-association check | API-05 |
| Teacher tries mark taken | 409 and no dose mutation | API-06 |
| Student enrollment with parent phone | Row and parent associations reflect verified/active; response label mismatch captured | API-07 |
| Student enrollment with contact unavailable | Student created, no parent/child link, boolean flag set | Alternative branch |
| Inactive/different-school teacher assigned to classroom | Request 400 | Ownership/activity checks |
| Same classroom + duplicate roll | 409; no partial parent/student rows on failure | DB unique + transaction |
| Parent invite accepted/declined/revoked/re-invited | State transitions reflect current limitations | API-08–10 |
| Wrong or expired OTP; after five bad attempts | 401, no JWT; production OTP excluded from response | OTP correctness/privacy |
| Hb test invalid date/level/unassigned child | 400/404; no test row | Bounds and ownership |
| Same Hb test, second course | 409 and only first persisted | Course uniqueness |
| Invalid/duplicate/out-of-range schedule dates | 400; batch rollback | Pinned transaction |
| Partial course save: doses fail after course created | Course persists; recovery/duplicate behavior measured | API-11 |
| Taken dose second PATCH | 400; prior attribution retained | One-way status |
| Report no evaluated doses | `adherence_rate: null` | Avoid false 0% adherence |
| Report boundary day | `scheduled_date == CURRENT_DATE` counts upcoming | Timezone consistency |
| Unknown path and invalid JSON | 404 `Route not found`; 400 `Invalid JSON body` | Standard error shape |

Run only on an **explicitly chosen disposable test database with synthetic records**. For the DB-dependent authorization suite, inspect its `TEST_DATABASE_URL` gating and setup before executing. Never point tests or seeds at the production student database.

## 10. Environment and operational reference (API scope only)

| Variable | Why it matters |
| --- | --- |
| `NODE_ENV` | Enables production-only CORS requirement, Secure reset cookie, disables development OTP output and mock provider |
| `PORT` | Listener port, default `3000` |
| `DATABASE_URL` | PostgreSQL `Pool` connection string, validated on startup |
| `JWT_SECRET` | Signs/verifies all JWTs and salts reset/OTP hashes; required at startup |
| `CORS_ORIGINS` | Comma-separated browser origins; default localhost:8081 except production requires explicit nonempty value |
| `OTP_SMS_PROVIDER` | Parent SMS strategy; `twilio` with credentials for production, `mock` only outside production |
| `ALLOW_DEV_OTP` | Exactly `true` plus nonproduction permits returning OTP in JSON; never enable on a deployed real-data service |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Required trio for Twilio SMS delivery |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | School recovery email adapter configuration |

`npm run check` runs Node syntax checks for a subset of backend scripts; it is **not** a database or full API contract validator. `npm test` exercises the configured test scripts as described above. `npm run seed:demo` is a guarded synthetic-data helper, **not** part of normal API startup. The full local schema/migration initialization is documented in [Module 06](./06-database-and-migrations.md); exact installation and hosting steps remain for **Module 08**.

## 11. File-by-file traceability and coverage record

| File | Reviewed for this module | Why it matters |
| --- | --- | --- |
| `anemia-tracker-api/index.js` | **All 3,415 lines, in route groups** | Every declared endpoint, guards, middleware, SQL queries, error branches, startup and shutdown |
| `anemia-tracker-api/otp.js` | **Full module** | Parent phone normalization, Twilio/mock delivery, development OTP exposure, resend cooldown |
| `anemia-tracker-api/email.js` | **Full module** | Resend school password-reset email adapter and error contract |
| `anemia-tracker-api/.env.example` | **Full file** | Config names and development/production boundaries |
| `anemia-tracker-api/package.json` | **Full file** | Runtime dependencies and check/test/start scripts |
| `anemia-tracker-api/README.md` | **Full file** | Server-specific deployment, provider, seed/inventory guidance |
| `anemia-tracker-api/test/authorization.test.js` | Test-case inventory and existing cross-module evidence | School isolation, parent linking, teacher/class/Hb/course permission tests |
| `anemia-tracker-api/test/otp.test.js` | Test-case inventory and prior detailed Module 04 reading | OTP request/verify/cooldown/provider behavior |
| `anemia-tracker-api/test/email.test.js` | Test-case inventory | Password-reset mail transport behavior |
| `anemia-tracker-api/test/reset-school-password.test.js` | Test-case inventory | Maintenance reset utility guard cases |
| `anemia_tracker_schema.sql`, `anemia-tracker-api/migrations/001`–`005` | Cross-checked against completed Module 06 | FKs, unique keys, role association, reset/session, parent-contact/grade fields |
| Frontend school/teacher/parent API wrappers and route screens | Reused detailed reviews from Modules 01–05 | Distinguish backend-supported behavior from frontend-exposed actions |

**Evidence URLs:** The primary route implementation is linked at the top of this chapter. Other checked-in paths can be browsed under the pinned [API directory](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api). The numeric source lines in §4 refer to that pinned revision and become stale if code is edited. This is a **file-scoped** completion claim for the backend API contract, not a claim that every frontend file was reread for Module 07.

## 12. Publication checklist for the future documentation site

- [x] Route count and complete method/path catalog, exactly 69 entries
- [x] Shared middleware and auth guard distinctions
- [x] Request shapes and representative response keys for every route
- [x] Success statuses, validation failures and authorization failures
- [x] Role-specific scope and shared-read exceptions
- [x] School registration/login/change/reset token lifecycle
- [x] Teacher provisioning, login, classroom and student records
- [x] Parent OTP, school invitation, student-link approvals and doses
- [x] Hb tests, tablet courses, schedule batch insert, one-way dose write
- [x] School report SQL definitions and derived statuses/adherence
- [x] Confirmed source findings and regression test cases
- [x] Operational config and source-file traceability
- [ ] Reproduce endpoints in isolated integration environment with synthetic records
- [ ] Confirm error behaviors in real running server and normalize inconsistent error cases if product chooses
- [ ] Add OpenAPI/JSON Schema generated or manually maintained against tests
- [ ] Capture API screenshots or reproducible console demonstrations for website
- [ ] Review and remediate authorization gaps before claiming the system meets production privacy requirements
- [ ] Recheck this chapter after backend code changes; adjust endpoint counts and linked source lines

**Module 07 checkpoint:** The entire declared Express API is now source-documented, with 69 catalog entries, request/response examples, role checks, aggregation rules, known flaws and verification plan. **No backend implementation change, real-data API call, database write or website build was performed.** The next module—**08 Architecture, Local Setup and Deployment**—is deliberately left untouched until requested.

