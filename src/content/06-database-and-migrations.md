# Database & Migrations

This page is the technical reference for Anemia Tracker's PostgreSQL database: the source schema, 11 application tables, relationships, constraints, migrations, persisted records and derived report values.

## Database Overview

The backend connects to **PostgreSQL** through Node's `pg` connection pool, configured with `DATABASE_URL`. The database is initialized from the checked-in [base schema](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql), followed by five numbered SQL migrations. The base dump was produced by PostgreSQL 14.24; that is source provenance, not a compatibility guarantee for every PostgreSQL version.

The base schema defines nine tables. Migrations 002 and 003 add two more tables, producing **11 application tables** after a clean, successful installation. The other migrations add columns or indexes. The API does not apply migrations automatically at startup; the required setup procedure is documented in [Installation & Local Setup](./installation.md).

The base dump contains `psql` meta-commands such as `\restrict` and `\unrestrict`, so it should be executed with a suitable `psql` client rather than treated as portable raw SQL for arbitrary database viewers. The frontend never connects directly to PostgreSQL; the Express API owns database access.

## Table Overview

| Table | Added by | Primary key | Purpose |
| --- | --- | --- | --- |
| `schools` | Base | `school_id` | School identity, admin email and bcrypt password hash |
| `teachers` | Base | `teacher_id` | Teachers belonging to schools, login credentials and activity status |
| `classrooms` | Base | `classroom_id` | School-owned classes, sections and optional teacher assignment |
| `students` | Base | `student_id` | Student enrollment, roll number, classroom and follow-up flag |
| `parents` | Base | `parent_id` | Shared parent phone identity, verification state and account status |
| `student_parents` | Base | (`student_id`, `parent_id`) | Parent-to-student link and approval state |
| `school_parents` | Migration 002 | (`school_id`, `parent_id`) | Parent's membership and invitation state for a school |
| `hb_tests` | Base | `test_id` | Hemoglobin measurement, date and recording teacher |
| `tablet_courses` | Base | `course_id` | Date-bounded supplementation course linked to an Hb test |
| `tablet_doses` | Base | `dose_id` | Scheduled doses and parent-reported taken state |
| `school_password_reset_challenges` | Migration 003 | `challenge_id` (`BIGSERIAL`) | School password-recovery code, attempts and reset authorization state |

The model is multi-school: schools own teachers and classrooms, classrooms contain students, and a parent identity can be associated with multiple schools and students. Database row-level authorization is not represented by PostgreSQL policies; API-level access rules are documented separately in [Authentication & Authorization](./01-authentication-and-role-selection.md).

## Entity Relationships

