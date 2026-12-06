# Hb & Supplementation APIs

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
| 62 | `GET /tablet-courses/:course_id` | Read tablet course | School/Teacher | Path `course_id` | `200 { tablet_course }` | 404 missing or outside school; see [shared checks](/api/authentication#shared-authorization-checks) |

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
| 64 | `GET /tablet-courses/:course_id/tablet-doses` | List course doses | School/Teacher | Path `course_id` | `200 { tablet_doses: [...] }` | 404 missing or outside school; see [shared checks](/api/authentication#shared-authorization-checks) |
| 65 | `GET /students/:student_id/tablet-doses` | List student doses | School/Teacher/Parent | Path `student_id` | `200 { tablet_doses: [...] }` | 404 missing or outside the role's scope; see [shared checks](/api/authentication#shared-authorization-checks) |
| 66 | `PATCH /tablet-doses/:dose_id` | Mark dose taken | Parent | Path `dose_id`. Exactly `{ "status": "taken" }`. | `200 { tablet_dose }` | 400 invalid payload, repeat or invalid data; 404 missing or ineligible link; see [write checks](/api/authentication#shared-authorization-checks) |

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
