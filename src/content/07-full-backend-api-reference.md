# Backend API Reference

This is the developer-facing reference for the Express API. It documents the current source contract, including authentication guards, request shapes, success responses, relevant errors, intentional role restrictions and source-reviewed limitations. It is not an OpenAPI schema and does not claim that any endpoint has been verified against a running service.

## Pages in this section

- [Authentication APIs](/api/authentication)
- [School Management APIs](/api/school-management)
- [Teacher APIs](/api/teacher)
- [Parent APIs](/api/parent)
- [Hb & Supplementation APIs](/api/hb-supplementation)
- [Reporting APIs](/api/reporting)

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

The catalog contains all 69 source-declared routes. `Auth` uses the guard names from [Authentication](/api/authentication#authentication), including the checks listed for shared reads. Invalid path IDs and missing JSON on routes requiring a body return **400**. Protected routes can return **401**, and unhandled errors return **500**. The rows list additional route-specific behavior.

### Endpoint groups

- [Authentication APIs](/api/authentication)
- [School Management APIs](/api/school-management)
- [Teacher APIs](/api/teacher)
- [Parent APIs](/api/parent)
- [Hb & Supplementation APIs](/api/hb-supplementation)
- [Reporting APIs](/api/reporting)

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

## Known Limitations

> These findings come from source review. Live service behavior was outside the verification scope.
>
> **Intentional role restrictions**
>
> - `POST /teacher/tablet-doses/:dose_id/take` intentionally returns **409** for an assigned dose without changing state. The schema attributes reports to parents.
>
> **Implementation limitations and source-reviewed concerns**
>
> - The shared reads and Parent dose write use different authorization checks from dedicated resource reads. The effects of the documented omissions need runtime verification. See [Shared authorization checks](/api/authentication#shared-authorization-checks).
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
