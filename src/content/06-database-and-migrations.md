# Module 6 — Database Schema, Relationships and Migrations

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned revision:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302), reviewed 30 November 2026  
> **Documentation status:** Source-verified from the checked-in SQL, relevant API handlers, database utilities and tests. **No live database was inspected or modified** during this module.  
> **Audience:** Developers, database administrators, testers, deployers, project evaluators and maintainers.  
> **Related:** [01 — Authentication](./01-authentication-and-role-selection.md) · [02 — School Admin](./02-school-admin-portal.md) · [03 — Teacher](./03-teacher-portal.md) · [04 — Parent](./04-parent-portal.md) · [05 — Cross-Role Workflows](./05-cross-role-end-to-end-workflows.md).

This chapter answers **what data the project stores, exactly how tables connect, which constraints PostgreSQL enforces, what each migration adds, and where application logic supplies rules that are *not* present in the database**. It also explains how to initialize and inspect a safe development database, and records schema/seed limitations to resolve before production claims.

## 1. Database architecture and inventory

The backend uses **PostgreSQL** through Node's `pg` connection pool, configured by `DATABASE_URL`. The SQL bootstrap is a PostgreSQL `pg_dump`-style script named `anemia_tracker_schema.sql`, with **five separately numbered migrations** under `anemia-tracker-api/migrations/`.

| Artifact | What it defines | Objects |
| --- | --- | --- |
| `anemia_tracker_schema.sql` | Initial tables, sequences, defaults, primary/unique keys, foreign keys, checks | **9 base tables** and **8 explicit integer ID sequences** |
| `001_add_teacher_active_status.sql` | Teacher activity tracking | 1 new column |
| `002_school_parent_associations.sql` | Parent-school membership and child-link approval timestamps | **1 table**, 2 approval columns, backfill |
| `003_school_password_reset.sql` | School session invalidation and password-reset challenges | **1 table**, 1 school column, 2 explicit indexes; `BIGSERIAL` ID |
| `004_student_parent_contact_availability.sql` | Missing parent contact representation | 1 student column |
| `005_classroom_grade_sections.sql` | Structured grade/section naming | 2 classroom columns, 1 partial unique index |
| **Expected after all five migrations on a clean DB** | Source-derived model | **11 application tables** (9 base + 2 added) |

The checked-in base dump says it was produced from PostgreSQL **14.24**. This is provenance, **not proof that a different PostgreSQL version is or is not compatible**. The dump includes `psql` backslash meta-commands (`\restrict`, `\unrestrict`), so it should be executed with a suitable `psql` client rather than assumed to be portable raw SQL for arbitrary database viewers.

**Important source-versus-live distinction:** Eleven tables is the count expected from these checked-in files when installed cleanly and successfully. The currently deployed database's table count, applied migration history, unexpected extensions and actual data volumes were **not** inspected in this review.

## 2. Complete table directory

| Table | Added in | Primary key | Purpose | Principal owner in the app |
| --- | --- | --- | --- | --- |
| `schools` | Base | `school_id` | School identity, email and hashed admin password | School Admin |
| `teachers` | Base | `teacher_id` | Teachers belonging to schools, login credentials and status | School Admin |
| `classrooms` | Base | `classroom_id` | Classes/sections, school ownership and optional teacher assignment | School Admin |
| `students` | Base | `student_id` | Student enrollment, roll, classroom and follow-up flag | School Admin |
| `parents` | Base | `parent_id` | Globally identified parent phone, OTP verification state and account status | School Admin enrollment/invitation + Parent OTP |
| `student_parents` | Base | (`student_id`,`parent_id`) | Student-parent relationship and confirmation state | School + Parent |
| `school_parents` | Migration 002 | (`school_id`,`parent_id`) | Parent's separate membership/invitation state for each school | School + Parent |
| `hb_tests` | Base | `test_id` | Hemoglobin reading, date and recording teacher | Teacher |
| `tablet_courses` | Base | `course_id` | Date-bounded course linked to a student's Hb test | Teacher |
| `tablet_doses` | Base | `dose_id` | Scheduled dose date and parent-reported taken status | Teacher schedules; Parent reports |
| `school_password_reset_challenges` | Migration 003 | `challenge_id` (`BIGSERIAL`) | Persistent school password reset code, attempt and completion state | School authentication API |

The database is **multi-school**: schools own teachers and classrooms; students belong to classrooms; a single parent identity may be associated with more than one school and student. All three roles use this same database, with authorization usually enforced in Express queries rather than by database-level row-security policies.

## 3. Relationship diagrams

### 3.1 School and class hierarchy

```mermaid
erDiagram
    SCHOOLS ||--o{ TEACHERS : employs
    SCHOOLS ||--o{ CLASSROOMS : has
    TEACHERS o|--o{ CLASSROOMS : assigned
    CLASSROOMS ||--o{ STUDENTS : enrolls
```

- A classroom belongs to one school and may have **zero or one** primary assigned teacher (`classrooms.teacher_id` nullable).
- A teacher belongs to one school and can be assigned to multiple classrooms.
- The **composite foreign key** on `classrooms(teacher_id,school_id)` references `teachers(teacher_id,school_id)`, preventing a classroom from assigning a teacher belonging to another school.
- Students can only belong to one classroom at a time, but an admin may move them to another classroom **within the same school** through the current API.

### 3.2 Screening and supplementation records

```mermaid
erDiagram
    STUDENTS ||--o{ HB_TESTS : has
    TEACHERS ||--o{ HB_TESTS : recorded_by
    HB_TESTS ||--o{ TABLET_COURSES : reference
    STUDENTS ||--o{ TABLET_COURSES : receives
    TABLET_COURSES ||--o{ TABLET_DOSES : schedules
```

The course has both `student_id` and `test_id`. The API requires the referenced Hb test to belong to that **same student**, but the schema uses **two independent foreign keys**, not a composite constraint guaranteeing this relationship. This is one of several places where DB correctness depends on trusted API paths.

### 3.3 Parent authorization and dose attribution

```mermaid
erDiagram
    SCHOOLS ||--o{ SCHOOL_PARENTS : invites
    PARENTS ||--o{ SCHOOL_PARENTS : belongs
    STUDENTS ||--o{ STUDENT_PARENTS : linked
    PARENTS ||--o{ STUDENT_PARENTS : guardian
    PARENTS o|--o{ TABLET_DOSES : reported_by
```

`school_parents` and `student_parents` represent **different authorization layers**. A parent can be active in a school but have no verified child link, or have a verified historical child link while their school membership is revoked. `tablet_doses.reported_by` points directly to a **parent**, which explains why the existing teacher-dose-reporting endpoint refuses to change the dose.

