# Module 3 — Teacher Portal

> **Project:** Anemia Tracker  
> **Source repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned revision:** `edd63cc61ac5890bb7d9d915ab0a8f8b83783302` (`main`, reviewed 30 November 2026)  
> **Status:** Documented by reading committed source. Device/browser walkthrough, screenshots and dedicated integration testing are pending.  
> **Audience:** Teachers, school administrators, technical support, developers and documentation maintainers.  
> **Companion chapters:** [Module 1 — Authentication, Registration & Role Selection](./01-authentication-and-role-selection.md) · [Module 2 — School Admin Portal](./02-school-admin-portal.md).

This is documentation-ready source material for the **Teacher Portal**. The teacher's daily tasks, screen behavior, API contracts, validation, access limitations and implementation gaps are traced to the checked-in code. A visible heading does not necessarily mean the screen can perform the action itself; distinctions between **viewing records**, **recording Hb tests**, **creating supplementation schedules** and **reporting a dose taken** are explicit throughout.

## 1. Purpose and responsibilities

Teachers use Anemia Tracker to conduct and maintain the screening record of students **currently assigned to their classrooms**. School administrators create teacher accounts, classroom sections and student records first. Teachers then:

- View their assigned classrooms and students.
- Search a roster by student name, roll number or classroom.
- Identify students marked for follow-up by the school.
- See verified parent/guardian contact information available to them.
- Record a student's hemoglobin (Hb) measurement and view previous measurements.
- Create a tablet supplementation course linked to one of that student's Hb tests.
- Schedule weekly tablet doses automatically when creating a course.
- View existing course and dose records, including whether scheduled doses are due, overdue or taken.
- Sign out or refresh their records.

**Not currently supported in Teacher Portal UI:** adding/editing students, assigning classrooms, changing follow-up flags, editing an Hb record, deleting an Hb result, editing existing courses/dates, creating a schedule after course creation, or marking a dose taken. There is a backend teacher mark-taken route, but it explicitly rejects the action in the current schema (Section 10).

The teacher's account is **school-scoped**, but most teacher read/write routes are further limited to classrooms whose `teacher_id` matches the authenticated teacher. Teachers do not gain administrative permission simply by working at the same school.

## 2. Before a teacher can start

### 2.1 School-admin prerequisites

1. A registered school admin creates the teacher account under **Teacher roster**, including the name, email and a temporary password.
2. The teacher is **active** (`teachers.is_active=true`). Inactive teachers cannot pass teacher authorization checks.
3. The school admin creates at least one section under **Classroom directory** and assigns that teacher as the section's primary teacher.
4. Students are enrolled in the assigned section. Their creation, classroom, roll number and parent contacts are managed by the school admin.
5. The teacher receives their login credentials securely from the school admin.

An active teacher may sign in before receiving a classroom assignment. They will see an empty “No classrooms assigned” state. This is a valid setup stage, not necessarily a login error.

### 2.2 Teacher login — `/teacher/login`

1. Open **Teacher Login** from the app's home/role-selection screen.
2. Enter **Email address** and **Password**.
3. If the same teacher email exists in multiple schools, enter the optional **School ID** supplied by the school.
4. Choose **Sign in**.
5. On success, the app stores the teacher token and identification data and opens `/teacher/dashboard`.

The backend accepts teacher email/password with an optional positive `school_id`. It only selects **active** teachers, normalizes email to lowercase and checks the bcrypt password hash. If more than one active teacher shares an email across schools and no school ID is provided, it responds with `400 Multiple schools found with this email. Please provide school_id.` Wrong credentials or an inactive account return `401 Invalid credentials`. Valid login issues a **7-day JWT** containing `role:'teacher'`, `school_id` and `teacher_id`.

The login screen redirects when a `teacher_token` string is already stored; the token's validity is checked by subsequent protected requests. Full startup token order, alternate-role navigation and authentication errors are in **Module 1**.

### 2.3 Teacher session storage and expiry

The frontend keeps a separate teacher session in AsyncStorage:

| Key | Contents |
| --- | --- |
| `teacher_token` | JWT used in `Authorization: Bearer …` |
| `teacher_id` | ID returned at login |
| `teacher_school_id` | School ID returned at login |
| `teacher_name` | Concatenated first and last name |
| `teacher_email` | Teacher email |
| `teacher_school_name` | School name when returned |

`getTeacherSession()` reads these values; `clearTeacherSession()` removes all six on sign-out or an explicitly detected expired session. The app's School Admin and Parent roles use different token keys.

Most protected requests that return HTTP `401` are translated by `teacher-api.js` into a `SESSION_EXPIRED` error. The screens clear the teacher session and redirect to `/teacher/login?reason=session_expired`. If no token exists locally, they redirect to `/teacher/login`.

## 3. Screens and navigation map

| Route | Actual screen | Main actions |
| --- | --- | --- |
| `/teacher/dashboard` | Teacher dashboard | Assigned counts, shortcuts, recent assigned classes, sign out |
| `/teacher/classrooms` | My Classrooms | Open assigned sections |
| `/teacher/classrooms/[classroom_id]` | Assigned classroom detail | Search a class roster, open students |
| `/teacher/students` | Assigned Students | Name/roll/class search; class and follow-up filters |
| `/teacher/students?filter=flagged` | Assigned Students, flagged-only initial state | Review students marked for follow-up |
| `/teacher/students/[student_id]` | Teacher student profile | Hb entry/history; contact information; course creation; dose schedule |
| `/teacher/hb-tests` | Hb Tests | Search and review Hb record list; tap to enter via student profile |
| `/teacher/tablet-doses` | Tablet Doses | Search and review dose list; tap to view student profile |
| `/teacher/login` | Teacher sign in | Email/password/optional school ID |

The Teacher Portal route files live under `anemia-tracker/src/app/teacher/`; its route layout hides default stack headers. The **Hb Tests** and **Tablet Doses** route files are thin wrappers around a single shared `TeacherRecords` component, with modes `hb` and `tablet`. They are not duplicate custom implementations.

### 3.1 Navigation rules

