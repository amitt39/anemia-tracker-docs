# Teacher APIs

### Teacher Management

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 12 | `GET /teachers/me` | Read current teacher profile | Teacher | None | `200 { teacher }` with school name/activity | 404 missing teacher after guard |
| 24 | `POST /teachers` | Create teacher | School | `first_name`, `last_name`, `email`, `password` | `201 { message }` | 400 invalid; 409 duplicate email per school |
| 25 | `GET /teachers` | List school teachers | School | None | `200 { teachers: [...] }` | School-only, safe fields (no hash) |
| 26 | `GET /teachers/:teacher_id` | Read school teacher | School | Path `teacher_id` | `200 { teacher }` | 404 foreign/missing |
| 27 | `PATCH /teachers/:teacher_id` | Update teacher profile | School | Path `teacher_id`. One or more of `first_name`, `last_name`, `email`. | `200 { teacher }` | 400 invalid or no supported fields; 404 missing/foreign; 409 duplicate email |
| 28 | `PATCH /teachers/:teacher_id/status` | Update teacher active status | School | `{ "is_active": boolean }` | `200 { teacher }` | 400 wrong type; 404 missing/foreign; disables active teacher's bearer access |

Teacher creation example:

    {
      "first_name": "Anita",
      "last_name": "Shah",
      "email": "teacher@example.edu",
      "password": "TeacherPass123!"
    }

`POST /teachers` returns only a message. Retrieve the teacher through `GET /teachers` or `GET /teachers/:teacher_id` when the ID is known.