## 4. Table-by-table data dictionary: school and classroom

The following types and nullability derive from the **base schema plus the documented migrations**, not inferred frontend form types.

### 4.1 `schools`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `school_id` | `integer` | PK, sequence-generated | Stable school identifier |
| `school_name` | `varchar(100)` | NOT NULL | School display name |
| `email` | `varchar(255)` | NOT NULL; unique | Admin login/recovery email |
| `password_hash` | `varchar(255)` | NOT NULL | bcrypt password hash, **not plaintext** |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Creation time |
| `session_version` | `integer` | NOT NULL, default `0` (M003) | Invalidate previously issued school JWTs on supported password changes/resets |

Constraints: `schools_pkey` primary key and `schools_email_key` unique. Email normalization is implemented in the API (trim/lowercase) rather than a DB `citext`/case-insensitive constraint; direct SQL writes with different letter case may behave differently.

**API interaction:** `POST /schools` inserts a school; `POST /schools/login` authenticates; school JWT includes `session_version`. The authenticated password-change route and password-reset completion increment this value. A legacy/maintenance password-reset script directly updates `password_hash` without incrementing `session_version` (§15 review finding).

### 4.2 `teachers`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `teacher_id` | `integer` | PK, sequence-generated | Teacher identifier |
| `school_id` | `integer` | NOT NULL, FK → `schools.school_id` | Employer school |
| `first_name` | `varchar(50)` | NOT NULL | Teacher's given name |
| `last_name` | `varchar(50)` | NOT NULL | Surname |
| `email` | `varchar(255)` | NOT NULL | Teacher login identity |
| `password_hash` | `varchar(255)` | NOT NULL | bcrypt hash |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Creation |
| `is_active` | `boolean` | NOT NULL, default `TRUE` (M001) | Login/protected-route activity gate |

Unique constraints: (`school_id`,`email`) and (`teacher_id`,`school_id`) in addition to PK `teacher_id`. The former means **the same email can exist in different schools**; the optional `school_id` login argument resolves ambiguity. The latter enables the classroom's composite foreign key to prove same-school assignment.

The database does **not** enforce that an assigned teacher is active, even though the API prevents assigning an inactive teacher. Admin deactivation also does not automatically remove the teacher's historical Hb rows or class assignment.

### 4.3 `classrooms`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `classroom_id` | `integer` | PK, sequence-generated | Class/section identifier |
| `school_id` | `integer` | NOT NULL, FK → `schools` | School owner |
| `teacher_id` | `integer` | **Nullable**, part of composite FK with school | Optional primary teacher |
| `class_name` | `varchar(50)` | NOT NULL | Human-readable class name, including legacy names |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Creation |
| `grade_name` | `text` | **Nullable** (M005) | Structured grade, e.g. `Class 7` |
| `section_name` | `text` | **Nullable** (M005) | Structured section, e.g. `A` |

Base unique: (`school_id`,`class_name`). M005 adds **partial unique index** on (`school_id`,`grade_name`,`section_name`) when grade and section are both non-null. Legacy rows with null grade/section are not constrained by that partial index (but still must obey the unique class name).

API validation offers grades **Class 1–12** and section length **1–20** with an allowed character pattern, but the DB columns are `text` and the migration does **not** add a `CHECK` for these forms. Therefore direct writes can store grade/section strings that the UI would reject.

## 5. Table-by-table data dictionary: students and parent relationships

### 5.1 `students`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `student_id` | `integer` | PK, sequence-generated | Student identifier |
| `classroom_id` | `integer` | NOT NULL, FK → `classrooms` | Determines the student's school via classroom |
| `roll_number` | `integer` | NOT NULL; `CHECK (roll_number > 0)` | School roll within classroom |
| `first_name` | `varchar(50)` | NOT NULL | Given name |
| `last_name` | `varchar(50)` | NOT NULL | Surname |
| `is_flagged` | `boolean` | NOT NULL, default `FALSE` | Manual school follow-up flag |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Enrollment time |
| `parent_contact_unavailable` | `boolean` | NOT NULL, default `FALSE` (M004) | Admin says parent contact unavailable during enrollment |

Unique: (`classroom_id`,`roll_number`), **not** `(school_id,roll_number)`. A roll number can repeat in separate classes. A student's first/last name are not globally unique and are not an authorization key.

**Flag behavior:** `is_flagged` is an explicit School Admin field. Neither the Hb table nor the schema contains an anemia threshold that automatically sets it. A student may be included in a follow-up report through overdue scheduled doses even with `is_flagged=false`.

**Contact availability behavior:** `parent_contact_unavailable` does not itself prevent `student_parents` rows or enforce the presence/absence of a parent link by a DB check. The school enrollment API enforces the input branch, but direct SQL or demo seed can produce an inconsistent combination (§14).

### 5.2 `parents`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `parent_id` | `integer` | PK, sequence-generated | Globally shared parent identifier |
| `phone_number` | `varchar(20)` | NOT NULL, unique | OTP login identity; API normalizes Indian numbers to `+91...` |
| `expo_push_token` | `text` | Nullable, unique | Optional push token field; **not evidence of a completed push feature** |
| `phone_verified_at` | `timestamp without time zone` | Nullable | First successful OTP verification timestamp |
| `status` | `varchar(20)` | NOT NULL, default `active` | CHECK: `active` or `inactive` |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Account creation |

Both `parents_phone_number_key` and `parents_expo_push_token_key` are unique. PostgreSQL permits multiple `NULL`s in a regular unique column, so many parents may have **no** `expo_push_token`.

**Data quality:** The DB does not contain a regex/length CHECK for Indian mobile numbers or a lower-level canonicalization trigger. It only enforces string length and uniqueness. The API's normalization and validation are necessary for stable OTP lookup; manually inserted malformed values can still exist and cause inaccessible parent accounts. The repo includes a read-only `diagnose-parent-phones.js` utility to count numbers failing current validation.

### 5.3 `student_parents`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `student_id` | `integer` | Part of composite PK; FK → `students` | Linked child |
| `parent_id` | `integer` | Part of composite PK; FK → `parents` | Linked guardian |
| `relationship` | `varchar(30)` | Nullable | Mother/Father/Guardian/Other description; schema does not restrict to these labels |
| `status` | `varchar(20)` | NOT NULL, default `pending` | CHECK: **`pending` or `verified` only** |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Link record creation |
| `parent_accepted_at` | `timestamp without time zone` | Nullable (M002) | When parent confirmed, or auto-set at enrollment |
| `school_confirmed_at` | `timestamp without time zone` | Nullable (M002) | When school confirmed, or auto-set at enrollment |