- The dashboard gives links to **My Classrooms**, **Students**, **Hb Tests** and **Tablet Doses**.
- Its count cards navigate to assigned classrooms, students or the flagged-only student listing.
- Its “Assigned classrooms” section shows **up to three** classes; **View all** opens the full list.
- Classroom cards open `/teacher/classrooms/:id`. Roster rows open `/teacher/students/:id`.
- Student cards display **+ Record Hb result**, but tapping the card navigates to the student detail; the actual form is there.
- The student detail **+ Record Hb** action scrolls toward the Hb-entry section; it does not save a result by itself.
- The Hb Tests and Tablet Doses lists link to the relevant student profile to perform or review related work.
- A **Sign Out** button is provided on the teacher dashboard.

There is no admin-style global profile/settings page for a teacher in this revision, and no teacher-specific password-change page.

## 4. End-to-end teacher workflow

```mermaid
flowchart TD
    A["Sign in as active teacher"] --> B{"Assigned classroom?"}
    B -- No --> C["Ask admin for assignment"]
    B -- Yes --> D["Find assigned student"]
    D --> E["Record Hb result"]
    E --> F["Create course linked to Hb"]
    F --> G["Generate weekly doses"]
    G --> H["Review statuses and follow-up"]
    H --> I["Parent reports taken doses"]
```

This is the intended role handoff, **not** a single server-side transaction. In particular, the app saves a course and its weekly dose schedule in **separate requests** (Section 9). Teachers read dose-taking status, while parent accounts can record taken doses through their own verified-child workflow (Module 4).

### 4.1 Typical first-day checklist

1. Sign in and verify the displayed teacher and school name.
2. Check **Assigned Classes** and **Total Students** on the dashboard.
3. Open **My Classrooms** and choose a section.
4. Find a student by roll number or name.
5. Review the student and any linked parent contacts.
6. Record the Hb value and date through **Record New Hb Test**.
7. If a tablet course is appropriate under the school's health program, choose **+ New Course**, select a reference Hb test and provide start/end dates.
8. Confirm that the course appears **and that scheduled dose rows were actually created**.
9. Check **Tablet Doses** for upcoming/due/overdue statuses and coordinate with the parent/school for dose reporting and follow-up.

**Clinical scope:** The app stores measured Hb and schedules, but the inspected teacher code does not implement a diagnostic rule or clinical recommendation for who should receive supplementation. Screening interpretation and prescribing decisions must follow the school's authorized health protocol rather than be inferred from a UI percentage or flag.

## 5. Teacher dashboard — `/teacher/dashboard`

### 5.1 Data and visible sections

On mount, the dashboard reads the teacher session, then fetches in parallel:

- `GET /teachers/me` — teacher identity and school name.
- `GET /teacher/classrooms` — assigned classes and student counts.
- `GET /teacher/students` — all students currently in assigned classes.

The profile request has its own `.catch(() => null)`, so an isolated identity-request failure can leave the teacher's name as a generic **Teacher** while the other two lists still load. Errors in classroom/student fetches display an error and a **Retry** control. The screen has pull-to-refresh. It does **not** automatically re-fetch solely because it regains focus; reload occurs on remount or refresh.

| Dashboard element | Source of its number / behavior |
| --- | --- |
| **Assigned Classes** | `classrooms.length` from assigned-class endpoint |
| **Total Students** | `students.length` from assigned-student endpoint (not every student in the school) |
| **Flagged for Follow-up** | Count of those assigned students whose `is_flagged` is true |
| **Needs attention** card | Same flagged count; **does not include missed-dose-only students** |
| **Assigned classrooms** previews | First **three** returned class records with `student_count` |
| Teacher name and school | `GET /teachers/me`, falling back to generic teacher/email display |

**Important difference from the School Admin Health report:** The teacher dashboard's **Needs attention** number only considers a manual follow-up flag. The admin's Follow-up queue also includes students with overdue scheduled doses, even when they are not flagged.

### 5.2 Actions

| Action | Destination or effect |
| --- | --- |
| **Assigned Classes** count | `/teacher/classrooms` |
| **Total Students** count | `/teacher/students` |
| **Flagged for Follow-up** count | `/teacher/students?filter=flagged` |
| **My Classrooms** | `/teacher/classrooms` |
| **Students** | `/teacher/students` |
| **Hb Tests** | `/teacher/hb-tests`, a **list** page |
| **Tablet Doses** | `/teacher/tablet-doses`, a **list** page |
| **View students** | `/teacher/students` (unfiltered) |
| **Assigned classroom card** | `/teacher/classrooms/:classroom_id` |
| **Sign Out** | Clear teacher session and return to teacher login |

If no classroom is assigned, the dashboard displays **No Classrooms Assigned** with instructions to ask the school admin to assign a section. The teacher cannot make their own assignment from here.

## 6. My Classrooms and class roster

### 6.1 My Classrooms — `/teacher/classrooms`

1. Open **My Classrooms** from the dashboard.
2. Review the list of sections assigned to the current teacher. The endpoint is filtered by **both** school and teacher IDs.
3. Each card displays a readable class/section label and enrolled student count.
4. Tap a card to open its roster.
5. Pull down to refresh or use **Retry** after a load error. **Home** returns to the dashboard.

The teacher's `GET /teacher/classrooms` endpoint explicitly computes `student_count` using a left join and `COUNT(s.student_id)`. Unlike the School Admin directory's current `GET /classrooms` response (Module 2), this teacher list **does return enrolled student totals**.

Class display format is `${grade_name} - Section ${section_name}` for structured classes; older classes display `class_name`. The server orders structured classes by grade, section and fallback class name. Note that alphabetical ordering of `Class 10` and `Class 2` is not the same as numeric grade ordering.

If no assignments exist, the page shows **No classrooms assigned**; if the request fails, it shows an error plus **Retry**.

### 6.2 Classroom detail — `/teacher/classrooms/[classroom_id]`

1. Open an assigned class.
2. Review the class label and number of enrolled students.
3. See the count of students marked **Flagged for follow-up**, if nonzero.
4. In **Student Roster**, search by student name or roll number.
5. Select a student to open their teacher-profile workflow.

The roster is sorted by roll number, then creation time. Each row shows the child's name, roll, flag if present, and a contact hint:

