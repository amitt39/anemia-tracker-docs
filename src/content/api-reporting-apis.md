# Reporting APIs

### Health Reports

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 68 | `GET /school/tablet-courses` | List school tablet course overview | School | None | `200 { tablet_courses: [...] }` with student, class, Hb and dose-count fields | See the [course overview response](#get-school-tablet-courses) |
| 69 | `GET /school/reports` | Read school health report | School | None | `200 { summary, classrooms, follow_up_queue }` | See the [health report response](#get-school-reports) |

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