Composite PK (`student_id`,`parent_id`) ensures no duplicate child-parent pair. The schema does **not** enforce `status='verified'` implies both approval timestamps exist, nor that the parent has an active school association; those are application-level policies and backfill conventions.

**Important status gap:** The parent dashboard exposes **Decline** for pending links, but the API clears `parent_accepted_at` while leaving `status='pending'`. The schema has no `declined` link state. Thus the request can reappear. Do not document a durable decline until state handling changes.

### 5.4 `school_parents` — added by M002

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `school_id` | `integer` | Composite PK; FK → `schools` | School membership |
| `parent_id` | `integer` | Composite PK; FK → `parents` | Parent identity |
| `status` | `varchar(20)` | NOT NULL, default `pending` | CHECK: `pending`, `active`, `declined`, `revoked` |
| `invited_at` | `timestamp without time zone` | NOT NULL, `now()` | When invitation created |
| `accepted_at` | `timestamp without time zone` | Nullable | School association accepted time, may remain historical |
| `revoked_at` | `timestamp without time zone` | Nullable | Revocation time, not always cleared by reactivation |

**Distinction:** This table decides whether a parent is associated with a **school**, not whether they can see a **particular student**. A verified child link in `student_parents` plus phone verification and an **active** association are normally required together by parent health-record read endpoints.

**State observations:** Invitation can move `pending → active/declined`; school admin can set `revoked`; the invitation API resets **revoked** to pending but not **declined**; new student enrollment unconditionally upserts an existing association to **active**. The DB CHECK permits states but does not enforce transition rules. These behavior differences warrant an explicit product policy.

## 6. Table-by-table data dictionary: Hb tests and tablets

### 6.1 `hb_tests`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `test_id` | `integer` | PK, sequence-generated | Hb record ID |
| `student_id` | `integer` | NOT NULL, FK → `students` | Tested student |
| `test_date` | `date` | NOT NULL | Measurement date |
| `hb_level` | `numeric(4,1)` | NOT NULL; `CHECK (hb_level >= 2.0 AND hb_level <= 25.0)` | Hb level in `g/dL` |
| `recorded_by` | `integer` | NOT NULL, FK → `teachers` | Teacher who recorded result |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Insert time |

There is **no unique `(student_id,test_date)` constraint** in the base schema. A child may have multiple Hb readings on a date. `numeric(4,1)` limits stored precision to one decimal place, even if an API client sends more digits. The base foreign keys do **not** prove `recorded_by` belongs to the student's current assigned classroom; the Hb insert endpoint checks current assignment.

The DB stores measurements, **not a clinical diagnosis, anemia category, reference threshold, instrument ID, patient symptoms or treatment recommendation**.

### 6.2 `tablet_courses`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `course_id` | `integer` | PK, sequence-generated | Supplementation course ID |
| `student_id` | `integer` | NOT NULL, FK → `students` | Child enrolled in course |
| `test_id` | `integer` | NOT NULL, FK → `hb_tests` | Reference Hb test |
| `start_date` | `date` | NOT NULL | Course beginning |
| `end_date` | `date` | NOT NULL, `CHECK (end_date >= start_date)` | Course ending |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Course creation |

Unique (`student_id`,`test_id`) means **a single Hb test can back only one course for the same student**. Another Hb test for that student could support another course. The DB **does not** enforce that the Hb test belongs to the course's `student_id` through a composite FK; the course creation API verifies it before insert.

The course has **no drug/IFA formula, dose quantity, prescription, prescriber, reason for treatment or clinical result** fields. These cannot be claimed as persisted data. There is also no database trigger that automatically creates tablet dose rows when a course is inserted.

### 6.3 `tablet_doses`

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `dose_id` | `integer` | PK, sequence-generated | Dose record ID |
| `course_id` | `integer` | NOT NULL, FK → `tablet_courses` | Course owner |
| `scheduled_date` | `date` | NOT NULL | Planned dose date |
| `status` | `varchar(20)` | NOT NULL, default `scheduled` | CHECK: `scheduled` or `taken` |
| `taken_at` | `timestamp without time zone` | Nullable | Server timestamp when reported |
| `reported_by` | `integer` | Nullable, FK → `parents.parent_id` | Parent who reported the dose |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Dose-row creation |

Unique (`course_id`,`scheduled_date`) prevents duplicate scheduled dates within one course; identical dates in different courses are allowed.

The **paired-state CHECK** is significant:

```text
status = 'scheduled'  → taken_at IS NULL AND reported_by IS NULL
status = 'taken'      → taken_at IS NOT NULL AND reported_by IS NOT NULL
```

These are the only supported persisted dose states. “Overdue” and “missed” are **computed from a `scheduled` row whose date is in the past**, not values written into `status`.

**Attribution boundary:** `reported_by` can only reference a **parent**. That prevents safely attributing a teacher's action without changing the schema, which is why the teacher's mark-taken endpoint currently responds with a conflict instead of writing. The DB does not verify the reporter's authorization for that child by itself; the API must check links. The current parent PATCH lacks an active `school_parents` check, a separate security finding (§15).

**Date boundary:** There is no DB CHECK requiring a `tablet_doses.scheduled_date` to fall within the owning course's start/end; the scheduling API checks it. Weekly seven-day spacing is generated by frontend code, **not** a database invariant.

## 7. Table-by-table data dictionary: password recovery

### 7.1 `school_password_reset_challenges` — added by M003

| Column | SQL type | Null/default | Meaning |
| --- | --- | --- | --- |
| `challenge_id` | `BIGSERIAL` | PK | Reset challenge identifier, auto-generated 64-bit integer |
| `school_id` | `integer` | NOT NULL, FK → `schools` | School account being recovered |
| `otp_hash` | `char(64)` | NOT NULL | Hashed six-digit school email-reset OTP |
| `expires_at` | `timestamp without time zone` | NOT NULL | OTP expiration |
| `attempts_remaining` | `integer` | NOT NULL, default `5`; `CHECK >=0` | Wrong-code attempts left |
| `consumed_at` | `timestamp without time zone` | Nullable | Challenge invalidated/completed |
| `verified_at` | `timestamp without time zone` | Nullable | OTP successfully verified |
| `reset_token_hash` | `char(64)` | Nullable | Hash of short-lived password reset authorization token |
| `reset_expires_at` | `timestamp without time zone` | Nullable | Reset-token expiration |
| `last_sent_at` | `timestamp without time zone` | NOT NULL, `now()` | Cooldown tracking |
| `created_at` | `timestamp without time zone` | NOT NULL, `now()` | Challenge creation |

Explicit indexes:

- `school_password_reset_challenges_school_idx` on (`school_id`,`created_at DESC`), supporting lookup of recent challenges for a school.
- `school_password_reset_challenges_expiry_idx` on (`expires_at`), supporting expiration queries. The code does **not** implement a scheduled cleanup job; expired rows can remain stored.