- **Parent contact unavailable** when the student was registered with `parent_contact_unavailable=true`.
- **Contact on file** otherwise. This is only a fallback indicator: it is computed from the boolean field, not from a fresh count of verified parent contacts.

**Error and access states:** An invalid class ID produces `400`; a class not assigned to this teacher or outside this school produces `404 Classroom not found or not assigned to you`. If access is removed by an admin after the page is opened, a fresh read no longer authorizes it. The page offers retry and return-to-classrooms navigation.

**Read-only class management:** Teachers cannot change the section, enroll or move a student, change the assigned primary teacher or delete a classroom from this screen. Such changes are performed by the School Admin Portal.

## 7. Assigned Students — `/teacher/students`

### 7.1 Search and filters

1. Open **Students** from the dashboard, class roster or records page.
2. Search by a student's full/partial name, roll number or class label.
3. Optionally choose a **classroom chip**. The available choices come from the teacher's assigned classes.
4. Enable **Show flagged** / **Flagged only** to display only students the school marked for follow-up.
5. Select any matching student card to open their profile.

The initial flagged-only state is also supported through the route query `/teacher/students?filter=flagged`; the dashboard uses this route from its follow-up count and banner.

Each student card contains name, roll number, class and an **⚑ Follow-up** badge if flagged. It also visually says **+ Record Hb result**. This text is not a separate form action; tapping the **card** opens `/teacher/students/:student_id`, where a new measurement can be entered.

**Counts:** The small result count is the **currently filtered count**, not the total number of students assigned to the teacher. The unfiltered API returns students ordered by grade, section, roll and name. It does not paginate.

**Read-only demographics and flags:** No add/edit/delete student controls or toggle flag control exists on teacher listing/profile. Teachers can see flags set by administrators but cannot change them through this UI.

### 7.2 No results and refresh

- **No students assigned:** none of the teacher's current assigned classrooms has a returned student row.
- **No matching students:** the teacher has assigned students, but search or filters exclude them.
- **Unable to load assigned students:** a request error surfaced with **Retry**.
- Pull-to-refresh re-requests the assigned student and classroom lists.

## 8. Teacher student profile — `/teacher/students/[student_id]`

The student profile is the central point for recording Hb and generating tablet courses.

### 8.1 Profile summary

The screen loads four resources in parallel:

1. `GET /teacher/students/:student_id` — student's identity/class, follow-up flag, selected parent contacts.
2. `GET /teacher/students/:student_id/hb-tests` — Hb history.
3. `GET /teacher/students/:student_id/tablet-courses` — courses for this student.
4. `GET /teacher/students/:student_id/tablet-doses` — dose rows for all the student's courses.

It shows the student's name, roll, classroom, whether contact was marked unavailable, and whether the school flagged follow-up. The **Back to Class** link returns to the student's class if possible; **Dashboard** returns home. Pull-to-refresh reloads all four resources.

If any of the four requests fails, the screen displays a load error rather than silently replacing the health history with an empty list. After a successful Hb or course write, it attempts to reload the student. A saved write followed by failed refresh is reported distinctly.

### 8.2 Parent/Guardian Information

The student API returns an embedded `parent_contacts` array of `{phone_number, relationship}` records. It contains only contacts that meet all of the following backend conditions:

- The child is in a class assigned to the requesting teacher at that school.
- The student–parent link is `verified`.
- The school–parent association is `active`.
- The parent account itself is `active`.

It can show **more than one** parent/guardian. The screen explicitly says **Parent name is not stored in the available record**, and presents phone and relationship instead. It shows **Parent contact unavailable** for students registered with that flag, or **No verified parent/guardian contact is linked** if no eligible contact is returned.

**Terminology caveat:** The interface calls these “Verified contact information”, but this query does **not** check `parents.phone_verified_at`. It verifies the **child link and school association**, not necessarily successful mobile OTP verification. Documentation should say “verified link” unless phone verification is separately established. Display of contact data should be restricted to authorized staff; redact numbers in screenshots.

## 9. Recording a hemoglobin (Hb) result

### 9.1 User walkthrough

1. From **My Classrooms** or **Students**, open an assigned student.
2. Tap **+ Record Hb** in the profile header if convenient; it scrolls down to the form.
3. In **Hemoglobin (Hb) History** → **Record New Hb Test**, enter **Hb Level (g/dL)**.
4. Enter **Test Date (YYYY-MM-DD)**; the form initially uses the device's current local calendar date.
5. Choose **Save Hb Test**.
6. Confirm **Hb test recorded successfully**, and verify the new result appears in the history after refresh.

The Hb history lists values and test dates, most recent by `test_date`, with `created_at` as a tiebreaker. A different teacher who later becomes responsible for the same class may read earlier results, because the backend scopes the read to the *current assignment*, not to `recorded_by`.

### 9.2 Input validation

| Input | Frontend rule | Backend/DB rule |
| --- | --- | --- |
| `hb_level` | Numeric text; finite value from **2.0 through 25.0**, inclusive | Cast to number; validate same 2.0–25.0 range; DB CHECK range |
| `test_date` | Actual calendar date in `YYYY-MM-DD`; impossible dates rejected | Valid date with round-trip ISO representation and same format |
| `student_id` | Comes from the selected student profile URL | Positive ID for a student currently in a class assigned to this teacher |

The app does **not** enforce a “must be today” or “cannot be future” condition on Hb dates. The UI accepts a numeric value with more than one decimal place, but the SQL column is `NUMERIC(4,1)`, so stored precision is limited to one decimal place. There is no form field for symptoms, diagnosis, height, weight, anemia category, test device, or attachment in the inspected teacher screen/API.

**Important clinical/documentation boundary:** There is no automated interpretation or cutoff-based flagging in the Hb-create endpoint. It records the numeric measurement and teacher attribution. Do not describe it as automatically diagnosing or classifying anemia.

### 9.3 Backend effect and errors

`POST /students/:student_id/hb-tests` requires a valid teacher JWT and verifies that the selected student belongs to a class currently assigned to the teacher. It inserts an `hb_tests` row with:

- `student_id` — selected child.
- `test_date` — submitted date.
- `hb_level` — submitted numeric result (DB stores one decimal place).
- `recorded_by` — **teacher ID from the authenticated JWT**, not from a user-supplied field.
- `created_at` — database timestamp.

Success: `201 {"hb_test": {...}}`. Typical errors: `400` invalid input, `404 Student not found or not assigned to you`, `401` session/role failure, and possible DB conflict or constraint errors. No edit or delete Hb-test route is exposed for teachers in the inspected API.

**Repeated measurements:** The schema does **not** declare uniqueness on `(student_id, test_date)`. Multiple Hb tests for one student/date may therefore exist, and screen lists include all returned rows. The backend contains a generic `23505`/409 handler, but it should not be interpreted as proof that one-test-per-day is enforced by the current base schema.

### 9.4 Example request

`POST /students/52/hb-tests` with `Authorization: Bearer <teacher_jwt>`:

```json
{
  "hb_level": 10.5,
  "test_date": "2026-12-01"
}
```

`52` and the date/value here are illustrative, not a real record. A successful response includes a generated test ID and the authenticated teacher's `recorded_by` ID.

## 10. Creating tablet courses and weekly dose schedules

### 10.1 Course creation walkthrough

1. Open an assigned student profile.
2. Scroll to **Tablet Supplementation Courses**.
3. Choose **+ New Course** to display **Initiate Tablet Course**.
4. If no Hb tests exist, the screen asks you to **record an Hb test first**. The form cannot create a course without a reference test.
5. Select one of the student's **reference Hb tests**, identified by test date and Hb `g/dL`.
6. Enter **Start Date** and **End Date** in `YYYY-MM-DD` format. The start date initially defaults to today's local date; end date must be supplied.
7. Ensure the end date is the same as or later than the start date.
8. Choose **Create Course & Schedule Doses**.
9. After success, review the course under the same student's history and check the generated dose dates.

The selected Hb test is `selectedTestId`; on initial load the screen selects the first available test (the backend returns Hb history newest first). Creating a course does not create or edit the Hb test; it references its existing `test_id`.

### 10.2 Data written by the course endpoint

The first request is `POST /students/:student_id/tablet-courses`:

```json
{
  "test_id": 103,
  "start_date": "2026-12-01",
  "end_date": "2026-12-22"
}
```

The API requires teacher authentication, current assignment to the student's classroom, an Hb `test_id` **belonging to this same student**, and a valid nondecreasing date range. It inserts a `tablet_courses` row containing `student_id`, `test_id`, `start_date`, `end_date`, `created_at`; response is `201 {"tablet_course": {...}}`.

**Uniqueness rule:** A student cannot have two tablet courses referencing the **same Hb test**, regardless of the proposed course date range. The API checks for an existing pair and the database has a unique key on `(student_id, test_id)`. Retrying creation with that test after a prior success returns `409 Tablet course already exists for this student and Hb test`.

There is no code-level requirement for a particular Hb threshold, diagnosis, tablet type, daily dosage, or maximum course duration. The UI should not be described as prescribing a clinically validated regimen automatically.

### 10.3 How weekly dates are generated

**Only after** the course-creation endpoint succeeds, the teacher frontend calculates an inclusive weekly schedule:

```text
dates = []
current = start_date
while current <= end_date:
    add current as YYYY-MM-DD
    current = current + 7 calendar days
```

For the illustrative course **1–22 December 2026**, the client attempts to create doses on **1, 8, 15 and 22 December**. For a same-day start/end, this produces one dose. A non-multiple-of-seven duration does not add an extra dose after the end date.

The frontend then calls `POST /tablet-courses/:course_id/tablet-doses` with:

```json
{
  "scheduled_dates": [
    "2026-12-01",
    "2026-12-08",
    "2026-12-15",
    "2026-12-22"
  ]
}
```

The API validates that `scheduled_dates` is a nonempty array of actual, distinct `YYYY-MM-DD` dates and that every date falls **within the course's start/end dates**. It checks the teacher is **currently assigned** to the relevant student and inserts all dose rows in a **single pinned database transaction**. New dose rows start with `status='scheduled'`, `taken_at=NULL` and `reported_by=NULL`.

**Critical distinction:** The backend can accept **any dates within the course period**, not exclusively weekly ones. The seven-day spacing is a **frontend-generated convention**, not a backend invariant or schema constraint.

### 10.4 Partial-success and recovery behavior

The frontend makes **two independent API writes**:

```mermaid
flowchart TD
    A["Create course"] --> B{"Course saved?"}
    B -- No --> C["Show course error"]
    B -- Yes --> D["Generate weekly dates"]
    D --> E{"Dose rows saved?"}
    E -- Yes --> F["Course and schedule visible"]
    E -- No --> G["Course exists; schedule missing"]
```

If the **dose-scheduling request fails**, the app catches that error, keeps the already-created course, closes the form and shows:

> Tablet course created, but scheduled doses could not be created.

There is **no rollback of the course** in that case. This is not the same as a wholly failed operation. The UI also provides **no “retry scheduling for this existing course” button**; attempting to recreate the course with the same Hb test triggers the duplicate-course `409` rule. Recovering requires an authorized API/maintenance workflow or an application enhancement that can schedule doses for an existing course.

The dose insertion itself is transactionally atomic: if one date conflicts or is invalid, the backend rolls back the batch rather than inserting only a subset of dates.

### 10.5 Duplicate and date errors

| Scenario | Endpoint | Result |
| --- | --- | --- |
| No Hb test selected | Frontend before course request | “Please select a reference Hb test for this course.” |
| End date before start date | Frontend and `POST /students/:id/tablet-courses` | Validation error, normally `400` |
| Hb test belongs to a different student | Course endpoint | `400 test_id must belong to this student` |
| Duplicate `(student_id, test_id)` course | Course endpoint | `409` |
| Invalid, duplicate, or outside-range dose dates | Dose scheduling endpoint | `400` or `409`, batch rolled back |
| Course belongs to another school/unassigned class | Dose scheduling endpoint | `404 Tablet course not found` |
| Schedule succeeds but profile reload fails | Frontend | Course saved message plus refresh warning; re-open/refresh for state |