### School and class hierarchy

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    SCHOOLS ||--o{ TEACHERS : employs
    SCHOOLS ||--o{ CLASSROOMS : has
    SCHOOLS ||--o{ SCHOOL_PASSWORD_RESET_CHALLENGES : issues
    TEACHERS o|--o{ CLASSROOMS : assigned
    CLASSROOMS ||--o{ STUDENTS : enrolls
```

- A classroom belongs to one school and may have zero or one primary assigned teacher (`classrooms.teacher_id` is nullable).
- A teacher belongs to one school and can be assigned to multiple classrooms.
- The composite foreign key on `classrooms(teacher_id, school_id)` references `teachers(teacher_id, school_id)`, preventing a classroom from assigning a teacher from another school.
- A student belongs to one classroom at a time. The API can move a student between classrooms in the same school.
- Each password-reset challenge references one school through `school_id`. A school can have multiple challenge rows over time, including consumed and expired rows.

### Screening and supplementation records

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    STUDENTS ||--o{ HB_TESTS : has
    TEACHERS ||--o{ HB_TESTS : recorded_by
    HB_TESTS ||--o{ TABLET_COURSES : reference
    STUDENTS ||--o{ TABLET_COURSES : receives
    TABLET_COURSES ||--o{ TABLET_DOSES : schedules
```

`tablet_courses` stores both `student_id` and `test_id`. The API requires the Hb test to belong to the same student, but the schema has two independent foreign keys rather than a composite constraint that proves that relationship.

### Parent authorization and dose attribution

```mermaid
---
config:
  themeCSS: ".nodeLabel { font-size: 17px !important; font-weight: 700 !important; }"
---
erDiagram
    SCHOOLS ||--o{ SCHOOL_PARENTS : invites
    PARENTS ||--o{ SCHOOL_PARENTS : belongs
    STUDENTS ||--o{ STUDENT_PARENTS : linked
    PARENTS ||--o{ STUDENT_PARENTS : guardian
    PARENTS o|--o{ TABLET_DOSES : reported_by
```

`school_parents` and `student_parents` are separate relationship layers. A school membership does not by itself identify an individual child, and a child link does not by itself establish current school membership. `tablet_doses.reported_by` references a parent only, so the current schema cannot attribute a dose report to a teacher.

## Database Schema

The following definitions combine the base schema with the columns and indexes added by migrations. `Nullable` means SQL `NULL` is allowed; sequence-generated integer IDs use PostgreSQL-owned sequences.

### `schools`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `school_id` | `integer` | NOT NULL; primary key; sequence-generated | Stable school identifier |
| `school_name` | `varchar(100)` | NOT NULL | School display name |
| `email` | `varchar(255)` | NOT NULL; unique | Admin login and recovery email |
| `password_hash` | `varchar(255)` | NOT NULL | Bcrypt password hash, never plaintext |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Creation time |
| `session_version` | `integer` | NOT NULL; default `0` (Migration 003) | Invalidates earlier school JWTs on supported password changes/resets |

Constraints and behavior: primary key `school_id`; unique `email`. Email trimming and lowercasing are API rules, not a case-insensitive database constraint.

### `teachers`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `teacher_id` | `integer` | NOT NULL; primary key; sequence-generated | Teacher identifier |
| `school_id` | `integer` | NOT NULL; FK → `schools.school_id` | Employer school |
| `first_name` | `varchar(50)` | NOT NULL | Given name |
| `last_name` | `varchar(50)` | NOT NULL | Surname |
| `email` | `varchar(255)` | NOT NULL | Teacher login identity |
| `password_hash` | `varchar(255)` | NOT NULL | Bcrypt password hash |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Creation time |
| `is_active` | `boolean` | NOT NULL; default `TRUE` (Migration 001) | Login and protected-route activity gate |

Constraints and behavior: unique (`school_id`, `email`) permits the same email in different schools; unique (`teacher_id`, `school_id`) supports the classroom composite foreign key. Active status is checked by the API, not by foreign keys.

### `classrooms`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `classroom_id` | `integer` | NOT NULL; primary key; sequence-generated | Classroom identifier |
| `school_id` | `integer` | NOT NULL; FK → `schools.school_id` | School owner |
| `teacher_id` | `integer` | Nullable; part of composite FK with `school_id` | Optional primary teacher |
| `class_name` | `varchar(50)` | NOT NULL | Human-readable class name |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Creation time |
| `grade_name` | `text` | Nullable (Migration 005) | Structured grade, such as `Class 7` |
| `section_name` | `text` | Nullable (Migration 005) | Structured section, such as `A` |

Constraints and behavior: unique (`school_id`, `class_name`); composite FK (`teacher_id`, `school_id`) → `teachers(teacher_id, school_id)`; Migration 005 adds a partial unique index on (`school_id`, `grade_name`, `section_name`) only when both structured fields are non-null. Legacy null grade/section values remain valid.

### `students`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `student_id` | `integer` | NOT NULL; primary key; sequence-generated | Student identifier |
| `classroom_id` | `integer` | NOT NULL; FK → `classrooms.classroom_id` | Current classroom and indirect school ownership |
| `roll_number` | `integer` | NOT NULL; `CHECK (roll_number > 0)` | Roll number within classroom |
| `first_name` | `varchar(50)` | NOT NULL | Given name |
| `last_name` | `varchar(50)` | NOT NULL | Surname |
| `is_flagged` | `boolean` | NOT NULL; default `FALSE` | Manual school follow-up flag |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Enrollment time |
| `parent_contact_unavailable` | `boolean` | NOT NULL; default `FALSE` (Migration 004) | Indicates that a parent contact cannot be supplied |

Constraint: unique (`classroom_id`, `roll_number`). Roll numbers can repeat in different classrooms; names are not identity or authorization keys.

### `parents`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `parent_id` | `integer` | NOT NULL; primary key; sequence-generated | Shared parent identifier |
| `phone_number` | `varchar(20)` | NOT NULL; unique | OTP login identity |
| `expo_push_token` | `text` | Nullable; unique | Reserved push-token field with no current registration or delivery flow |
| `phone_verified_at` | `timestamp without time zone` | Nullable | First successful OTP verification time |
| `status` | `varchar(20)` | NOT NULL; default `active`; CHECK `active` or `inactive` | Parent account status |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Account creation time |

PostgreSQL permits multiple `NULL` values in the unique `expo_push_token` column. The schema supports an `inactive` parent status, but the portals manage school-specific revocation through `school_parents` and expose no global parent-deactivation action. Indian phone normalization and validation are API rules. The database enforces the phone column's type, length and raw-string uniqueness.

### `student_parents`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `student_id` | `integer` | NOT NULL; part of composite PK; FK → `students.student_id` | Linked child |
| `parent_id` | `integer` | NOT NULL; part of composite PK; FK → `parents.parent_id` | Linked guardian |
| `relationship` | `varchar(30)` | Nullable | Relationship description |
| `status` | `varchar(20)` | NOT NULL; default `pending`; CHECK `pending` or `verified` | Child-link state |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Link creation time |
| `parent_accepted_at` | `timestamp without time zone` | Nullable (Migration 002) | Parent confirmation time |
| `school_confirmed_at` | `timestamp without time zone` | Nullable (Migration 002) | School confirmation time |

The composite primary key (`student_id`, `parent_id`) prevents duplicate pairs. The database does not require a verified row to have both timestamps or an active school association.

### `school_parents`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `school_id` | `integer` | NOT NULL; part of composite PK; FK → `schools.school_id` | School membership |
| `parent_id` | `integer` | NOT NULL; part of composite PK; FK → `parents.parent_id` | Parent identity |
| `status` | `varchar(20)` | NOT NULL; default `pending`; CHECK `pending`, `active`, `declined` or `revoked` | School-association state |
| `invited_at` | `timestamp without time zone` | NOT NULL; default `now()` | Invitation creation time |
| `accepted_at` | `timestamp without time zone` | Nullable | Association acceptance time |
| `revoked_at` | `timestamp without time zone` | Nullable | Revocation time |

Migration 002 uses the composite primary key (`school_id`, `parent_id`) and backfills active associations for existing verified child links. Status transitions are application behavior; the CHECK only limits the allowed values.

### `hb_tests`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `test_id` | `integer` | NOT NULL; primary key; sequence-generated | Hb record identifier |
| `student_id` | `integer` | NOT NULL; FK → `students.student_id` | Tested student |
| `test_date` | `date` | NOT NULL | Measurement date |
| `hb_level` | `numeric(4,1)` | NOT NULL; CHECK `2.0 <= hb_level <= 25.0` | Hb measurement in `g/dL` |
| `recorded_by` | `integer` | NOT NULL; FK → `teachers.teacher_id` | Recording teacher |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Insert time |

There is no unique (`student_id`, `test_date`) constraint, so a student can have multiple readings on one date. The table stores measurements, not a clinical diagnosis or treatment recommendation.

### `tablet_courses`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `course_id` | `integer` | NOT NULL; primary key; sequence-generated | Course identifier |
| `student_id` | `integer` | NOT NULL; FK → `students.student_id` | Course recipient |
| `test_id` | `integer` | NOT NULL; FK → `hb_tests.test_id` | Reference Hb test |
| `start_date` | `date` | NOT NULL | Course beginning |
| `end_date` | `date` | NOT NULL; CHECK `end_date >= start_date` | Course ending |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Course creation time |

Constraints: unique (`student_id`, `test_id`) and `CHECK (end_date >= start_date)`. The two foreign keys do not prove that `test_id` belongs to the same `student_id`; the API validates that relationship. Inserting a course does not automatically create dose rows.

### `tablet_doses`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `dose_id` | `integer` | NOT NULL; primary key; sequence-generated | Dose identifier |
| `course_id` | `integer` | NOT NULL; FK → `tablet_courses.course_id` | Owning course |
| `scheduled_date` | `date` | NOT NULL | Planned dose date |
| `status` | `varchar(20)` | NOT NULL; default `scheduled`; CHECK `scheduled` or `taken` | Persisted dose state |
| `taken_at` | `timestamp without time zone` | Nullable | Time reported as taken |
| `reported_by` | `integer` | Nullable; FK → `parents.parent_id` | Parent who reported the dose |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Dose-row creation time |

Constraints: unique (`course_id`, `scheduled_date`) and a paired-state CHECK:

```text
status = 'scheduled' → taken_at IS NULL AND reported_by IS NULL
status = 'taken'     → taken_at IS NOT NULL AND reported_by IS NOT NULL
```

“Overdue” and “missed” are not stored statuses. They are derived from a `scheduled` row whose date is in the past. The database does not require the scheduled date to fall within the course dates or enforce weekly spacing.

### `school_password_reset_challenges`

| Column | SQL type | Nullability / default | Meaning |
| --- | --- | --- | --- |
| `challenge_id` | `BIGSERIAL` | NOT NULL; primary key | Reset challenge identifier |
| `school_id` | `integer` | NOT NULL; FK → `schools.school_id` | School being recovered |
| `otp_hash` | `char(64)` | NOT NULL | Hashed six-digit recovery code |
| `expires_at` | `timestamp without time zone` | NOT NULL | Recovery-code expiration |
| `attempts_remaining` | `integer` | NOT NULL; default `5`; CHECK `>= 0` | Wrong-code attempts left |
| `consumed_at` | `timestamp without time zone` | Nullable | Challenge completion/invalidation time |
| `verified_at` | `timestamp without time zone` | Nullable | Code verification time |
| `reset_token_hash` | `char(64)` | Nullable | Hashed short-lived reset authorization |
| `reset_expires_at` | `timestamp without time zone` | Nullable | Reset-authorization expiration |
| `last_sent_at` | `timestamp without time zone` | NOT NULL; default `now()` | Delivery cooldown tracking |
| `created_at` | `timestamp without time zone` | NOT NULL; default `now()` | Challenge creation time |

Migration 003 adds two indexes for looking up challenges by school or expiry.

```text
school_password_reset_challenges_school_idx  (school_id, created_at DESC)
school_password_reset_challenges_expiry_idx  (expires_at)
```

Parent sign-in OTP state is process-local and is not stored in this table.

## Data Integrity & Constraints

PostgreSQL enforces the structural rules below. The table definitions above are the authoritative list of columns and table-specific constraints; this section explains how the rules divide between the database and the API without repeating a second full constraint map.

### Keys and uniqueness

- Every table has a primary key. `student_parents` and `school_parents` use composite primary keys because the relationship pair is the identity of each row.
- Foreign keys preserve references across the school/classroom/student chain, parent relationships, Hb records, courses, doses and password-reset challenges. The classroom teacher relationship is a composite FK so the assigned teacher must belong to the same school.
- Unique constraints prevent duplicate school email, school-scoped teacher email, classroom names within a school, student roll numbers within a classroom, raw parent phone numbers, duplicate student/test courses and duplicate course/date doses. The nullable push-token unique constraint allows many missing tokens.
- Migration 005 adds a partial unique index for non-null (`school_id`, `grade_name`, `section_name`) values while preserving legacy rows whose structured fields are null.

### Database-enforced rules

The database enforces required columns and defaults, primary and foreign keys, uniqueness, positive student roll numbers, Hb range and precision, course date order, allowed account/relationship statuses, non-negative reset attempts and the paired `tablet_doses` state. It does not use `ON DELETE CASCADE` in the checked-in constraints, so deleting referenced records can be blocked by dependent rows.

### API-enforced rules

The API normalizes emails and phones, checks that a course's reference Hb test belongs to the same student, validates contact availability on enrollment and checks that submitted dose dates fall within the course. The Teacher Portal generates the weekly dates. The scheduling API accepts any batch of valid, distinct dates within the course range and leaves completeness and cadence to the client. Role and link checks are covered in [Authentication & Authorization](./01-authentication-and-role-selection.md).

## Migrations

Load the base schema first, then apply all five migrations in filename order. The migration files are linked to the reviewed source revision below.

| Order | Migration | Purpose and important changes |
| --- | --- | --- |
| 0 | [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql) | Creates the nine base tables, ID sequences, defaults, primary/unique keys, foreign keys and base CHECK constraints. |
| 1 | [`001_add_teacher_active_status.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | Adds `teachers.is_active BOOLEAN NOT NULL DEFAULT TRUE`; existing and new teachers are active unless the API changes the flag. |
| 2 | [`002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/002_school_parent_associations.sql) | Creates `school_parents`, adds two nullable approval timestamps to `student_parents`, backfills active school associations for existing verified links and fills approval timestamps with `COALESCE`. |
| 3 | [`003_school_password_reset.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/003_school_password_reset.sql) | Adds `schools.session_version`, creates persistent school reset challenges and adds two lookup indexes. |
| 4 | [`004_student_parent_contact_availability.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/004_student_parent_contact_availability.sql) | Adds `students.parent_contact_unavailable BOOLEAN NOT NULL DEFAULT FALSE`; it represents an enrollment choice but does not enforce parent-link absence. |
| 5 | [`005_classroom_grade_sections.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/005_classroom_grade_sections.sql) | Adds nullable `classrooms.grade_name` and `section_name`, then adds a partial unique index for non-null structured values. Existing legacy classes remain nullable. |

Migration 002 is data-bearing: pending child links are not given approval timestamps, while existing verified links are treated as accepted at their original creation time. Migration 005 does not populate structured grade/section values for legacy classrooms. The scripts use guards such as `IF NOT EXISTS`, but those guards do not prove that an existing column, index or prior backfill has the intended semantics.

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