**School reset flow:** email OTP request writes a challenge (five-minute expiry), verification locks and checks it, sets `verified_at` and a **hashed** reset token with a ten-minute expiry, and completion updates the school password hash, increments `schools.session_version`, and sets `consumed_at`. The API uses database transactions for these steps.

**Do not confuse with Parent OTP:** Parent sign-in OTP hashes, attempt counters and cooldowns live in **server process memory**, not this table. `school_password_reset_challenges` is **only for school-admin email/password recovery**.

## 8. Keys, uniqueness and indexes — complete map

### 8.1 Primary and alternate keys

| Table | Primary key | Other DB uniqueness |
| --- | --- | --- |
| `schools` | `school_id` | `email` |
| `teachers` | `teacher_id` | (`school_id`,`email`); (`teacher_id`,`school_id`) |
| `classrooms` | `classroom_id` | (`school_id`,`class_name`); partial (`school_id`,`grade_name`,`section_name`) after M005 |
| `students` | `student_id` | (`classroom_id`,`roll_number`) |
| `parents` | `parent_id` | `phone_number`; nullable `expo_push_token` |
| `student_parents` | (`student_id`,`parent_id`) | No other declared unique key |
| `school_parents` | (`school_id`,`parent_id`) | No other declared unique key |
| `hb_tests` | `test_id` | No unique test-date pair |
| `tablet_courses` | `course_id` | (`student_id`,`test_id`) |
| `tablet_doses` | `dose_id` | (`course_id`,`scheduled_date`) |
| `school_password_reset_challenges` | `challenge_id` | No other declared unique key |

PostgreSQL automatically creates supporting unique indexes for PK/UNIQUE constraints. In addition, the checked-in migrations define **three named standalone indexes** (two password-recovery indexes, one partial classroom uniqueness index). No extra performance indexes on every foreign-key column are declared in the checked-in SQL; do not assume an FK automatically creates a referencing-side index.

### 8.2 Complete foreign-key map

| Referring table/column(s) | References | Effect |
| --- | --- | --- |
| `teachers.school_id` | `schools.school_id` | Teacher belongs to existing school |
| `classrooms.school_id` | `schools.school_id` | Classroom belongs to existing school |
| `classrooms.(teacher_id,school_id)` | `teachers.(teacher_id,school_id)` | Assignment is same-school; nullable teacher allowed |
| `students.classroom_id` | `classrooms.classroom_id` | Student resides in existing classroom |
| `student_parents.student_id` | `students.student_id` | Link has existing student |
| `student_parents.parent_id` | `parents.parent_id` | Link has existing parent |
| `school_parents.school_id` | `schools.school_id` | Membership has existing school (M002) |
| `school_parents.parent_id` | `parents.parent_id` | Membership has existing parent (M002) |
| `hb_tests.student_id` | `students.student_id` | Measurement belongs to student |
| `hb_tests.recorded_by` | `teachers.teacher_id` | Recorder must be an existing teacher |
| `tablet_courses.student_id` | `students.student_id` | Course belongs to student |
| `tablet_courses.test_id` | `hb_tests.test_id` | Course references existing Hb test |
| `tablet_doses.course_id` | `tablet_courses.course_id` | Dose belongs to existing course |
| `tablet_doses.reported_by` | `parents.parent_id` | Taken-dose reporter is existing parent |
| `school_password_reset_challenges.school_id` | `schools.school_id` | Challenge belongs to existing school (M003) |

There are **15 foreign-key constraints** expected after the base and all five migrations (12 base + 2 from M002 + 1 from M003). No source-defined `ON DELETE CASCADE` appears in these constraints, so related rows normally block parent deletion unless explicitly removed/reassigned first. The application returns conflict errors for some such deletion attempts; it does **not** implement a generalized cascading student deletion/archive feature.

## 9. Migration-by-migration explanation

Apply these files **after** loading `anemia_tracker_schema.sql` into a new, empty, intentionally chosen database. They are schema evolution scripts, not the same as the base dump. They are numbered for manual execution order; the repository does **not** contain a migration runner/ledger that guarantees they have been applied.

### 9.1 Migration 001 — Teacher account activity

**File:** `migrations/001_add_teacher_active_status.sql` (2 lines).

```sql
ALTER TABLE teachers
ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
```

Effects:

- Existing and future teachers are active by default.
- `POST /teachers` explicitly creates active accounts.
- School Admin can deactivate/reactivate teachers; teacher login and protected teacher endpoints check the flag.
- Does **not** archive past Hb rows, remove classroom assignments or alter who `hb_tests.recorded_by` points to.

`IF NOT EXISTS` helps avoid an error if the column already exists, but **does not verify an existing column has the correct type/default/semantics**.

### 9.2 Migration 002 — School-parent membership and confirmation timestamps

**File:** `migrations/002_school_parent_associations.sql` (31 lines, explicit `BEGIN`/`COMMIT`).

1. Creates `school_parents` with school/parent FKs, composite PK and four allowed statuses.
2. Adds `student_parents.parent_accepted_at` and `.school_confirmed_at`, both nullable timestamps.
3. **Backfills an active school-parent association for every existing `student_parents.status='verified'` link**, by finding each student's school's classroom. It chooses `MIN(sp.created_at)` as `invited_at` and `accepted_at` for each parent-school pair.
4. **Backfills both approval timestamps on verified links** using `COALESCE(existing_value,created_at)`; it does not overwrite timestamps already populated.

**Backfill subtleties:**

- The `INSERT ... ON CONFLICT DO NOTHING` preserves an existing association status on conflict, even if that existing status is not active.
- A verified link is backfilled as if parent and school accepted at link creation; that is a migration convention, not audit evidence of real consent.
- Pending `student_parents` relationships are **not** given acceptance timestamps by this backfill.
- Later `POST /students` with parent contact may create an already-verified link and active association immediately; independent invitation-based relationships follow a different path.

### 9.3 Migration 003 — School password-reset challenge storage

**File:** `migrations/003_school_password_reset.sql` (24 lines, transaction).

- Adds `schools.session_version INTEGER NOT NULL DEFAULT 0`.
- Creates `school_password_reset_challenges` with `BIGSERIAL` PK, school FK, hashed OTP fields, expiry, attempts, verified/consumed timestamps and hashed reset-token fields.
- Adds the two explicit password-reset lookup indexes.

This migration is required by the current school JWT guard and reset endpoints. School password change/reset increments `session_version` so older school tokens fail version comparison. Parent and Teacher JWTs have different middleware and no analogous `session_version` column in their identity tables.

### 9.4 Migration 004 — Parent contact not available