**No course delete/edit:** Neither the student detail screen nor the inspected backend exposes a teacher route for changing course dates or deleting a course. Avoid recommending manual deletion or a second course as an undocumented workaround.

## 11. Viewing supplementation and recording dose completion

### 11.1 Student-level dose history

Each course under **Tablet Supplementation Courses** displays:

- Course ID, start date and end date.
- A numerator/denominator: **taken doses / total scheduled dose rows**.
- Each scheduled dose date with a derived status label.

The labels are calculated as follows, using the device's **local calendar date**:

| Stored `tablet_doses.status` | Relative scheduled date | Teacher UI label |
| --- | --- | --- |
| `taken` | Any | **Taken** |
| `scheduled` | Before today | **Overdue** |
| `scheduled` | Today | **Due today** |
| `scheduled` | Later than today | **Scheduled** |

`Overdue` and `Due today` are **display calculations**; the underlying allowed database states are `scheduled` and `taken`. The teacher profile has styling for a `missed` state, but `missed` is not a permitted stored value in the current SQL check constraint.

The teacher interface does **not** show buttons to report a dose taken. It displays status returned by the API. Parents report their authorized children's tablets through the separate parent workflow (Module 4).

### 11.2 Teacher mark-taken backend route is deliberately unavailable

A backend route exists:

```text
POST /teacher/tablet-doses/:dose_id/take
```

It checks that the dose belongs to the authenticated teacher's assigned class. If the dose does not exist for that teacher, it returns `404`; if already taken, it returns `409`. For an eligible scheduled dose, it **also returns `409` without modifying the dose**:

> Teacher dose recording is unavailable until the dose attribution schema supports teacher reporters

The reason is concrete: `tablet_doses.reported_by` is a foreign key to **`parents.parent_id`**. The backend explicitly refuses to put a teacher ID into that parent-identity column. The authorization test asserts the dose remains `scheduled` and `reported_by` remains null.

**Publication rule:** Do **not** describe “teachers can mark doses taken” as a working feature. They can create schedules and inspect statuses. Enabling teacher reporting requires a proper schema/product decision on who can report a dose and how to attribute the reporter; a UI button alone is insufficient.

### 11.3 Teacher Tablet Doses — `/teacher/tablet-doses`

This page uses shared `TeacherRecords` in `tablet` mode, querying `GET /teacher/tablet-doses`. It lists dose rows for **current assigned classrooms** in scheduled-date order, including student name, roll, class, course start/end and the status badge.

Available actions:

- Search by student name, class label or textual **dose status**.
- Filter by classrooms represented among the returned dose rows.
- Pull to refresh or use **Retry** after an error.
- Select any row to open the student's profile.

There is no mark-taken action, no bulk scheduler, no dose-date editor and no delete. A class with no dose rows is not available as a record-derived classroom filter chip even if the teacher is assigned to that class.

## 12. Hb Tests record browser — `/teacher/hb-tests`

The **Hb Tests** page uses the *same* shared records component in `hb` mode, querying `GET /teacher/hb-tests`. It lists all Hb tests associated with students currently in the teacher's assigned classrooms, most recent test date first. These may include records **originally recorded by other teachers** before reassignment.

Each item shows student, class, roll, test date and Hb `g/dL`. The record card opens that student's profile for viewing history or recording another result.

| Feature | Hb Tests page | Tablet Doses page |
| --- | --- | --- |
| API | `GET /teacher/hb-tests` | `GET /teacher/tablet-doses` |
| Row unit | **One Hb test** | **One scheduled/taken dose** |
| Summary count | Current filtered **Hb rows shown** | Current filtered **dose rows shown** |
| Search criteria | Student name, classroom or Hb numeric text | Student name, classroom or derived status label |
| Classroom chips | Only classes appearing in Hb rows | Only classes appearing in dose rows |
| Tap result | Open teacher student detail | Open teacher student detail |
| Create/edit in this page | None; Hb form is in student detail | None; course form is in student detail |

The **Classrooms represented** summary is calculated from the unfiltered records, so it does not decrease when the search or class filter removes visible items. The Hb list's summary says **Hb records shown**, not number of distinct screened students. Repeated tests for a child count separately.

## 13. Backend API contracts for teachers

These are the teacher-relevant endpoints traced in this module. All protected requests carry `Authorization: Bearer <teacher_jwt>`. Most route access requires `role=teacher`, an active teacher record and school/assigned-class ownership; the noted shared course read endpoints use a different guard (Section 14).

| Method / path | Called from | Expected response / purpose |
| --- | --- | --- |
| `POST /teachers/login` | Teacher login | Public email/password login; `token`, `teacher_id`, `school_id`, `teacher` |
| `GET /teachers/me` | Dashboard | `{ "teacher": {...} }`, including school name |
| `GET /teacher/classrooms` | Dashboard, My Classrooms, Students filters | `{ "classrooms": [...] }` with student counts |
| `GET /teacher/classrooms/:classroom_id` | Classroom details | `{ "classroom": {...} }` |
| `GET /teacher/classrooms/:classroom_id/students` | Classroom roster | `{ "students": [...] }` |
| `GET /teacher/students` | Dashboard, student directory | `{ "students": [...] }`, assigned only |
| `GET /teacher/students/:student_id` | Student profile | `{ "student": { ..., "parent_contacts": [...] } }` |
| `GET /teacher/students/:student_id/hb-tests` | Student profile | `{ "hb_tests": [...] }` |
| `GET /teacher/hb-tests` | Hb Tests list | `{ "hb_tests": [...] }` |
| `POST /students/:student_id/hb-tests` | Hb-entry form | `201 { "hb_test": {...} }` |
| `GET /teacher/students/:student_id/tablet-courses` | Student profile | `{ "tablet_courses": [...] }` |
| `POST /students/:student_id/tablet-courses` | Course creation | `201 { "tablet_course": {...} }` |
| `GET /teacher/students/:student_id/tablet-doses` | Student profile | `{ "tablet_doses": [...] }` |
| `GET /teacher/tablet-doses` | Tablet Doses list | `{ "tablet_doses": [...] }` |
| `POST /tablet-courses/:course_id/tablet-doses` | Weekly schedule creation | `201 { "tablet_doses": [...] }` |
| `POST /teacher/tablet-doses/:dose_id/take` | **No teacher UI caller** | Returns `404` or **`409`**; cannot currently complete scheduled doses |
| `GET /tablet-courses/:course_id` | **Not used by current teacher UI** | School/teacher shared course detail read; authorization caveat below |
| `GET /tablet-courses/:course_id/tablet-doses` | **Not used by current teacher UI** | School/teacher shared dose schedule read; authorization caveat below |

