# Migrations

## Migration order and purpose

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