**File:** `migrations/004_student_parent_contact_availability.sql` (6 lines, transaction).

```sql
ALTER TABLE students
  ADD COLUMN IF NOT EXISTS parent_contact_unavailable BOOLEAN NOT NULL DEFAULT FALSE;
```

Allows the school enrollment UI/API to represent that a contact cannot be supplied rather than forcing a made-up phone. Pre-existing rows default to `FALSE`. The DB does **not** enforce `TRUE` implies no parent association, nor that `FALSE` implies a parent link exists; those are operational/application semantics.

### 9.5 Migration 005 — Structured classroom grade and section

**File:** `migrations/005_classroom_grade_sections.sql` (8 lines, transaction).

```sql
ALTER TABLE classrooms
  ADD COLUMN IF NOT EXISTS grade_name TEXT,
  ADD COLUMN IF NOT EXISTS section_name TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS classrooms_school_grade_section_unique
  ON classrooms (school_id, grade_name, section_name)
  WHERE grade_name IS NOT NULL AND section_name IS NOT NULL;
```

Effects:

- New UI-created classes can carry `grade_name='Class 7'`, `section_name='A'` and generated `class_name='Class 7 - A'`.
- Legacy classes retain `grade_name=NULL` and `section_name=NULL`; frontend offers legacy name editing behavior.
- The partial index rejects duplicate non-null grade+section combinations in a school while retaining the older class-name unique key.
- No SQL migration populates structured grade/section fields for pre-existing legacy classes; the app must handle both forms.

### 9.6 Final migration order (mandatory)

| Order | Apply | Why |
| --- | --- | --- |
| 0 | `anemia_tracker_schema.sql` | Defines nine base tables, sequences and original constraints |
| 1 | `001_add_teacher_active_status.sql` | Teacher active flag |
| 2 | `002_school_parent_associations.sql` | Parent-school links and approval timestamps |
| 3 | `003_school_password_reset.sql` | Session version and reset table |
| 4 | `004_student_parent_contact_availability.sql` | Contact-unavailable column |
| 5 | `005_classroom_grade_sections.sql` | Grade/section columns and index |

**Not all changes are inherently safe to rerun against arbitrary historic databases.** Although the scripts use `IF NOT EXISTS` and M002 uses `ON CONFLICT DO NOTHING`/`COALESCE`, reapplying files is not the same as verifying the target version and can repeat backfill writes, encounter schema drift or obscure partial deployments. Use a migration ledger and checked backups in a maintained deployment workflow.

## 10. Safe setup procedure for a disposable database

These commands are **documentation examples only**, **not executed in this review**. Do not point `DATABASE_URL` at production or a shared school/student database. Confirm the target name, host, owner and connection privileges *before* executing any schema write. Use a fresh empty DB to avoid colliding with existing objects.

After arranging a dedicated empty database and securely setting its connection string in the environment:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia_tracker_schema.sql

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/001_add_teacher_active_status.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/002_school_parent_associations.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/003_school_password_reset.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/004_student_parent_contact_availability.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f anemia-tracker-api/migrations/005_classroom_grade_sections.sql
```

Run from the **repository root** (`anemia-tracker-app/`), so the relative file paths resolve. `ON_ERROR_STOP=1` makes `psql` stop on an encountered error. Each file is a separate step; the six calls do **not** create one all-or-nothing transaction spanning the entire setup. Review any partial schema state and do not blindly rerun against a real database after a failure.

**Deployment requirement:** The backend requires `DATABASE_URL` and `JWT_SECRET` to start, and assumes migration-added columns/tables exist. The repository README instructs applying the base SQL then migrations **in filename order**. It does not define an automated deploy-time migration command or tracking ledger.

## 11. Read-only schema inspection and verification

### 11.1 Built-in inventory utility

The repository provides [`anemia-tracker-api/scripts/schema-inventory.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/schema-inventory.js) to query PostgreSQL metadata for current tables, columns, indexes and constraints. It is **read-only** and explicitly refuses production (`NODE_ENV=production`), requires `DATABASE_URL`, `ANEMIA_INVENTORY_CONFIRM=LOCAL`, and a `--confirm-local` argument.

After **manually verifying the configured target is a local development DB**, a developer can run:

```bash
cd anemia-tracker-api
ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local
```

The script performs only catalog SELECTs, not migrations or table writes. It does **not** independently inspect the network hostname to prove the target is local. It reports objects matching `%migration%` by table name, but the existence/absence of such a table is **not an authoritative applied-migration ledger**.

### 11.2 Safe SQL checks a maintainer can use

These examples are read-only but should still only be run against an approved target, using a role authorized to inspect schema. Avoid returning records with real parent/student names or health values.

List application tables:

```sql
SELECT table_schema, table_name
FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
ORDER BY table_name;
```

Check migration-added columns without exposing data:

```sql
SELECT table_name, column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('teachers','schools','students','classrooms','student_parents')
  AND column_name IN ('is_active','session_version','parent_contact_unavailable',
                      'grade_name','section_name','parent_accepted_at','school_confirmed_at')
ORDER BY table_name, column_name;
```

Check extra added tables:

```sql
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('school_parents','school_password_reset_challenges')
ORDER BY table_name;
```

Check declared constraints:

```sql
SELECT table_name, constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'public'
ORDER BY table_name, constraint_name;
```

These queries confirm **current structure**, not which migrations executed, whether a backfill produced correct rows, whether indexes are healthy under production workloads, or whether application authorization is safe.

### 11.3 Structure acceptance checklist

- [ ] Nine base tables plus two added tables present on clean schema.
- [ ] `teachers.is_active` exists, boolean, NOT NULL, default true.
- [ ] `school_parents` composite PK and status CHECK exist.
- [ ] `student_parents` has both approval timestamp columns.
- [ ] `schools.session_version` exists, integer, NOT NULL, default zero.
- [ ] `school_password_reset_challenges` exists with its lookup indexes.
- [ ] `students.parent_contact_unavailable` exists, boolean, NOT NULL, default false.
- [ ] `classrooms.grade_name`/`section_name` exist; partial unique index exists.
- [ ] `tablet_doses` taken/scheduled paired-state constraints and parent FK exist.
- [ ] All expected keys, other uniqueness constraints and cross-school teacher assignment FK exist.
- [ ] No production/private record content is printed or copied into docs.

## 12. How application operations map to the database