**School-only or parent-only operations are not teacher rights:** `POST /students`, `PATCH /students/:id`, `PATCH /teachers/:id/status`, `POST /school/parents/invitations` require a school admin; `PATCH /tablet-doses/:dose_id` is a parent reporting route. Token roles cannot be exchanged.

### 13.1 Typical response fields

**Teacher classroom:** `classroom_id`, `school_id`, `class_name`, `grade_name`, `section_name`, `created_at`, `student_count`.

**Teacher student:** `student_id`, `classroom_id`, `roll_number`, names, `is_flagged`, `parent_contact_unavailable`, `class_name`, `grade_name`, `section_name`, plus `parent_contacts` on detail.

**Hb test:** `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by`, `created_at`.

**Tablet course:** `course_id`, `student_id`, `test_id`, `start_date`, `end_date`, `created_at`.

**Tablet dose:** `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by`, plus joined student/class/course fields in teacher list endpoints.

### 13.2 Common HTTP errors

| Status | Meaning in teacher workflow | Recommended response |
| --- | --- | --- |
| `200` | Successful protected read or ordinary operation | Continue/review returned rows |
| `201` | Hb test, course or scheduled dose batch saved | Refresh and verify persisted data |
| `400` | Invalid value, malformed ID/date, duplicate dates, unsupported input | Correct input; check expected date and measurement format |
| `401` | Missing/expired JWT, inactive teacher or wrong role | Sign in again; ask admin to check active status |
| `404` | Student/class/course not found or no longer assigned | Confirm current class assignment and selected ID |
| `409` | Duplicate course/test association or duplicate dose date; teacher dose-taking unsupported | Do not blindly retry writes; check whether a course already exists |
| `5xx` / network | API/DB unavailable | Retry reads; confirm status of writes before resubmitting |

**Caution with retries:** A timeout between saving the course and saving the doses may create an incomplete course. Check course/dose existence before retrying any part of a write process; do not create another course linked to the same Hb test as a “fix”.

## 14. Security, access boundaries and parent data

### 14.1 Teacher authorization guard

`requireTeacherAuth` first verifies the JWT and role `teacher`, positive `school_id` and `teacher_id`, then loads the teacher row scoped to that school and requires `is_active=true`. Each assigned-class API adds a further `c.school_id = token.school_id AND c.teacher_id = token.teacher_id` restriction.

This means:

- Teacher A cannot read **Teacher B's assigned student** through `/teacher/students/:id`, even when both belong to the same school.
- A deactivated teacher fails subsequent protected requests, even if an earlier JWT has not passed its expiry date.
- Reassigning a class immediately changes which teacher can query that class through teacher-scoped routes.
- School admins and parents cannot call `/teacher/...` routes using their non-teacher JWT.
- The backend supplies `recorded_by` on Hb creation from the authenticated teacher identity, preventing attribution via an arbitrary client-supplied teacher ID.

### 14.2 Cross-classroom course-read caveat

Two **shared course read endpoints** check teacher activity and **school ownership of the course**, but do not require `c.teacher_id = req.teacher_id`:

- `GET /tablet-courses/:course_id`
- `GET /tablet-courses/:course_id/tablet-doses`

Therefore an authenticated teacher who knows another course ID **within the same school** may be able to retrieve that course and its dose schedule, even when the student belongs to a classroom assigned to a different teacher. This follows from the SQL's school-only filter; it is a **source-level authorization gap requiring a dedicated test**, not a verified exploitation report. The current teacher UI uses the more restrictive `/teacher/students/:student_id/...` routes, but direct API access should not be assumed to honor the UI's boundaries.

The dedicated `GET /teacher/...` list/detail routes and course **write** endpoints do enforce current teacher assignment.

### 14.3 Parent contact data

The teacher may view phone numbers and relationships for eligible parents of assigned students. The SQL checks verified child linkage, active school association and active parent status. It does **not** require `parents.phone_verified_at` to be non-null, so documentation must not conflate eligible teacher-visible contact with completed OTP verification.

Teachers cannot invite parents, change their relationship, approve links or revoke parent access from their screens. Those operations are School Admin/Parent workflows.

Use fictional names and phone numbers in the future documentation website, and redact real student-level health information and parent contacts in screenshots.

## 15. Database associations and constraints

```mermaid
erDiagram
    SCHOOLS ||--o{ TEACHERS : employs
    TEACHERS o|--o{ CLASSROOMS : assigned
    CLASSROOMS ||--o{ STUDENTS : enrolls
    STUDENTS ||--o{ HB_TESTS : has
    TEACHERS ||--o{ HB_TESTS : records
    HB_TESTS ||--o{ TABLET_COURSES : references
    STUDENTS ||--o{ TABLET_COURSES : receives
    TABLET_COURSES ||--o{ TABLET_DOSES : contains
    PARENTS o|--o{ TABLET_DOSES : reports
```

