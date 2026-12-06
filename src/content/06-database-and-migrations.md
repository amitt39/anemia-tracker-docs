# Database & Migrations

This page is the technical reference for Anemia Tracker's PostgreSQL database: the source schema, 11 application tables, relationships, constraints, migrations, persisted records and derived report values.

## Pages in this section

- [Database Schema](/database/schema)
- [Entity Relationships](/database/relationships)
- [Migrations](/database/migrations)

## Database Overview

The backend connects to **PostgreSQL** through Node's `pg` connection pool, configured with `DATABASE_URL`. The database is initialized from the checked-in [base schema](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql), followed by five numbered SQL migrations. The base dump was produced by PostgreSQL 14.24; that is source provenance, not a compatibility guarantee for every PostgreSQL version.

The base schema defines nine tables. Migrations 002 and 003 add two more tables, producing **11 application tables** after a clean, successful installation. The other migrations add columns or indexes. The API does not apply migrations automatically at startup; the required setup procedure is documented in [Installation & Local Setup](./installation.md).

The base dump contains `psql` meta-commands such as `\restrict` and `\unrestrict`, so it should be executed with a suitable `psql` client rather than treated as portable raw SQL for arbitrary database viewers. The frontend never connects directly to PostgreSQL; the Express API owns database access.

## Data Persistence & Derived Metrics

### Application operations and stored records

| Operation | Database effect |
| --- | --- |
| School registration | Inserts `schools` with a bcrypt hash and default `session_version = 0`. |
| Teacher creation or status change | Inserts or updates `teachers`; activity is stored in `is_active`. |
| Classroom creation or assignment | Inserts or updates `classrooms`; assignment uses the optional teacher and school columns. |
| Student enrollment | Inserts `students`; may also insert or update `parents`, `school_parents` and `student_parents` depending on contact and link state. |
| Parent invitation and confirmation | An invitation inserts or updates school membership. Child linking and confirmation update `student_parents` separately. |
| Hb recording | Inserts one `hb_tests` row; repeated tests on the same date are allowed. |
| Course creation | Inserts one `tablet_courses` row linked to a student and Hb test; it does not create doses automatically. |
| Dose scheduling | A separate API request inserts the supplied `tablet_doses` rows in `scheduled` state, subject to unique course/date and paired-state constraints. |
| Parent dose report | Updates a dose to `taken` and sets `taken_at` and `reported_by` to the reporting parent. |
| Follow-up flag | Updates `students.is_flagged`; no Hb threshold automatically changes it. |
| School password recovery | Persists a reset challenge; completion updates the school hash, increments `session_version` and consumes the challenge. |
| School reports | Read-only joins and aggregations over students, Hb tests, courses and doses; report metrics are not stored as separate columns. |

### Derived metrics and statuses

| Metric or status | Stored inputs | Derivation |
| --- | --- | --- |
| Total students | `students` joined through `classrooms` | Count students in the school’s classrooms |
| Total Hb tests | `hb_tests` joined through students/classrooms | Count Hb rows, not distinct students |
| Screened students | `hb_tests.student_id` | Count distinct students with at least one test |
| Active/completed course | `tablet_courses.end_date` | Active when `end_date >= CURRENT_DATE`; completed when earlier |
| Taken doses | `tablet_doses.status` | Count rows with `status = 'taken'` |
| Missed/overdue doses | `status`, `scheduled_date` | Count `scheduled` rows whose date is before the comparison date |
| Upcoming doses | `status`, `scheduled_date` | Count `scheduled` rows today or later |
| Adherence rate | Taken and overdue counts | `round(100 * taken / (taken + missed))`; null when the denominator is zero |
| Follow-up queue | `students.is_flagged`, dose dates/status | Student is flagged **or** has an overdue scheduled dose |
| Parent due/overdue/scheduled labels | Dose status/date | Parent UI uses the device’s local calendar date; report SQL uses database `CURRENT_DATE` |

An overdue scheduled dose can later become taken. The database stores individual dates and has no schedule rule or missed-event timestamp.

## Important Notes

> - The 11-table count and definitions describe the checked-in base schema plus migrations 001–005 after a clean, successful installation; no deployed database was inspected for drift or applied-migration history.
> - Parent sign-in OTP hashes, attempt counters and cooldowns are process-local; only school password-recovery challenges are persisted by this schema.
> - This schema stores measurements, flags, course dates and dose states. It does not store a clinical diagnosis, anemia category, treatment recommendation or medication formula.
> - For local initialization and environment configuration, use [Installation & Local Setup](./installation.md). For endpoint behavior and authorization, use the [Backend API Reference](./07-full-backend-api-reference.md) and [Authentication & Authorization](./01-authentication-and-role-selection.md).

## Known Limitations

> - There is no migration runner or applied-version ledger. The API does not apply migrations at startup, so filename order and table inspection cannot by themselves prove the deployed schema version.
> - `tablet_doses.reported_by` has a foreign key to `parents` only. Teacher dose actions cannot be attributed in the current schema without changing the model; this is an intentional structural boundary with a product limitation.
> - `student_parents.status` supports only `pending` and `verified`. There is no durable `declined` state, and the current decline behavior can leave a link pending rather than recording a separate rejection.
> - Cross-record integrity depends on application validation, including same-student Hb/course references, enrollment contact availability and the relationship between approval timestamps and link status. PostgreSQL also leaves course-date bounds to the API and weekly cadence to the frontend.
> - There is no database audit history for flag changes, Hb edits, dose corrections or enrollment transitions, and no scheduled purge for expired password-reset challenge rows.
> - No persisted `missed` dose status exists; missed reporting is date-derived and can change when a previously scheduled row is later marked taken.
> - The checked-in foreign keys do not define cascading deletion or an archive model, so referenced records can block deletion and historical rows require an explicit retention policy.