| Workflow | Primary INSERT/UPDATE | Source of identity/security | DB alone enforces |
| --- | --- | --- | --- |
| School registration | `schools` | Public request; bcrypt in API | Unique email; required hash/name |
| Teacher creation | `teachers` | School JWT | School FK, email uniqueness within school |
| Classroom creation/assignment | `classrooms` | School JWT; active teacher ownership check | Same-school composite teacher FK; unique names/sections |
| Student enrollment | `students` and optional parent/link rows | School JWT; classroom ownership/phone rules | Positive roll, classroom FK, unique class+roll |
| Parent invitation | `parents`, `school_parents` | School JWT and normalized phone | Parent phone unique, school-parent composite PK/status CHECK |
| Parent OTP verification | `parents.phone_verified_at` | OTP server memory; parent active | Column timestamp/nullability only |
| Parent child confirmation | `student_parents.parent_accepted_at`/`status` | Parent JWT + active school association in SQL | Only pending/verified allowed, pair unique |
| School child verification | `student_parents.school_confirmed_at`/`status` | School JWT + parent accepted check | Status CHECK only; approval handshake not DB-enforced |
| Hb measurement | `hb_tests` | Teacher JWT + current assigned classroom | Hb range/precision and FKs |
| Course creation | `tablet_courses` | Teacher assignment + Hb ownership checks | Dates, unique student/test and independent FKs |
| Dose schedule | `tablet_doses` | Teacher assignment and within-course dates checked in API | Unique course/date, valid state and course FK |
| Dose reported taken | `tablet_doses` UPDATE | Parent JWT and verified child link; **active school check omitted in PATCH** | Parent FK and taken/timestamp status consistency |
| Follow-up flag | `students.is_flagged` | School JWT | Boolean only, no auto-clinical rule |
| School report | SELECT aggregation of students, Hb, courses, doses | School JWT | Data values only; metric formula lives in SQL query |

The **core persistence chain** is:

```text
schools → classrooms → students → hb_tests → tablet_courses → tablet_doses
                            ↑              ↑
                         teachers      parents.reported_by
```

The arrow chain is conceptual dependency order; actual foreign keys are listed precisely in §8. It does not imply that creating a course automatically creates a dose schedule.

## 13. Derived reports versus persisted fields

PostgreSQL stores **raw Hb rows, dates, flags and dose statuses**. Several user-visible measures are **calculated at query time**, not stored as independent database columns.

| UI metric/label | Stored input(s) | Derivation in API/UI |
| --- | --- | --- |
| School total students | `students`, `classrooms.school_id` | Count students in school classrooms |
| School total Hb tests | `hb_tests` joined through student/classroom | Count test **rows**, not distinct children |
| Health Report screened students | `hb_tests.student_id` | Distinct student IDs with an Hb test (client calculation from returned Hb rows) |
| Classroom dashboard progress | `student_count` plus Hb-test rows | Counts Hb **rows** for class; may overcount repeat tests |
| Active/completed course | `tablet_courses.end_date` | `end_date >= CURRENT_DATE` / `< CURRENT_DATE` |
| Taken doses | `tablet_doses.status` | Count `taken` |
| Missed doses | `status` + `scheduled_date` | Count `scheduled` before database `CURRENT_DATE` |
| Upcoming doses | `status` + `scheduled_date` | Count `scheduled` today or later |
| Adherence rate | Taken and missed counts | `round(100*taken/(taken+missed))`, null when denominator 0 |
| Follow-up queue | `students.is_flagged`, dose statuses/dates | Flagged **OR** at least one overdue scheduled dose |
| Parent Due today / Overdue / Scheduled | `status`, `scheduled_date` | Device **local calendar date**, unlike DB report's `CURRENT_DATE` |

**Important data interpretation:** A “missed” entry is an overdue `scheduled` row and can later be reported `taken`; there is no original missed-dose action or missed timestamp. An Hb result does not automatically mark a student flagged or prescribe medication.

## 14. Demo data seeding and data-integrity implications

### 14.1 What the seed script creates