| Table | Teacher-relevant fields | Constraint or meaning |
| --- | --- | --- |
| `teachers` | `teacher_id`, `school_id`, `is_active`, name/email | Active school teacher required; `is_active` added in migration 001 |
| `classrooms` | `school_id`, `teacher_id`, grade/section/name | Assignment determines access; grade/section added in migration 005 |
| `students` | `classroom_id`, roll, names, `is_flagged`, `parent_contact_unavailable` | School-managed enrollment and flags; contact flag added in migration 004 |
| `student_parents`, `school_parents`, `parents` | Link status, association status, phone, relationship | Determine teacher-visible contacts; school link migration 002 |
| `hb_tests` | `student_id`, `test_date`, `hb_level`, `recorded_by` | Hb is `NUMERIC(4,1)`, 2.0–25.0 check; recording teacher FK |
| `tablet_courses` | `student_id`, `test_id`, `start_date`, `end_date` | `(student_id, test_id)` unique; end date >= start date |
| `tablet_doses` | `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | `(course_id, scheduled_date)` unique; `status` only scheduled/taken |

**Dose attribution limitation:** `tablet_doses.reported_by` references `parents(parent_id)`; its CHECK requires a reporter ID and `taken_at` for every taken dose, and requires both null for scheduled doses. That structural choice currently blocks safe teacher-attributed dose reporting.

**Dependency order:** First establish teacher and classroom/student records, then add an Hb test, then create a course referencing the test, and finally create dose rows referencing the course. These are actual foreign-key dependencies, not simply a visual screen order.

## 16. Known limitations and source-review findings

These findings are grounded in the pinned source, but have **not been reproduced against a running instance**. Keep them in the documentation's review log and revisit after code changes.

| Priority | Area | Observed behavior or concern | Source and verification task |
| --- | --- | --- | --- |
| High | Course scheduling consistency | Course and weekly doses save in two separate requests; a failed second write leaves a saved course without doses, and UI has no recovery button. | `students/[student_id].jsx`; test controlled failure between writes |
| High | Teacher course read isolation | Shared `GET /tablet-courses/:id` and `/tablet-courses/:id/tablet-doses` check same-school ownership, **not teacher assignment**. | `index.js` shared routes; test same-school unassigned course ID |
| High | Teacher dose completion | `POST /teacher/tablet-doses/:id/take` always returns `409` for an eligible scheduled dose because `reported_by` only permits a parent FK. | Route and schema constraint; design reporter attribution before enabling |
| Medium | Course recovery after schedule failure | Duplicate `(student,test)` constraint prevents re-creating same course; UI cannot add doses to an existing course independently. | Course creation form and unique index |
| Medium | Contact verification wording | Teacher screen calls contacts verified, but query checks relationship/association, not `phone_verified_at`. | `GET /teacher/students/:id` query; clarify label/privacy |
| Medium | Dashboard follow-up definition | Dashboard counts only `is_flagged`; missed-dose-only students are omitted from its Needs attention card. | Dashboard vs School Admin reports; align if product intends broader follow-up |
| Medium | Hb measurement precision | UI allows multiple decimals; DB stores one decimal (`NUMERIC(4,1)`) without UI rounding warning. | Hb form and SQL schema; display precision rule |
| Medium | Hb date/rules | No future-date prohibition and no automatic clinical threshold/flagging; avoid implying validated diagnosis. | Hb form/API; confirm intended program policy |
| Low | Profile request errors | Teacher dashboard swallows `GET /teachers/me` failures and may use generic identity while lists load. | Dashboard `.catch(() => null)` |
| Low | Assigned-class ordering | Grades are ordered lexicographically by text (`Class 10` may precede `Class 2`). | `GET /teacher/classrooms`; prefer explicit numeric grade sort |
| Low | Course date generation timezone | Client parses ISO dates then calls local `setDate` to add seven days; DST/timezone transitions could affect serialized output. | Course scheduler; test timezones and boundary dates |
| Informational | Records pages | Hb Tests and Tablet Doses are list views; their headings/subtitles can imply writing, but writes live only in student profile. | `teacher-records.jsx` and two wrapper routes |
| Informational | Missing teacher editing | No teacher student CRUD, course edit/delete, Hb edit/delete, flag changes or teacher password reset UI. | Teacher route files and API inventory |

**Additional cross-role issue from Module 2:** school revocation blocks several parent read queries, but the parent dose-marking mutation currently lacks the school-association condition. That finding is tracked in Module 2 and should be tested during the later Parent Portal and security review; it is not a teacher action.

## 17. Troubleshooting guide for teachers

| Issue | Likely explanation | What to do |
| --- | --- | --- |
| Cannot log in | Wrong credentials, inactive account or ambiguous email across schools | Verify with school admin; provide School ID when required |
| No classrooms assigned | Admin has not assigned this teacher to a section | Ask admin to assign the appropriate section |
| A student is missing | Child is in a different class, or assignment changed | Check current assigned roster with school admin |
| “Student not found or not assigned to you” | ID invalid or the current class is no longer assigned | Open via your current Students/Classrooms list |
| No verified parent contact | Contact marked unavailable; relationship unverified, school association inactive, or parent inactive | Ask school admin to check family link status |
| Hb form rejects measurement | Not a numeric 2.0–25.0 value or invalid date | Check units and YYYY-MM-DD date; do not alter clinical result to bypass validation |
| Hb row saved but not shown | Follow-up refresh failed | Retry/reopen the student; avoid blindly submitting a duplicate test |
| “Record an Hb test first” when creating course | Student has no reference Hb test | Record a legitimate result before course creation |
| “Tablet course already exists for this student and Hb test” | A course already references selected test | Review existing course; don't create duplicate as a workaround |
| Course visible with no dose dates | The separate schedule request may have failed | Inform admin/support; use an authorized recovery process |
| Teacher cannot mark dose taken | Feature deliberately unavailable due to parent-only attribution schema | Use authorized parent workflow; do not call the blocked route repeatedly |
| Dose marked Overdue | Scheduled date passed and status is still `scheduled` | Review with family/school; the label alone does not establish whether a dose was actually administered |
| Session expired | JWT expired or teacher deactivated | Sign in again; ask admin to check active status if login still fails |

## 18. Quality-assurance and screenshot checklist

### 18.1 User-facing screenshot plan

Use **synthetic student health data and fictional phone numbers**. Capture exact production-build labels and responsive states before publishing.

- [ ] Teacher login with and without optional School ID; invalid credentials and inactive account.
- [ ] Dashboard with assigned classes/students, flagged students, no-assignment state, error and retry.
- [ ] My Classrooms showing multiple grades/sections and accurate student counts.
- [ ] Classroom detail with roster, roll order, flags, contact hint, empty roster and search.
- [ ] Students directory with name/roll/class search, classroom chips and flagged-only route.
- [ ] Student profile with one verified parent, multiple contacts, and unavailable-contact states.
- [ ] Hb-entry form blank, invalid, successful submission and multi-test history.
- [ ] New Course form with no Hb tests, selected reference test, valid dates and schedule preview after creation.
- [ ] Course with scheduled, overdue, due-today and taken dose labels.
- [ ] Hb Tests and Tablet Doses list pages, search and empty states.
- [ ] Profile/course write success followed by failed refresh; scheduling partial failure.
- [ ] Sign-out and expired-session routing.

### 18.2 Safe technical verification tasks

- [ ] Use a **dedicated isolated test database** (`TEST_DATABASE_URL` different from `DATABASE_URL`), never production.
- [ ] Validate an active assigned teacher sees only intended classes and students through `/teacher/...` routes.
- [ ] Validate inactive teacher tokens are rejected after admin deactivation.
- [ ] Validate school and parent tokens are rejected at teacher-only endpoints.
- [ ] Test unknown/out-of-school/unassigned student IDs on all teacher read and write routes.
- [ ] Test same-school **unassigned** course IDs against the two shared course-read endpoints.
- [ ] Test verified contact list behavior with and without `phone_verified_at` and association state.
- [ ] Test numeric Hb bounds, precision, impossible/future dates, duplicates and teacher attribution.
- [ ] Create a course with a valid reference test; verify duplicate-test conflict and invalid date range.
- [ ] Verify inclusive weekly generation for 0-day, 1-week and non-multiple-of-seven durations.
- [ ] Inject a failure in the second write; verify course remains, doses do not, and no UI recovery is possible.
- [ ] Verify dose schedule batch rolls back on one duplicate/out-of-range date.
- [ ] Verify `POST /teacher/tablet-doses/:id/take` returns 409 **without mutating** an eligible scheduled dose.
- [ ] Check record-browser counts vs distinct student counts and teacher reassignment behavior.
- [ ] Test local date/DST and server `CURRENT_DATE` consistency where relevant.

The repository includes an `authorization.test.js` suite for teacher assignment/role boundaries, Hb input validation, parent-contact visibility and deliberately blocked teacher dose reporting. The suite **skips database-dependent tests unless `TEST_DATABASE_URL` is set to a distinct dedicated database**. No such tests were executed during this documentation-only review.

## 19. Source files and exact traceability

Every link points at the pinned revision `edd63cc`.

### 19.1 Teacher frontend files

| Source | Behavior reviewed |
| --- | --- |
| [`teacher/_layout.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/_layout.jsx) | Hidden stack headers and teacher route shell |
| [`teacher/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/login.jsx) | Login with optional school ID; also documented in Module 1 |
| [`teacher/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/dashboard.jsx) | Summary counts, errors, links, assignment previews, logout |
| [`teacher/classrooms.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/classrooms.jsx) | Assigned classroom directory, counts and refresh |
| [`teacher/classrooms/[classroom_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/classrooms/%5Bclassroom_id%5D.jsx) | Assigned classroom detail, student roster, flags and contact hint |
| [`teacher/students.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/students.jsx) | Assigned student search, classroom filter, flagged-only state |
| [`teacher/students/[student_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/students/%5Bstudent_id%5D.jsx) | Student detail, parent contacts, Hb recording, course and weekly dose creation, statuses |
| [`teacher/hb-tests.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/hb-tests.jsx) | `TeacherRecords mode="hb"` wrapper |
| [`teacher/tablet-doses.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/teacher/tablet-doses.jsx) | `TeacherRecords mode="tablet"` wrapper |
| [`components/teacher-records.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/components/teacher-records.jsx) | Shared Hb/dose browsers, status labels, filters and navigation |
| [`lib/teacher-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/teacher-api.js) | API wrappers, stored session, error conversion, class labels |

### 19.2 Backend, schema and tests

| Source | Behavior reviewed |
| --- | --- |
| [`index.js` L186–278](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L186-L278) | JWT verification and teacher role/active guard |
| [`index.js` L655–747](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L655-L747) | Teacher login, multi-school email selection, 7-day JWT |
| [`index.js` L748–881](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L748-L881) | Teacher profile, assigned classrooms/students, parent contact lookup |
| [`index.js` L882–1017](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L882-L1017) | Hb/course/dose reads, blocked teacher mark-taken endpoint |
| [`index.js` L2316–2450](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2316-L2450) | Hb creation, authorization, validation, attribution |
| [`index.js` L2451–2668](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2451-L2668) | Tablet course creation, Hb link and unique course rule |
| [`index.js` L2669–2886](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2669-L2886) | Shared course read and dose insertion transaction |
| [`index.js` L2887–3050](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2887-L3050) | Shared dose reads and parent/teacher/school role paths |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia_tracker_schema.sql) | Hb precision/constraints, course/dose uniqueness and reporter FK |
| [`001_add_teacher_active_status.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | Teacher account activation/deactivation field |
| [`002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/002_school_parent_associations.sql) | Active school-parent association and verified-link timestamps |
| [`004_student_parent_contact_availability.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/004_student_parent_contact_availability.sql) | Parent contact unavailable flag for rosters/profiles |
| [`005_classroom_grade_sections.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/005_classroom_grade_sections.sql) | Structured class/section names |
| [`test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/authorization.test.js) | Teacher scope/role, Hb validation, contacts, dose-attribution conflict tests |

### 19.3 Cross-module follow-ups

- **Module 4 — Parent Portal:** Parent OTP and verified-child selection, invitation acceptance, due doses, reporting `taken`, and notification handling.
- **Module 5 — End-to-end workflow:** State transition from school enrollment and teacher Hb measurement to course/dose creation, parent reporting and school follow-up.
- **Module 6 — Database:** All primary/foreign keys, migrated schema, timestamps, constraints and attribution redesign possibilities.
- **Module 7 — Full backend reference:** Full endpoint-by-endpoint schemas, errors, authentication and negative test cases.
- **Module 9 — Testing/security/maintenance:** Safe execution of authorization tests, missing schedule recovery and cross-classroom data access review.

---

**Module 3 checkpoint:** Teacher Portal screens, shared records component, API wrappers, relevant backend endpoints, schema and authorization tests reviewed at commit `edd63cc`. Documentation is based on source; no application files, database rows or running deployments were changed. **Next module: Parent Portal, only after user approval.**
