# School Management APIs

### School Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 3 | `GET /schools/me` | Read current school profile | School | None | `200 { school }` | 404 if school disappears |
| 4 | `PATCH /schools/me` | Update school profile | School | One or both of `school_name`, `email` | `200 { message, school }` | 400 empty/invalid; 404 missing school; 409 duplicate email |
| 5 | `POST /schools/me/password` | Change school password | School | `current_password`, `new_password` | `200 { message, token, school_id }` with replacement JWT | 400 missing fields, incorrect current password or new password under 8; 404 missing school |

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