The repository includes [`anemia-tracker-api/scripts/seed-demo-data.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/seed-demo-data.js) for **synthetic demonstration records**. In the intended structure, per execution it processes:

| Demo type | Programmed structure | Nominal total attempted |
| --- | --- | --- |
| Schools | Three named synthetic schools | 3 |
| Teachers | Four teachers per school | 12 |
| Classrooms | Class 8/9, sections A/B per school | 12 |
| Students | Ten students per classroom | 120 |
| Parents | One synthetic phone/identity per demo student | 120 |
| Hb tests | Two dates per student | 240 |
| Tablet courses | Roll numbers divisible by 5 (two per classroom) | 24 |
| Dose records | Three dates per course, mixed scheduled/taken | 72 |

These are **loop/summary counts**, not guarantees about how many new unique rows appear in an already seeded database. Upserts may update existing rows, and relative dates change between days.

### 14.2 Safety guard and intended target

The seed function requires `SEED_DEMO_DATA_CONFIRM=LOCAL` or `REMOTE` and a `DATABASE_URL`; in `LOCAL` mode, it validates the connection URL's host is localhost/127.0.0.1/`::1`. The package script `npm run seed:demo` supplies `LOCAL` automatically. `REMOTE` explicitly allows hosted targets. It uses a **pinned database transaction** and does not contain a `TRUNCATE`/whole-table-delete operation.

**But an upsert is still a write.** This script is **not safe to point at real or shared student data** simply because it doesn't truncate: matching keys can cause overwrites. Credentials in the seed are well-known demo passwords; do not deploy those accounts as production-ready users.

### 14.3 Findings from reading the seed implementation

1. **Contact-unavailable contradiction:** The script sets `parent_contact_unavailable=true` for each classroom's roll number **10**, **but then creates and links a parent for every student**, including those rows. This bypasses the normal enrollment API's mutually exclusive branch and produces logically inconsistent demonstration records. It should be fixed if the docs show a true “contact unavailable” scenario.
2. **OTP bypass for demos:** `upsertParent` populates `phone_verified_at=now()` and `status='active'`, making seeded parent accounts verified without a real OTP verification session. Useful for fake demo data, but not evidence of real-world phone ownership.
3. **Rerun can overwrite** school/teacher names and passwords, teacher active flags, student details and follow-up flags, parent status, course dates, and dose states/attribution through `ON CONFLICT DO UPDATE`.
4. **Dose status regression risk:** A rerun of seed on an existing course/date can set `status='scheduled'` and clear `taken_at`/`reported_by` on a row a parent had since marked `taken`, because the seed upsert overwrites those columns on conflict.
5. **Calendar-relative dates:** The script generates Hb/test/course/dose dates as offsets from **the execution date**. Same-day reruns try to reuse the same date keys, but a run on a later day may insert another Hb test/date and a new course linked to it. So calling the script “idempotent” is only qualified: it is upsert-oriented and usually stable on same-day duplicate keys, **not guaranteed to leave the database unchanged on repeated runs across days**.
6. **Seed is independent of clinical protocols:** Example Hb values and courses are illustrative, not treatment standards or diagnoses.

**Recommendation:** Seed a fresh, isolated, disposable development DB once for documentation screenshots; never re-seed after demonstrating parent dose reports if you expect those saved results to remain unchanged.

## 15. Database design findings and risks

These are **source-based review observations**; none was verified against a deployed/live database in this module.

| ID | Priority | Finding | Implication / follow-up |
| --- | --- | --- | --- |
| DB-01 | **High — access** | Parent PATCH for dose does not join active `school_parents` | Revoked parent with known dose ID may still mutate; align PATCH with read authorization |
| DB-02 | **High — access policy** | Student enrollment `ON CONFLICT` makes school-parent association active even after revoke/decline | New enrollment may re-enable old child's parent read access; define consent/reactivation policy |
| DB-03 | **High — integrity** | `tablet_courses(student_id,test_id)` uses separate FKs but no composite same-student FK | Direct SQL could reference another child's Hb test; API currently prevents this |
| DB-04 | **Medium — integrity** | `student_parents.status='verified'` not DB-bound to both approval timestamps or active school | Direct SQL can produce contradictory approval data; consider checks/triggers/transaction rules |
| DB-05 | **Medium — workflow** | No `declined` status in `student_parents` while UI supports Decline | Parent's rejection does not persist; add state/model policy |
| DB-06 | **Medium — auth** | Shared teacher course GETs enforce school not current assignment | Cross-class same-school course reads possible via direct API request |
| DB-07 | **Medium — workflow** | `tablet_doses.reported_by` FK only to parents | Teacher reporting cannot be attributed; teacher take endpoint explicitly rejects |
| DB-08 | **Medium — operations** | No migration-version ledger or automated runner | Live schema cannot be proven current from filename order/table inventory alone |
| DB-09 | **Medium — integrity** | Seed marks unavailable-contact students yet creates linked parents | Fake data contradicts UI enrollment semantics |
| DB-10 | **Medium — data loss risk** | Seed upsert can overwrite existing demo dose states, passwords and flags | Reruns should be limited to disposable DBs; don't rely on no-TRUNCATE as safety |
| DB-11 | **Medium — security** | `reset-school-password.js` directly updates hash without incrementing `session_version` | Existing school JWTs may remain valid after this maintenance reset, unlike API reset |
| DB-12 | **Medium — operation** | School email/parent phone canonicalization and class section pattern are not DB checks | Manual writes can bypass API validation and cause inconsistent lookup/labels |
| DB-13 | **Low — reporting** | No `missed` status; reports derive it from scheduled dates | Explain it as overdue, not a manually recorded missed event |
| DB-14 | **Low — auditing** | No explicit change/audit history for flags, Hb edits (none exposed), dose corrections or enrollment transitions | Cannot reconstruct full administrative history from current rows alone |
| DB-15 | **Low — operations** | School password reset challenges are stored but no purge job appears in source | Expired challenge rows may accumulate; add retention policy |
| DB-16 | **Low — indexing** | No separate covering indexes defined for every high-volume FK/report query | Profile actual workloads using `EXPLAIN` on safe data before adding indexes |

### 15.1 What SQL constraints guarantee versus what they don't

| Concern | Guaranteed by SQL | Depends on application code |
| --- | --- | --- |
| Roll positive and unique within classroom | **Yes** | Classroom belongs to signed-in school |
| Teacher assigned to a classroom belongs to its school | **Yes**, composite FK | Teacher is currently active |
| Hb level lies in range and at one decimal storage precision | **Yes** | Recorder belongs to assigned classroom; measurement interpreted clinically |
| Course end not before start, unique per student/test | **Yes** | Hb test belongs to *same* student |
| Dose date unique within course, taken has reporter/time | **Yes** | Date falls within course; weekly spacing; reporter currently authorized |
| Parent phone unique | **Yes**, raw string | Valid `+91` normalized Indian phone |
| Parent-child link status only pending/verified | **Yes** | Approval timestamps/state transitions meaningful |
| School-parent status in four allowed values | **Yes** | Correct invited/accepted/revoked lifecycle |
| Student contact unavailable is a boolean | **Yes** | Has no contradictory parent association |
| Parent sees only verified child and active school association | **No DB row-security policy shown** | Express `SELECT`/`UPDATE` guards on each relevant endpoint |

### 15.2 Manual password-reset utility caveat

[`anemia-tracker-api/scripts/reset-school-password.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/reset-school-password.js) refuses production and requires an explicit school ID, confirmation and interactive password. Its SQL is `UPDATE schools SET password_hash = $1 WHERE school_id = $2` without `session_version = session_version + 1`. If a school has unexpired JWTs, they may still pass version validation after this **maintenance** password change. The regular API password-change and reset-completion paths *do* increment the version. Update the utility if invalidation is a policy requirement; do not claim this script forces sign-out of old sessions.

## 16. Maintenance, backups, and migration troubleshooting

### 16.1 Common symptoms and causes

| Symptom | Likely schema/behavior cause | Check before changing anything |
| --- | --- | --- |
| `column is_active does not exist` | Missing M001 | Inspect `teachers` columns |
| `relation school_parents does not exist` | Missing M002 | Inspect tables and migration execution records if maintained |
| Missing `parent_accepted_at` / `school_confirmed_at` | M002 incomplete | Inspect student-parent columns, backfill plan |
| Password reset cannot find challenge table / `session_version` missing | Missing M003 | Inspect schools column and challenge table/indexes |
| Student registration returns `503` about latest migration | Missing M004's contact availability column | Inspect student columns |
| Grade/section fields missing in classroom screens/API | Missing M005 | Inspect classroom columns/index |
| Classroom duplicate class name / duplicate grade section | Existing unique constraint/partial index | Compare school + class_name and grade/section |
| Course already exists for Hb test | Unique `(student_id,test_id)` | Query existing course in safe test environment |
| Scheduled date already exists | Unique `(course_id,scheduled_date)` | Query existing course schedule; don't blindly repeat |
| Cannot mark dose taken as teacher | Reporter FK is to `parents` only | Use parent reporting flow or formally revise schema/product |
| Parent cannot see linked child | Phone not verified or association not active or child link not verified | Check authorization state in permitted support tools; avoid exposing other families |
| School reports show missed even though no missed action | Derived `scheduled` date before today | Check date/status and DB timezone |
| Demo rows change after seeding again | Upsert behavior and relative dates | Avoid rerun on a reused demonstration DB |

### 16.2 Safe migration and retention principles

1. **Back up before changing a non-disposable database**, with tested restoration; identify the exact target and access controls.
2. Keep passwords, database connection strings, phone numbers and student health records out of commits, screenshots and logs.
3. Evaluate forward and rollback procedures for migrations and incompatible application versions; no `down` migration scripts are provided in this repository.
4. Use explicit migration tracking so deployed schema versions can be compared to expected files rather than inferred from table presence.
5. Test data retention and deletion behavior with synthetic fixtures; foreign keys will generally block deletion of referenced rows.
6. Do not unilaterally change medication/dose status or parent links as a “quick fix”; authorization, auditability, patient confidentiality and school policy must be considered.
7. For performance, measure representative query plans before adding indexes; this source review did not run `EXPLAIN` or benchmark database load.

## 17. Testing and future documentation assets

### 17.1 Tests and evidence already available in source

[`anemia-tracker-api/test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/authorization.test.js) creates synthetic school, teacher, classroom, student, parent, Hb, course and dose fixtures to test permission boundaries. It explicitly skips DB tests unless `TEST_DATABASE_URL` is supplied and differs from `DATABASE_URL`. It includes tests of auto-verified parent creation, school association isolation, teacher scoping and parent dose update permissions.

Other tests cover OTP helper/provider behavior and password-reset script safety; they are **not evidence of live database schema conformance**. No tests were run for this documentation pass.

### 17.2 Recommended verification matrix (not yet executed)

- [ ] Initialize a completely disposable PostgreSQL database from the base dump and apply migrations 001–005 in order.
- [ ] Confirm all **11 tables**, expected columns, unique keys, composite classroom teacher FK, indexes and dose CHECKs.
- [ ] Attempt invalid Hb values (`<2.0`, `>25.0`) and invalid dose state/timestamp combinations in a safe test transaction; verify constraints reject them.
- [ ] Attempt a classroom teacher assignment from another school and confirm the composite FK rejects it.
- [ ] Verify duplicate class roll numbers, courses referencing the same Hb test and duplicate course/dose-date rows reject.
- [ ] Test current API's rejection of a course with another student's Hb test, then assess whether a DB-level composite FK is desirable.
- [ ] Verify M002 association/approval backfill with synthetic pre-migration verified and pending link rows.
- [ ] Verify M003 challenge persistence, attempt counters and school JWT invalidation after standard password reset.
- [ ] Verify M004 contact-unavailable branch and M005 legacy versus structured class uniqueness.
- [ ] Test inactive teacher and revoked parent permission cases; specifically dose PATCH and new student enrollment reactivation.
- [ ] Verify demo seed's contact-unavailable contradiction and effect of re-running after a parent reports a dose.
- [ ] Test safe local schema inventory output; compare with expected schema, not with a guessed migration history.
- [ ] Capture schema-only screenshots/ERD using synthetic examples; never expose real patient rows.

### 17.3 Documentation-website page plan

1. **Database overview** — PostgreSQL and 11-table inventory, key domains.
2. **Data model** — school/class/student, clinical screening, parent relationships, password recovery ER diagrams.
3. **Table dictionary** — exact columns, types, defaults and nullable fields.
4. **Constraints and relationships** — primary keys, uniqueness, FKs, status checks.
5. **Migrations 001–005** — order, purpose, backfill and legacy compatibility.
6. **Setup and safe verification** — new database, catalog inspection, expected shape.
7. **How screens change records** — roles and exact inserts/updates.
8. **Operational cautions** — seed, schema drift, resets, retention and security issues.

Use the table definitions and diagrams in this chapter as the content source; generate screenshots only after a verified synthetic-environment setup.

## 18. Full source inventory and scope boundary

### 18.1 Primary schema and migrations — each file read in full

| File | Lines | Reviewed content |
| --- | ---: | --- |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql) | 619 | Every base table, sequence, default, PK/unique, FK and CHECK definition |
| [`001_add_teacher_active_status.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | 2 | Teacher activity column |
| [`002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/002_school_parent_associations.sql) | 31 | Association table, approval timestamps, legacy data backfill |
| [`003_school_password_reset.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/003_school_password_reset.sql) | 24 | Session version, challenge table and indexes |
| [`004_student_parent_contact_availability.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/004_student_parent_contact_availability.sql) | 6 | Student contact-unavailable column |
| [`005_classroom_grade_sections.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/005_classroom_grade_sections.sql) | 8 | Structured grade/section and partial unique index |

### 18.2 Database-related tools and application evidence

| File | What was checked |
| --- | --- |
| [`anemia-tracker-api/scripts/schema-inventory.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/schema-inventory.js) | Read-only catalog queries, local opt-in gate and output limitations (whole file) |
| [`anemia-tracker-api/scripts/seed-demo-data.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/seed-demo-data.js) | Demo datasets, upserts, transaction, guard and mismatches (whole file) |
| [`anemia-tracker-api/scripts/diagnose-parent-phones.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/diagnose-parent-phones.js) | Whole read-only phone-validation diagnostic |
| [`anemia-tracker-api/scripts/reset-school-password.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/scripts/reset-school-password.js) | Password-reset SQL and safety validation (relevant portions) |
| [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/index.js) | Relevant school/teacher/parent auth, enrollment, Hb, course, dose, reset and reporting handlers |
| [`anemia-tracker-api/README.md`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/README.md) | Database setup/deploy and inventory instructions |
| [`anemia-tracker-api/package.json`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/package.json) | Seed and test entrypoints |
| [`anemia-tracker-api/test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/authorization.test.js) | DB fixture setup, schema/role assumptions and relevant tests |
| [`anemia-tracker-api/test/reset-school-password.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/reset-school-password.test.js) | Maintenance script validation tests |

**Analysis boundary:** The 619-line base schema and all five migration files were read completely. The database inspection, seed and phone diagnostic scripts were read completely; relevant portions of the reset utility, API and tests were cross-referenced. No live DB, migration executor, production credentials or patient data was accessed. A source-level review cannot guarantee the deployed schema matches the checked-in SQL; that requires approved read-only inspection and safe version verification.

## 19. Handoff to later modules

| Next chapter | Reuse from Module 6 |
| --- | --- |
| **Module 7 — Full Backend/API Reference** | Table ownership, status constraints, DB versus API validations, auth gates, transaction rules and failure codes |
| **Module 8 — Architecture, Setup and Deployment** | PostgreSQL connection, schema/bootstrap order, session_version, SMS OTP memory vs persisted school reset, demo seeds and read-only inspection |
| **Module 9 — Testing, Troubleshooting and Maintenance** | DB-01 through DB-16, migration conformity tests, seed rerun hazards, secure change/retention policies and isolated test database checklist |

---

**Module 6 checkpoint:** Complete expected database model from base SQL plus migrations is documented. Runtime/deployed database status and data migrations were **not tested**. **Stop here; begin Module 7 only when Amit explicitly requests the next module.**
