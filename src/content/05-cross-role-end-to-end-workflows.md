# Module 5 — Cross-Role End-to-End Workflows

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned source commit:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302) — reviewed 30 November 2026  
> **Status:** End-to-end behavior traced from source code. No end-to-end device run, screenshots, SMS delivery, or database-mutating integration run was performed for this chapter.  
> **Audience:** Project evaluators, school administrators, teachers, parents, documentation writers, testers, developers.  
> **Read alongside:** [01 — Authentication and Role Selection](./01-authentication-and-role-selection.md) · [02 — School Admin Portal](./02-school-admin-portal.md) · [03 — Teacher Portal](./03-teacher-portal.md) · [04 — Parent Portal](./04-parent-portal.md).

This is the **master workflow chapter** explaining how the app's three roles interact and how one student's records move from enrollment, to hemoglobin (Hb) measurement, to a tablet course and scheduled doses, to a parent's report, to school follow-up. It documents **actual current implementation**, including incomplete handoffs and failure states. The process is not a built-in multi-role wizard or a clinically automated treatment protocol.

## 1. At a glance: who does what?

| Responsibility | School Admin | Teacher | Parent/Guardian |
| --- | --- | --- | --- |
| Register school and manage school account | **Owns** | No | No |
| Create/deactivate teacher accounts | **Owns** | No | No |
| Create classes/sections and assign teachers | **Owns** | Views assigned only | No |
| Enroll and edit students | **Owns** | Views assigned only | Views verified linked only |
| Manage school-parent invitations and school access | **Owns invitation/revocation** | No | **Accepts/declines invitations** |
| Link/approve a parent-child relationship | **Creates/approves**, with UI gap for one creation step | No | **Confirms/declines pending request** |
| Record Hb result | **Views** | **Creates** for assigned students | **Views** for verified children |
| Start supplementation course and generate doses | **Views** | **Creates** for assigned students | **Views** |
| Report tablet taken | **Views** | **Views**; backend teacher-report action currently unavailable | **Marks `scheduled` dose `taken`** |
| Flag student for follow-up | **Changes flag** | **Views flag** | No follow-up flag UI |
| See school-wide reports and follow-up queue | **Owns** | Own-class record browsers and summaries only | Own verified children's records only |

**Most important division:** The teacher **records the Hb measurement and creates the schedule**; the parent **reports dose completion**; the school admin **oversees enrollment, permissions, monitoring and follow-up**. Parent dose reporting is not independently verified by the teacher, and no doctor/clinician role or automatic clinical decision is implemented in these workflows.

## 2. End-to-end system map

```mermaid
flowchart TD
    A["Admin creates school"] --> B["Admin creates teacher and class"]
    B --> C["Admin enrolls student"]
    C --> D["Teacher records Hb"]
    D --> E["Teacher creates course"]
    E --> F["Teacher generates doses"]
    F --> G["Parent reports a taken dose"]
    G --> H["Admin reviews reports / follow-up"]
    C --> I["Parent access established"]
    I --> G
```

The chart represents dependencies and role handoffs, not a strict API transaction: parent access can be established before or after Hb measurement/course scheduling. A school can enroll students without a parent contact, and teachers can record Hb even if no parent is yet linked. A course must reference an existing Hb test; schedule creation depends on the newly created course; a parent must have verified child access to use the normal reporting UI.

### 2.1 Source-of-truth layers

- **Frontend (Expo Router/React Native):** route navigation, forms, selections, local-date labels, weekly-date generation, refresh/retry behavior.
- **Express API:** role authentication, school/classroom/parent-link checks, input validation, inserts/updates and reports.
- **PostgreSQL:** stable identifiers, foreign keys, uniqueness, status constraints, relation rows, timestamps. The full schema and migration review belongs to Module 6.
- **AsyncStorage:** separate saved session tokens by role; not the source of truth for enrollment, Hb, courses or reported doses.

## 3. Prerequisites before a complete demonstration

For a **working synthetic-data demonstration**, confirm:

1. API and PostgreSQL are running against a **development or dedicated test database** with base schema and migration files applied in order.
2. A school account exists and its admin is signed in.
3. A teacher account exists, is `active`, and is assigned to a section.
4. At least one student is enrolled in that section.
5. For the parent reporting branch: a parent exists under a normalized `+91` mobile number, has a **verified** student-parent link, **active** school-parent association, `status='active'`, and has verified their phone by OTP.
6. OTP delivery is configured in the relevant environment. Use mock/development settings for synthetic tests; production is designed for configured Twilio SMS.
7. No real student's name, Hb results, phone number or token is used in screenshots, sample payloads or screenshots of dashboard reports.

**Not a prerequisite for Hb recording:** Parent registration and OTP are not required for the teacher to create the student's Hb record. **Not a prerequisite for student enrollment:** A teacher assignment is not mandatory when the admin creates a classroom; however, the teacher cannot work on an unassigned class until assigned.

## 4. Workflow A — School and teaching structure setup

### 4.1 School Admin creates or signs into a school

**UI:** Role Selection → **School admin** → `/school/register` (new school) or `/school/login` (existing school).

1. Enter school name, email and password. The API requires a password of at least **eight characters** at school registration.
2. `POST /schools` stores a school row and bcrypt password hash. It returns a **7-day JWT** containing `role:'school'`, `school_id` and the session version.
3. Subsequent `POST /schools/login` authenticates the school and returns a token. The frontend stores the school token under `token` and school ID under `school_id`.
4. School dashboard retrieves profile, teachers, classrooms, students, school report and Hb list; it is a management entrypoint, not an editable screening form.

**Backend dependency:** School-owned teacher/classroom/student routes require the school JWT. Their queries restrict resources using `req.school_id`, normally through the student's classroom.

### 4.2 Admin creates teacher credentials

**UI:** `/school/teachers` → **+ Add teacher**.

1. Supply teacher first and last name, email and temporary password.
2. `POST /teachers` stores a teacher linked to the current school (`teachers.school_id`), `is_active=true` and bcrypt-hashed password.
3. The frontend checks a password length of eight characters; the backend creation handler only checks that the password is nonempty. This is a frontend/backend validation inconsistency.
4. The teacher can later use `/teacher/login`, email/password and optional school ID. If the same email matches active teachers in multiple schools, the school ID is required to disambiguate.
5. The admin can deactivate/reactivate the teacher; `requireTeacherAuth` checks activity on protected teacher routes.

**Handoff:** The admin must securely communicate credentials through an external approved method. These screens do **not** automatically email teacher invitations.

### 4.3 Admin creates a classroom and assigns the teacher

**UI:** `/school/classrooms` → **+ Add class** (or create another section from classroom details).

1. Select `Class 1` through `Class 12` and enter a valid section such as `A`.
2. Select an **active teacher** belonging to that school, or leave unassigned temporarily.
3. `POST /classrooms` inserts classroom with `school_id`, optional `teacher_id`, generated `class_name`, grade and section.
4. Existing classroom assignments can be changed with `PATCH /classrooms/:classroom_id`.
5. On login/refresh, the assigned teacher's `GET /teacher/classrooms` and `GET /teacher/students` lists reflect **current assignment** (`c.teacher_id=req.teacher_id`).

**Key behavior:** A teacher account alone grants no student's write access. Hb/course/scheduling writes depend on a student's class being **currently assigned** to that teacher. Teacher reassignment changes which teacher can record future measurements, but does not delete or rewrite historical test records.

### 4.4 Setup API handoff table

| Step | Actor | UI route | API | New/changed persistent object |
| --- | --- | --- | --- | --- |
| Register | School Admin | `/school/register` | `POST /schools` | `schools` |
| Sign in | School Admin | `/school/login` | `POST /schools/login` | JWT/session only |
| Create teacher | School Admin | `/school/teachers` | `POST /teachers` | `teachers` (`is_active=true`) |
| Create classroom | School Admin | `/school/classrooms` | `POST /classrooms` | `classrooms` |
| Assign/reassign | School Admin | Classroom directory/detail | `PATCH /classrooms/:id` | `classrooms.teacher_id` |
| Sign in | Teacher | `/teacher/login` | `POST /teachers/login` | JWT/session only |
| See assigned class | Teacher | `/teacher/classrooms` | `GET /teacher/classrooms` | Read; no mutation |

## 5. Workflow B — Enroll the student

**UI:** School Admin → `/school/students` → **+ Add student**.

1. Choose a classroom in the current school.
2. Enter the student's first/last name and a **positive** roll number; the roll is unique **within that classroom**.
3. Either supply a parent mobile number and relationship (**Mother**, **Father**, **Guardian**, or **Other**) or explicitly mark **Parent contact unavailable**.
4. Save. `POST /students` checks all required fields and school ownership of the classroom.
5. The API inserts the student in a **pinned PostgreSQL transaction**. If parent contact was provided, it also creates/reuses a parent identity and inserts the necessary school- and child-link rows before committing.
6. Teacher's assigned-student list will contain that student on its next load/refresh, provided the class is assigned to that teacher.

The `parent_contact_unavailable` Boolean was introduced in migration 004. **Without contact:** the student exists, but no parent identity/link is created by the enrollment action; teacher screening can proceed, and no parent can yet see that child just from the student record. **With contact:** continue to §6 Path A.

### Enrollment result example (synthetic)

```http
POST /students
Authorization: Bearer <school-jwt>
Content-Type: application/json
```

```json
{
  "classroom_id": 3,
  "roll_number": 7,
  "first_name": "Demo",
  "last_name": "Student",
  "parent_phone": "+919876543210",
  "relationship": "Guardian"
}
```

The response returns `student.student_id` for subsequent Hb-test/course operations and, if parent contact was supplied, `parent_contact.parent_id`. **Source discrepancy:** the response says `parent_contact.status:"pending"` even though the database transaction writes `student_parents.status='verified'`. Do not use that response status as the stored relationship's truth.

Potential blockers: missing classroom (`404`), duplicate `(classroom_id,roll_number)` (`409`), invalid phone or missing required contact-unavailable choice (`400`), and missing latest migration (`503`). The transaction rolls back on creation failure.

## 6. Workflow C — Make the parent eligible to see the child

The project supports **two materially different access paths**. This section explains them together so the final documentation website cannot accidentally imply the same approvals apply universally.

### 6.1 Path A: immediately verified link during student enrollment

```mermaid
flowchart TD
    A["Admin enrolls child with parent phone"] --> B["Parent identity created / reused"]
    B --> C["School association active"]
    C --> D["Child link verified immediately"]
    D --> E["Parent verifies phone by OTP"]
    E --> F["Child appears in parent dashboard"]
```

Actual database effects of `POST /students` with `parent_phone`:

1. `parents`: create/reuse row using normalized, globally unique Indian phone number.
2. `school_parents`: insert `status='active'` or update existing association **to active**; set accepted timestamp if not already set.
3. `student_parents`: insert `(student_id,parent_id)` with `status='verified'`, `parent_accepted_at=now()`, `school_confirmed_at=now()`.
4. Parent's successful OTP verification populates `parents.phone_verified_at` if unset.
5. `GET /parents/me/students` can return the child once the parent account is active and all three link/association/phone conditions are met.

**There is no separate parent click to accept that child relationship in this Path A.** The database records acceptance timestamps during school enrollment. This is an explicit source behavior and a consent-policy review point, not evidence that consent was obtained independently.

**Additional cross-role source finding:** Because student enrollment's association upsert unconditionally writes `status='active'`, an existing **revoked or declined** school-parent association for the *same phone* can be reactivated by enrolling another student with that phone. A previously verified link at that school may then again satisfy parent read gates. This needs an intentional business rule and dedicated authorization test; do not assume revocation is durable across new enrollment.

### 6.2 Path B: school invitation plus two-stage child verification

| Order | Actor | Trigger / endpoint | Actual resulting state |
| --- | --- | --- | --- |
| 1 | School Admin | **Invite parent**, `POST /school/parents/invitations` | `school_parents='pending'`; parent may be newly created |
| 2 | Parent | Login via phone OTP | `parents.phone_verified_at` set; JWT issued; no child permission granted yet |
| 3 | Parent | **Accept** invitation, `PATCH /parents/me/school-invitations/:school_id` | `school_parents='active'` |
| 4 | School-authorized API client | `POST /students/:student_id/parents` | `student_parents='pending'` |
| 5 | Parent | **Confirm** child link, `PATCH /parents/me/students/:student_id/accept` | `parent_accepted_at` populated; link usually stays `pending` |
| 6 | School Admin | **Confirm student link**, `PATCH /students/:student_id/parents/:parent_id` | `status='verified'`; `school_confirmed_at` populated |
| 7 | Parent | Refresh verified children | Child becomes visible if all authorization gates pass |

```mermaid
flowchart TD
    A["School invitation pending"] --> B{"Parent accepts?"}
    B -- "Yes" --> C["School association active"]
    B -- "No" --> X["Association declined"]
    C --> D["School/API creates pending child link"]
    D --> E["Parent confirms child"]
    E --> F["School verifies child link"]
    F --> G["Parent sees records"]
```

**UI gap at step 4:** School Admin's `/school/parents` page can invite parents and confirm *already pending* child links, but **does not offer an action to create a new pending student-parent link**. That operation exists in the backend only. Therefore a clean Path B cannot be completed entirely using the existing app screens. Demonstrations should use Path A for the fully UI-driven happy path, or state openly that a controlled API operation created the Path B pending link.

**Invitation does not send an SMS invitation.** The school invitation API only persists records; the parent separately initiates an OTP request. A generic OTP response saying it was requested is not proof of SMS delivery.

**Parent decline discrepancies:** A declined **school invitation** remains `declined` and the same invitation API only resets `revoked` associations to `pending`, so a declined invitation cannot currently be restored via that normal re-invite call. A declined **child link**, however, has no declined database status at all: `{accepted:false}` clears acceptance and leaves `status='pending'`, so it can reappear in the parent dashboard despite a “declined” message.

### 6.3 Access is decided by state, not only by login

The parent needs a valid parent JWT and active account plus:

| Gate | Required value | If missing |
| --- | --- | --- |
| Parent phone ownership | `parents.phone_verified_at IS NOT NULL` | No eligible child record read |
| School membership | `school_parents.status='active'` for child's classroom's school | Child absent or child-data `404` |
| Child relationship | `student_parents.status='verified'` for parent and child | Child absent or child-data `404` |

The parent may be linked to **multiple children and multiple schools**. These checks are repeated on the parent child list, Hb/course reads, and the parent branch of the shared student-dose GET. The parent dose **PATCH** has an important missing school-membership check (§13).

## 7. Workflow D — Teacher records a hemoglobin test

**Starting state:** Student exists in a class currently assigned to the active, logged-in teacher. Parent access is optional at this stage.

1. Teacher opens `/teacher/students` or `/teacher/classrooms`, selects the student, and opens `/teacher/students/[student_id]`.
2. Teacher enters **Hb Level (g/dL)** and **Test Date (YYYY-MM-DD)** under **Record New Hb Test**.
3. Frontend and server validate the date and a numeric Hb value between **2.0 and 25.0 g/dL**. The date can be in the past or future; there is no code-level “today only” rule.
4. `POST /students/:student_id/hb-tests` verifies `c.school_id` and `c.teacher_id` against the teacher JWT, then inserts `hb_tests` with server-derived `recorded_by`.
5. Response `201 {hb_test:{...}}` includes a new `test_id`. The teacher student profile reloads Hb history.
6. School Admin can see the result in the student's profile, school-wide Hb records and School Health Reports on subsequent load/refresh. A verified parent sees it under the selected child's **Hb test history** on refresh.

**Data travels through one shared Hb record.** The teacher's test creation, school-admin display and parent display query the same `hb_tests` table, albeit through role-specific access endpoints. No separate “send result to parent” message/notification is invoked by the Hb creation route.

### Hb handoff matrix

| Actor | Action / view | Endpoint | Scoping |
| --- | --- | --- | --- |
| Teacher | Create Hb result | `POST /students/:id/hb-tests` | Current assigned classroom only |
| Teacher | Review child history | `GET /teacher/students/:id/hb-tests` | Current assigned classroom only |
| School Admin | Review child's Hb history | `GET /students/:id/hb-tests` | School-owned student |
| School Admin | See school-wide readings | `GET /hb-tests` | School-owned students |
| Parent | Review verified child's Hb history | `GET /parents/me/students/:id/hb-tests` | Verified child + active school association + verified phone |

`hb_tests.hb_level` is PostgreSQL `numeric(4,1)`, so the stored value has **one decimal place** even when the frontend accepts more decimal precision. Repeated tests are allowed by the declared base schema; a row count is not necessarily a count of distinct screened children.

**Not implemented:** An Hb threshold automatically creating an anemia diagnosis, automatically flagging the student, automatically initiating a course, or automatically notifying the parent. These are explicit human/role decisions in the present workflow.

## 8. Workflow E — Teacher starts a tablet course

**Starting state:** An Hb test exists for this student. The teacher remains assigned to the student's classroom.

1. From the teacher's student profile select **+ New Course**.
2. Choose one of that student's Hb tests as the **reference test** (`test_id`). The newest loaded test is normally preselected.
3. Enter `start_date` and `end_date`, both actual `YYYY-MM-DD` dates, with end on/after start.
4. Press **Create Course & Schedule Doses**.
5. Frontend sends the **first write**: `POST /students/:student_id/tablet-courses` with `test_id,start_date,end_date`.
6. The API confirms current teacher assignment, the Hb test's belonging to this same student, valid date range, and no existing course with `(student_id,test_id)`.
7. The API inserts one `tablet_courses` row and responds with `course_id`.

Example (**synthetic**):

```json
{ "test_id": 55, "start_date": "2026-12-01", "end_date": "2026-12-22" }
```

**Important:** Creating a course **does not itself create the doses on the server**. The frontend begins a second API operation after the course was committed; that is the next workflow. The Hb result does not force a course: no minimum Hb threshold or treatment rule is enforced by this course-creation endpoint. The school's authorized clinical protocol remains the source of decisions on supplementation.

### Course rules that affect the handoff

- A course references an existing `hb_tests.test_id` from the **same student**.
- The pair `(student_id,test_id)` is unique. A second course tied to the same Hb test returns `409`, even with different proposed dates.
- A student may have courses linked to **different** Hb tests; there is no general one-course-per-student restriction.
- Course date range must be nondecreasing, but the endpoint does not enforce a fixed treatment duration or specific medication.
- Course start/end alone do not tell whether the student received any tablets or whether individual dose rows were successfully inserted.

## 9. Workflow F — The weekly schedule is generated and saved

### 9.1 Date-generation algorithm

After the first course request returns a `course_id`, the teacher frontend constructs dates from start through end **inclusive** in seven-day increments:

```text
scheduled_dates = []
date = start_date
while date <= end_date:
    scheduled_dates.push(date)
    date = date + 7 calendar days
```

For the example **1–22 December 2026**:

| Dose sequence | Scheduled date | Initial persisted state |
| --- | --- | --- |
| 1 | 2026-12-01 | `scheduled` |
| 2 | 2026-12-08 | `scheduled` |
| 3 | 2026-12-15 | `scheduled` |
| 4 | 2026-12-22 | `scheduled` |

### 9.2 Second write and database behavior

Frontend sends:

```http
POST /tablet-courses/9/tablet-doses
Authorization: Bearer <teacher-jwt>
Content-Type: application/json
```

```json
{
  "scheduled_dates": ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"]
}
```

The backend:

1. Confirms the teacher JWT, teacher's current assignment to the course's student's classroom and the course's school.
2. Rejects empty arrays, malformed dates, repeated dates and any date outside the course start/end.
3. Begins a **single pinned transaction** for inserting every provided `tablet_doses` row.
4. Uses database defaults: `status='scheduled'`, `taken_at=NULL`, `reported_by=NULL`.
5. Commits and returns `201 {tablet_doses:[...]}`. A duplicate `(course_id,scheduled_date)` causes conflict and rollback of that batch.

Seven-day spacing is a **frontend convention**, not an API or database invariant. A separate authorized API caller could submit a different valid set of dates within the same course period.

### 9.3 Partial-success failure branch

```mermaid
flowchart TD
    A["Save tablet course"] --> B{"Course saved?"}
    B -- "No" --> X["No new course or dose schedule"]
    B -- "Yes" --> C["Submit weekly dose dates"]
    C --> D{"Doses saved?"}
    D -- "Yes" --> E["Course and doses ready"]
    D -- "No / uncertain" --> F["Course exists; verify dose rows"]
```

This is a central cross-role reliability limitation:

- The two calls are **not** one atomic multi-request transaction.
- When the first call succeeds and the second appears to fail, the course remains saved. The weekly rows **may be absent**, but a transport/timeout error after a successful server commit could also make the client report failure **even though doses were saved**. Check the authoritative dose list before retrying.
- The teacher UI shows **“Tablet course created, but scheduled doses could not be created.”**
- A retry of **Create Course** with the *same Hb test* is blocked by the duplicate `(student_id,test_id)` rule.
- The current teacher screen has **no schedule-again button** for an existing course. If rows truly are missing, an authorized backend maintenance flow or a product change is needed to complete it.
- The parent and school may see a course while the **Dose schedule** is empty. Neither a missing dose list nor a course card alone proves that the whole workflow completed.

**Verify the dose rows** after course creation, rather than judging success solely by the existence of a `tablet_courses` record.

## 10. Workflow G — Parent reports tablet taken

**Starting state:** The course's scheduled dose row exists, and the parent has verified access to the relevant child (Path A or completed Path B).

1. Parent signs in at `/parent/login` using their registered Indian mobile and six-digit OTP.
2. The successful verification saves `parent_token`, `parent_id`, `parent_phone` in AsyncStorage. OTP code lifetime is five minutes; JWT lifetime is seven days.
3. Parent opens `/parent/dashboard`, chooses the correct child under **Your children**, and reviews Hb tests, courses and schedule.
4. The app reads `GET /students/:student_id/tablet-doses` using the parent JWT. The parent branch requires verified child relationship, active school association and phone verification.
5. A `scheduled` row is labeled **Overdue**, **Due today**, or **Scheduled** based on its date and the **device's local calendar day**.
6. Parent taps **Mark taken** on the intended row.
7. `PATCH /tablet-doses/:dose_id`, exactly `{ "status": "taken" }`, sets `status='taken'`, `taken_at=now()` and `reported_by` to the authenticated parent ID. The screen reloads the selected child's records.
8. School Admin's refreshed reports/tablet monitoring and Teacher's refreshed dose views can reflect this persisted change.

```mermaid
sequenceDiagram
    participant P as Parent
    participant API as API
    participant DB as Database
    participant S as School/Teacher
    P->>API: PATCH dose {status: taken}
    API->>DB: Authorize link; update dose
    DB-->>API: Taken + timestamp + parent ID
    API-->>P: Updated dose
    S->>API: Refresh course / dose views
    API-->>S: Updated status
```

### 10.1 What “Taken” means, and what it does not

- It is a **parent report**, stored with server timestamp and the parent's ID, not a clinically witnessed administration or automated sensor measurement.
- A dose has only two database states: `scheduled` and `taken`. **Overdue/missed** is derived from a scheduled date before today; `missed` is not stored as a status.
- The current UI allows marking **any** `scheduled` dose, even one scheduled **in the future**. The PATCH endpoint also does not check the scheduled date.
- `taken` is one-way in this interface: no undo, `missed` button, change-time control, comment, tablet quantity or edit field.
- Attempting a second mark-taken returns `400 Tablet dose has already been reported`.
- The teacher's separate `POST /teacher/tablet-doses/:dose_id/take` route does **not** update the dose; it returns a `409` because `reported_by` only supports a parent ID in the current database schema.

### 10.2 Which screens see the resulting change?

| Screen / actor | What it can show after refresh | How to refresh / caveat |
| --- | --- | --- |
| Parent dashboard | **Taken**, report date, increased “Doses reported” count | Parent action reloads selected child's records; pull-to-refresh also supported |
| Teacher student profile | Taken status in dose history | Pull-to-refresh / reload; no teacher mark-taken control |
| Teacher **Tablet Doses** browser | Assigned-class dose statuses | Reload/refresh records (record browser has its own fetch behavior) |
| School Admin student profile | Taken doses and related course counts | Re-open profile for fresh record fetch; Hb/course/dose errors may be silently replaced with empties |
| School Admin **Tablet monitoring** | Taken/missed totals and expanded course schedule | Course aggregate reloads on focus; **expanded dose rows are cached in `dosesMap` and may remain stale** until the screen remounts/resets cache |
| School Admin **Health report** | Updated school totals, follow-up and adherence metric | Screen reloads on focus and pull-to-refresh; server calculates report from DB |

This is an **eventual refresh/requery model**, not a push-synchronized realtime dashboard. The backend writes one row; each reader must load fresh data to observe it. No WebSocket or subscriptions-based cross-role notification is used by these screens.

## 11. Workflow H — Admin monitors screening, courses, and follow-up

### 11.1 Hb measurement affects school screening statistics

Teacher `POST /students/:id/hb-tests` adds a new Hb row. School Admin `/school/reports` loads `GET /school/reports` and `GET /hb-tests`:

- **Total Hb tests** (`total_hb_tests`): number of Hb **rows** in school students.
- **Screened children on Health report Overview:** **distinct student IDs** appearing in Hb rows.
- **Screened percentage:** `round(100 × distinct screened students / total students)`.
- **Classroom progress cards on school dashboard:** count Hb **rows** for each classroom and divide by classroom student count, capped to 100%.

The last two calculations are **not equivalent**. Multiple Hb tests for one child count once in the Health report screened percentage but multiple times in the dashboard's per-class “measured” number. A class progress bar can overstate unique students screened. This discrepancy should be explained rather than presenting both as identical measures.

### 11.2 Tablet-course and dose metrics

The school report uses PostgreSQL `CURRENT_DATE`:

| Metric | Calculation | Parent report can change it? |
| --- | --- | --- |
| Total courses | Count of `tablet_courses` | No |
| Active courses | Course `end_date >= CURRENT_DATE` | No |
| Completed courses | Course `end_date < CURRENT_DATE` | No |
| Total doses | Count of `tablet_doses` | No |
| Taken doses | `status='taken'` | **Yes**, +1 for a successful report |
| Missed doses | `status='scheduled'` and `scheduled_date < CURRENT_DATE` | **Yes**, may decrease by 1 if a previously overdue dose becomes taken |
| Upcoming doses | `status='scheduled'` and `scheduled_date >= CURRENT_DATE` | **Yes**, may decrease by 1 if an upcoming/future dose is marked taken |
| Adherence rate | `round(100 × taken / (taken + missed))`, null when denominator zero | **Yes**; excludes remaining upcoming scheduled rows |

**Illustrative report example:** Assume it is **10 December 2026** in the database's date context. A course's four scheduled dates are 1, 8, 15 and 22 December. If the parent marks only 1 December as taken:

| Measure | Value | Reason |
| --- | --- | --- |
| Taken | 1 | December 1 reported |
| Missed/overdue | 1 | December 8 remains scheduled in the past |
| Upcoming | 2 | December 15 and 22 remain scheduled in the future |
| Adherence | 50% | `1 ÷ (1+1) × 100` |

This illustration is **not** a clinical adherence assessment. It merely applies the app's SQL formula. A future scheduled dose marked taken early can raise the numerator and remove an upcoming row, further separating the metric from real-world medication adherence.

### 11.3 Follow-up queue and flag ownership

**School Admin owns `students.is_flagged`**, toggled from student profile or Health Reports. The app does not automatically flag a student when Hb is below a threshold.

The report's **Follow-up** list contains a student if **either**:

1. `students.is_flagged=true` (manual school action), **or**
2. At least one tablet dose is still `scheduled` with `scheduled_date < CURRENT_DATE`.

Consequences:

- A low Hb reading alone does **not** automatically add a child to the follow-up queue.
- A flagged child remains in follow-up even when no overdue dose exists.
- A child with an overdue dose appears in follow-up **without** a manual flag.
- Unflagging does not remove a child with remaining overdue doses.
- Reporting the last overdue dose taken can remove an **unflagged** child from the follow-up queue after refreshing the report.
- Teachers may see flagged state for assigned students but do **not** modify `is_flagged` in their UI. Parents do not see the school-wide follow-up queue.

### 11.4 School reports and export disclaimer

School Admin's **Health report** offers Overview, Follow-up and Hb records tabs, search/filter and navigation. The dashboard control labeled **Download Compliance Report (CSV/PDF)** simply navigates to the reports page. The inspected code contains **no actual CSV/PDF generation or export action**. Describe this as navigation, not an implemented export workflow.

## 12. Cross-role data ownership and read/write permissions

| Data object | Created by | Updated by | Read by | Important restrictions |
| --- | --- | --- | --- | --- |
| `schools` | School registration | School Admin | Own school, relevant role contexts | School JWT/session-version rule |
| `teachers` | School Admin | School Admin | School Admin; own Teacher profile | Active teacher + school association |
| `classrooms` | School Admin | School Admin | School Admin; assigned Teacher | Teacher operations require current assignment |
| `students` | School Admin | School Admin | School Admin; assigned Teacher; verified Parent | School/classroom, parent relationship/phone gates |
| `parents` | School enrollment or invitation | OTP updates `phone_verified_at` | School/Admin and authorized role views | Phone normalized, unique; account active for main parent routes |
| `school_parents` | School enrollment or invitation | Parent acceptance/decline; School Admin revoke; enrollment can reactivate | School Admin, Parent pending/active calculations | Status pending/active/declined/revoked |
| `student_parents` | Enrollment auto-link or school API | Parent accept; School Admin verify/pending | School Admin; assigned teacher contact; Parent | Link status pending/verified; no persisted child-decline status |
| `hb_tests` | Assigned Teacher | No edit UI | Teacher, School Admin, authorized Parent | Hb `2.0–25.0 g/dL`; teacher attribution |
| `tablet_courses` | Assigned Teacher | No edit UI | Teacher, School Admin, authorized Parent | Same-student Hb test, unique `(student_id,test_id)` |
| `tablet_doses` | Assigned Teacher via scheduling endpoint | **Authorized Parent marks taken** | Teacher, School Admin, authorized Parent | Parent attribution FK; one-way status; PATCH auth gap |
| `students.is_flagged` | Default false at enrollment | School Admin | School Admin, assigned Teacher | Manual flag, not a clinical classification |

### 12.1 The dependency chain in the database

```mermaid
erDiagram
    SCHOOLS ||--o{ CLASSROOMS : has
    TEACHERS o|--o{ CLASSROOMS : assigned
    CLASSROOMS ||--o{ STUDENTS : contains
    STUDENTS ||--o{ HB_TESTS : measured
    HB_TESTS ||--o{ TABLET_COURSES : referenced
    TABLET_COURSES ||--o{ TABLET_DOSES : scheduled
```

The parent gate is a **parallel relation** to this chain: parent → school association + student link + phone verification. Creating a new Hb, course or dose does not by itself grant or change a parent's relationship status.

### 12.2 Cross-role API call map

| Phase | Method + API path | Actor/token | What changes |
| --- | --- | --- | --- |
| School creation | `POST /schools` | Public registration | New school, school JWT |
| School login | `POST /schools/login` | Public authentication | School JWT |
| Teacher creation | `POST /teachers` | School JWT | Teacher account |
| Classroom creation | `POST /classrooms` | School JWT | Classroom and optional teacher assignment |
| Teacher assignment | `PATCH /classrooms/:id` | School JWT | Classroom teacher ID |
| Student enrollment | `POST /students` | School JWT | Student and optional automatic parent links |
| Teacher login | `POST /teachers/login` | Public authentication | Teacher JWT |
| Hb result | `POST /students/:id/hb-tests` | Teacher JWT | `hb_tests` row |
| Course | `POST /students/:id/tablet-courses` | Teacher JWT | `tablet_courses` row |
| Weekly scheduled doses | `POST /tablet-courses/:id/tablet-doses` | Teacher JWT | One or more `tablet_doses` rows |
| Invite parent (Path B) | `POST /school/parents/invitations` | School JWT | Pending school association |
| OTP request and verify | `POST /parents/login/request-otp`, `/parents/login/verify-otp` | Public authentication | Phone-verified time; parent JWT |
| Accept school (Path B) | `PATCH /parents/me/school-invitations/:id` | Parent JWT | School association active/declined |
| Attach child (Path B) | `POST /students/:id/parents` | School JWT | Pending child link (backend-only initiation) |
| Accept child (Path B) | `PATCH /parents/me/students/:id/accept` | Parent JWT | Parent acceptance timestamp |
| Verify child (Path B) | `PATCH /students/:student_id/parents/:parent_id` | School JWT | Link verified/pending |
| Parent reports dose | `PATCH /tablet-doses/:dose_id` | Parent JWT | Taken status, parent reporter, timestamp |
| School flags student | `PATCH /students/:id` | School JWT | `is_flagged` value |
| School monitoring | `GET /school/reports`, `GET /school/tablet-courses` | School JWT | Read-only aggregate data |

**Identifiers in chained requests:** `school_id` from school registration/login → `teacher_id` and `classroom_id` from school setup → `student_id` from enrollment → `test_id` from Hb insertion → `course_id` from course creation → `dose_id` from dose insertion. The backend authorizes each resource relationship; IDs alone must never be accepted as proof of permission.

## 13. What can interrupt or change the workflow?

### 13.1 Failure and recovery table

| Failure point | Persisted state | What the user sees/should do | Recovery status |
| --- | --- | --- | --- |
| Teacher not assigned to student's classroom | Student exists; no teacher write | Teacher cannot access student for Hb/course creation | Admin assigns active teacher |
| School attempts duplicate roll number | No new student | 409 from enrollment | Choose unused roll in that class |
| Hb write fails validation or assignment | No new Hb row | Error shown on teacher form | Correct input/assignment |
| Course references missing/foreign Hb test | No new course | 400 or 404 | Choose student's existing Hb test |
| Course for same Hb test already exists | Existing course retained | `409` conflict | Review existing course; do not blindly recreate |
| Course saved; dose-schedule request appears to fail | **Course exists; doses may be missing or may have committed before a network failure** | Teacher sees partial-success message | Requery dose rows first; **no in-app scheduling retry** for same course |
| Parent has no verified phone/link/association | Teacher/school records may exist, but child hidden from parent | No verified children or student access denied | Complete authorization path; check school association |
| Parent requests OTP on unknown phone | No OTP issued | Generic request success possible | School verifies/adds phone; resend after cooldown |
| Parent declines pending child link | Link remains `pending` | UI says declined, request may reappear | Source defect; escalate/fix |
| Parent declines school invitation | Association becomes `declined` | Invitation removed | Re-invite currently does not reset declined status |
| Parent taps taken twice | Dose already `taken` | Second PATCH rejected | No UI undo; reload data |
| Admin removes student flag but overdue dose remains | `is_flagged=false`, overdue dose exists | Child still in follow-up queue | Expected OR condition; resolve overdue report or review clinically |
| Admin revokes parent access | Association becomes `revoked`, child read generally denied | Child disappears on normal parent list | **Dose PATCH auth gap** remains for known dose ID; must fix |

### 13.2 Cross-role authorization issues requiring code fixes or tests

These are **source-supported concerns, not results of running an exploit**:

1. **Revoked-parent dose mutation:** Parent `PATCH /tablet-doses/:dose_id` checks verified child link + phone verification but fails to require active `school_parents` association. Normal child/Dose GET routes do require it. A previously linked, revoked parent who knows the dose ID may still update it directly.
2. **Reactivation on new enrollment:** `POST /students` with an existing parent phone unconditionally sets the school's parent association `active` on conflict, potentially reversing a deliberate school revoke/parent decline.
3. **Teacher same-school course reads:** Shared `GET /tablet-courses/:course_id` and `GET /tablet-courses/:course_id/tablet-doses` check school ownership and active teacher, but not `classrooms.teacher_id` for teacher tokens; direct reads may access another teacher's same-school course. Dedicated `/teacher/students/...` reads are more restrictive.
4. **Parent child-link decline is not persisted**, because the schema has only pending/verified and the decline handler keeps pending.
5. **Inactive parent shared dose GET:** The parent branch of `GET /students/:student_id/tablet-doses` performs link/association/phone checks but uses the shared JWT middleware, not `requireParentAuth`'s active-parent check.
6. **Teacher reporting blocked:** A teacher token calling the dedicated mark-taken endpoint receives a `409`; `tablet_doses.reported_by` references `parents(parent_id)`.
7. **Invitation atomicity:** `POST /school/parents/invitations` uses `pool.query('BEGIN')`/`COMMIT` without a pinned pool client; transactions are not guaranteed to stay on one connection.

Priorities and endpoint-specific details are tracked in Modules 2–4. This module adds **reactivation by a later student enrollment** as an explicit cross-role regression case, plus **stale expanded school dose schedule caching**.

### 13.3 Timing, freshness and date differences

- **School reports** classify missed/upcoming doses and active/completed courses using database `CURRENT_DATE`.
- **Parent dashboard** uses the device's **local** `getFullYear/getMonth/getDate` to show Overdue/Due today/Scheduled.
- **School tablet-monitor UI** uses `new Date().toISOString().slice(0,10)` (**UTC**) for some local status labels.
- Across time zones near midnight, these can disagree even when all rows are correct.
- Parent's mark-taken writes server `now()` as `taken_at`; it is distinct from the dose's scheduled date.
- Reader screens reload independently; they do not receive live mutation events. Some views fetch on focus/pull-to-refresh, while `SchoolTablets` caches expanded per-course dose arrays.

## 14. Two complete walkthroughs suitable for documentation and demo

### 14.1 Demo A — Fully supported *UI-first* flow

Use **fictional school, teacher, student, phone, dates and Hb value** throughout. The example illustrates software operations only; it does not recommend a clinical intervention.

| Step | Role and screen | Action | Expected observable result |
| --- | --- | --- | --- |
| 1 | School Admin → Register/Login | Create a school and sign in | Admin dashboard |
| 2 | School Admin → Teacher Roster | Add teacher with test credentials | Active teacher appears |
| 3 | School Admin → Classrooms | Create Class 7, Section A; assign teacher | Class exists with assigned teacher |
| 4 | School Admin → Students | Add “Demo Student,” roll 7, **test parent phone** | New student; **automatic verified child link** |
| 5 | Teacher → Login | Sign in to teacher account | Assigned class/student visible |
| 6 | Teacher → Student Profile | Enter an illustrative Hb result and date | Hb row saved; teacher history updated |
| 7 | Teacher → New Course | Select that Hb test and example dates 1–22 Dec | New course ID returned |
| 8 | Teacher → Same action, automatic second call | Schedule 1/8/15/22 Dec | Four `scheduled` dose rows saved |
| 9 | Parent → Login | Request/verify OTP for registered **test** phone | Parent JWT; child listed in dashboard |
| 10 | Parent → Dashboard | Select child; review Hb/course/dose | Same underlying records visible |
| 11 | Parent → Dose Schedule | Mark one scheduled dose taken | `taken_at`, `reported_by`, `status=taken` |
| 12 | School Admin → Health Reports / Tablets | Refresh | Taken count and relevant report values update |
| 13 | Teacher → Student Profile / Dose browser | Refresh | Taken status visible; teacher remains read-only |
| 14 | School Admin → Student Profile / Follow-up | Manually flag/unflag; inspect overdue dates | Follow-up uses flag **OR** overdue scheduled doses |

**How to verify Demo A:** Capture the generated `student_id`, `test_id`, `course_id`, `dose_id` (with synthetic data); check that only intended role can perform each write; ensure the dose rows exist before parent stage; refresh each role before comparing values.

**Do not do Demo A against a shared or production database**. Do not send OTPs to real parent phones while recording the tutorial.

### 14.2 Demo B — Explicit invitation/approval path (currently incomplete in UI)

| Step | Role | Action | Expected result / limitation |
| --- | --- | --- | --- |
| 1 | School Admin | Invite parent from Parent connections | Pending school association; no invitation SMS |
| 2 | Parent | Sign in with OTP | Parent dashboard can show invitation |
| 3 | Parent | Accept school invitation | Active school association; **still no child automatically linked** |
| 4 | Authorized test/API client | Create pending student link | **Backend endpoint only; no current UI control** |
| 5 | Parent | Confirm pending child link | `parent_accepted_at` set; link still pending |
| 6 | School Admin | Confirm linked child | Verified child link |
| 7 | Parent | Refresh dashboard | Child appears if phone verified and association active |

For public screenshots of Demo B, clearly label step 4 as a **current implementation gap**. Do **not** invent a “Link parent to student” button in the admin screen or claim a school invitation itself attaches children.

## 15. Alternate states and edge-case scenarios

### 15.1 Student without a parent contact

Admin marks **Parent contact unavailable** during enrollment. The student and class still exist; teacher can enter Hb/create course/doses. Parent cannot automatically report them. The current UI does not expose a complete add-parent-to-existing-student flow after this step, because invitation and pending link creation remain separate and the latter lacks a screen action.

### 15.2 Teacher changed after Hb recording

Admin reassigns a classroom. New assigned teacher can see the class/student and read historical Hb records; `recorded_by` on old measurements remains the original teacher ID. The previous teacher loses ordinary current-assignment access for new Hb/course writes. Shared same-school course-read endpoint exception is detailed in §13.

### 15.3 Multiple Hb measurements

School Health report unique-screened count remains one for a student with any number of Hb rows, while the total Hb-test row count increases and school dashboard classroom progress may overcount. The teacher can create another course if it references a **different test ID**, subject to accepted business/clinical practice.

### 15.4 Multiple children / multiple schools for one parent

One normalized phone identifies a parent; independent school associations and student links determine which children appear. Parent selects each eligible child separately to view records. A revoked association at one school should remove those children from normal parent reads while leaving children at other active schools visible. The dose-write and enrollment-reactivation findings require testing before asserting complete revocation safety.

### 15.5 Student flagged but no Hb or tablets

The School Admin can manually flag a student with no recorded Hb or tablet course. That student appears in Follow-up because the flag condition is independent. The source does not auto-classify the student as anemic; there is no built-in diagnostic decision tree.

### 15.6 Overdue doses without a report

A past scheduled date is counted as “missed” in school reports even if no one pressed a dedicated missed button (none exists). A parent can later mark that dose taken, moving it from overdue scheduled to taken. The model records **reporting time**, not necessarily ingestion date; backfilled true administration dates cannot be entered through the UI.

### 15.7 Erroneously reported or future dose

The UI does not prevent future-date marking or provide an undo. The report's taken count can rise even for an upcoming planned dose. Escalate data correction through authorized project staff and decide product policy before writing definitive public claims about adherence.

### 15.8 Stale or partial page loads

Parent dashboard's Hb, course and dose requests settle independently and display per-section errors; School Admin student profile currently swallows some history fetch errors and substitutes empty arrays. School tablet monitoring may reuse cached expanded dose rows after another role modifies them. Reload and examine error state before interpreting empty or unchanged values.

## 16. Screen-to-screen route guide

| Start | Navigation/action | Destination / context |
| --- | --- | --- |
| `/` or `/role-selection` | **School admin** | `/school/login` (registration link if needed) |
| `/` or `/role-selection` | **Teacher** | `/teacher/login` |
| `/` or `/role-selection` | **Parent** | `/parent/login` |
| `/school/dashboard` | **Teacher Roster** | `/school/teachers` |
| `/school/dashboard` | **Classroom Directory** | `/school/classrooms` |
| `/school/dashboard` | **Student Directory** | `/school/students` |
| `/school/dashboard` | **School Health Reports** | `/school/reports` |
| `/school/students` | Student card | `/school/students/[student_id]` |
| `/school/reports` | **Parents** navigation | `/school/parents` |
| `/school/reports` | **Tablets** navigation | `/school/tablets` |
| `/teacher/dashboard` | **My Classrooms**, **Assigned Students** | `/teacher/classrooms`, `/teacher/students` |
| `/teacher/students` | Student card | `/teacher/students/[student_id]` |
| Teacher student detail | **Record New Hb Test**, **+ New Course** | Forms within same screen (no separate course creation route) |
| `/parent/login` | Successful OTP verification | `/parent/dashboard` |
| Parent dashboard | Child card, invitation, link confirmation, **Mark taken** | All within same dashboard (no separate detail pages) |

The app has no role-agnostic student record route shared by all three actors; each role uses different screens and permission-scoped API paths. Cross-role navigation means **a different person signs into their role**, not that one role can switch into another person's data from the same page.

## 17. Verification matrix — what must be tested in a safe environment

**Not executed in this source-review chapter.** The repository's `authorization.test.js` skips DB-backed scenarios unless `TEST_DATABASE_URL` is configured as a **dedicated database distinct from `DATABASE_URL`**. Do not run writes against production or shared student information.

### 17.1 Happy path

- [ ] School registration and login issue a working school JWT.
- [ ] Admin creates an active teacher, assigns a new class, enrolls a student.
- [ ] Teacher sees only currently assigned classes and students.
- [ ] Teacher saves an Hb test; parent and school see matching `test_id`, value/date.
- [ ] Teacher creates a course and exactly the expected inclusive weekly dates.
- [ ] Parent auto-linked during enrollment can see the child **only after** phone verification.
- [ ] Parent marks a scheduled dose taken; `reported_by` and `taken_at` are correct.
- [ ] School report counts and teacher dose read update after refresh.
- [ ] School Follow-up queue obeys manual flag OR overdue-dose condition.

### 17.2 Parent approval branches

- [ ] School invitation alone does not show student health records.
- [ ] Parent can accept pending school invitation; association changes to active.
- [ ] Pending student link (created through controlled school API) appears to the right parent only.
- [ ] School rejects verification until parent confirms; then verifies after acceptance.
- [ ] Decline child link persistence bug is reproduced or disproved and fixed.
- [ ] Re-invitation after `declined` and after `revoked` uses intentionally defined rules.
- [ ] One parent with children in multiple schools sees only eligible children.
- [ ] New student enrollment with a **previously revoked** parent phone does **not** unexpectedly restore old access after product rules are enforced.

### 17.3 Negative authorization/security tests

- [ ] Teacher cannot create Hb/course/doses for unassigned, other-school or inactive-teacher state.
- [ ] Teacher shared course GET APIs reject IDs for other teachers' same-school classes after permission fix.
- [ ] Parent cannot read unrelated child Hb/courses/doses.
- [ ] Parent cannot PATCH unrelated child's dose.
- [ ] **Revoked parent cannot PATCH a previously known dose ID** after authorization fix.
- [ ] **Inactive parent cannot use shared dose GET** after middleware fix.
- [ ] Parent cannot mark dose missed, undo taken, or mark the same dose twice through current API contract.
- [ ] Endpoints reject role-mismatched School/Teacher/Parent tokens.

### 17.4 Failure recovery and reporting

- [ ] Deliberately cause a pre-commit second course/dose request failure in a dedicated test environment, verify course persists and new dose batch rolls back; separately simulate a lost response after successful dose commit.
- [ ] Verify scheduling an existing course requires a supported recovery flow; retrying same course creates a 409, not duplicate data.
- [ ] Duplicate scheduled dates reject and roll back entire dose insert batch.
- [ ] Repeated Hb measurements affect dashboard and Health report distinct counts differently as documented.
- [ ] Check overdue/taken/upcoming counts on a controlled clock or known `CURRENT_DATE`.
- [ ] Check teacher/parent/school date labels near a timezone boundary.
- [ ] Parent mark-taken updates school aggregate but may leave **expanded cached course rows stale** until remount.
- [ ] Verify empty arrays caused by failed history requests are not presented as definite no-data facts.

### 17.5 Screenshots for future documentation site

| ID | Capture | Evidence needed |
| --- | --- | --- |
| `E2E-01` | Role selection + three login options | Three distinct role entrypoints |
| `E2E-02` | School Admin teacher roster/classroom/assignment | Admin prepares resources |
| `E2E-03` | School Admin student enrollment with parent phone | One-step auto-link path |
| `E2E-04` | Teacher assigned class roster | Assignment gate |
| `E2E-05` | Teacher Hb form and saved result | Measurement creation |
| `E2E-06` | Teacher course form and weekly doses | Course-to-schedule handoff |
| `E2E-07` | Parent OTP and selected child's records | Authorized cross-role record visibility |
| `E2E-08` | Parent **Mark taken** before and after | Dose mutation |
| `E2E-09` | School Admin Health report and Follow-up | Aggregation and flag vs overdue |
| `E2E-10` | Invitation + pending child link | Path B authorization and current UI limitation |
| `E2E-11` | Tablet schedule partial-success error | Incomplete two-write workflow |
| `E2E-12` | Revocation outcome and permitted/denied data | Security regression after fix |

Use visible fictional names and dates; record screens as **synthetic demonstrations**, not live student information.

## 18. Findings and documentation publication rules

| Finding | Priority | Effect on website wording |
| --- | --- | --- |
| Enrollment auto-verifies parent-child link | Consent/workflow | Explain it as separate from invitation approval; don't promise universal consent dialog |
| Parent-link creation missing from Admin UI | **High workflow** | Do not invent a complete UI-only Path B |
| Course save and schedule save are independent requests | **High reliability** | Teach that a course alone does not mean doses exist |
| Dose PATCH ignores revoked school association | **High security** | Do not promise revocation blocks all mutations until fixed |
| New enrollment can reactivate revoked/declined association | **High access-policy** | Audit reactivation and the effect on previously verified children |
| Same-school teacher shared course read permission gap | **Medium security** | Do not promise all course endpoints enforce assigned-class scope |
| Child Decline leaves pending | **Medium workflow** | Avoid claiming decline permanently rejects a child link |
| Early future-dose reporting possible | **Medium reporting** | Avoid claiming Taken proves the planned date has passed or compliance |
| School report's missed flag is derived | Metric nuance | Explain `scheduled` before today, not an explicit missed report |
| School dashboard and report use different screening counts | Metric nuance | Explain Hb row count vs distinct screened students |
| School tablet expanded schedule caches rows | Freshness | Document reload/cache caveat for cross-role changes |
| No CSV/PDF export on reports page | Feature boundary | Do not promise exports despite the dashboard button label |
| No automatic diagnosis, Hb-triggered flag or regimen | Clinical boundary | Use measurement and tracking language; avoid treatment claims |

### 18.1 A good public-facing explanation

> The school enrolls students and assigns teachers. Assigned teachers record Hb test measurements and, when appropriate under the school's health program, create supplementation courses and scheduled doses. Parents who have completed the required phone and child-link verification can view their child's records and report a tablet as taken. The school reviews updated records and follows up on flagged students or overdue scheduled doses.

**Add limitations where appropriate:** School enrollment with a parent phone currently creates verified child access directly; invitation-based linking has an incomplete screen workflow; a parent report is not medical confirmation. Public documentation should not expose unnecessary internal access-control details, but developer and maintainer documentation must retain the issues above.

## 19. Exact code/source traceability

This module **re-examined the relevant cross-role interactions and source endpoints** rather than claiming a full fresh reread of every UI file from Modules 1–4. All links point at the pinned commit; the linked modules document their role-specific files more exhaustively.

### 19.1 Frontend: initiation, handoff and consumption

| Source | Relevant cross-role behavior |
| --- | --- |
| [`anemia-tracker/src/app/index.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/index.tsx) | Startup token verification in School→Teacher→Parent order |
| [`anemia-tracker/src/app/role-selection.tsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/role-selection.tsx) | Entry links to three roles |
| [`anemia-tracker/src/app/school/teachers.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/teachers.jsx) | Teacher provisioning UI (full screen previously in Module 2) |
| [`anemia-tracker/src/app/school/classrooms.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/classrooms.jsx) | Classroom creation/teacher assignment UI (Module 2) |
| [`anemia-tracker/src/app/school/students.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/students.jsx) | Student enrollment, phone/unavailable branches (Module 2) |
| [`anemia-tracker/src/app/school/parents.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/parents.jsx) | Invitation and pending-link approval UI; missing pending-link creation action |
| [`anemia-tracker/src/app/school/students/[student_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/students/%5Bstudent_id%5D.jsx) | School student details, read-only Hb/dose and manual flag |
| [`anemia-tracker/src/app/teacher/students/[student_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/teacher/students/%5Bstudent_id%5D.jsx) | Hb write, course write, frontend weekly date generation and second scheduling write |
| [`anemia-tracker/src/app/teacher/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/teacher/dashboard.jsx) | Assigned-class metrics and refresh |
| [`anemia-tracker/src/app/teacher/tablet-doses.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/teacher/tablet-doses.jsx) | Teacher record-browser entry (shared component documented in Module 3) |
| [`anemia-tracker/src/app/parent/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/parent/login.jsx) | Parent OTP/session entry |
| [`anemia-tracker/src/app/parent/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/parent/dashboard.jsx) | Invitation/link choices, child records, taken-dose reporting |
| [`anemia-tracker/src/app/school/reports.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/reports.jsx) | Distinct screened count, flags and follow-up UI |
| [`anemia-tracker/src/app/school/tablets.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/tablets.jsx) | School course aggregates and expanded-dose cache |
| [`anemia-tracker/src/lib/school-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/lib/school-api.js) | School + Parent endpoint wrappers |
| [`anemia-tracker/src/lib/teacher-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/lib/teacher-api.js) | Teacher endpoint wrappers |

### 19.2 Backend, schema and tests

| Source | Relevant sections |
| --- | --- |
| [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/index.js) | School registration/login; teacher creation/login; class assignment; student enrollment/flags; parent OTP/links; teacher Hb/course/dose inserts; parent dose PATCH; school reports |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql) | Student/classroom and Hb→course→dose relationships, uniqueness, reporter FK |
| [`anemia-tracker-api/migrations/001_add_teacher_active_status.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | Teacher activity gate |
| [`anemia-tracker-api/migrations/002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/002_school_parent_associations.sql) | School associations and parent/school child confirmations |
| [`anemia-tracker-api/migrations/004_student_parent_contact_availability.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/004_student_parent_contact_availability.sql) | Contact-unavailable enrollment branch |
| [`anemia-tracker-api/migrations/005_classroom_grade_sections.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/005_classroom_grade_sections.sql) | Structured class/section fields |
| [`anemia-tracker-api/otp.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/otp.js) | Parent SMS OTP helpers (read in Module 4) |
| [`anemia-tracker-api/test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/authorization.test.js) | Existing tests for school scoping, student auto-link, parent restrictions and dose reporting; skipped without safe test DB |
| [`anemia-tracker-api/test/otp.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/otp.test.js) | Phone validation, OTP provider, development gate and resend cooldown (Module 4) |

### 19.3 Coverage boundary and next modules

- **Inspected here:** All core school→teacher→parent API handoff routes and authorization logic relevant to creation, verification, reading, scheduling, parent reporting and school follow-up; key UI implementations and existing Chapters 1–4 were consulted/rechecked for consistency.
- **Not claimed:** Fresh exhaustive audit of all 88 tracked repository files, every backend API, every migration's deployment effects, source-to-binary behavior, live SMS delivery, medical validation or production traffic.
- **Source refresh:** HEAD matched the pinned commit `edd63cc61ac5890bb7d9d915ab0a8f8b83783302` at the start of this module.

The upcoming chapters use this workflow as the joining map:

| Next module | What to carry forward |
| --- | --- |
| **06 — Database and migrations** | Exact relationships and state transitions across parent, student, Hb, course and dose; manual vs derived flags; reactivation and foreign-key constraints |
| **07 — Full backend/API reference** | Route-by-route authorization matrix, mutation order, response consistency, course scheduling partial commit and all source findings |
| **08 — Architecture, setup and deployment** | Multiple role JWTs, OTP delivery, transactional boundaries, session storage, source/DB timestamps and refresh/caching |
| **09 — Testing, troubleshooting and maintenance** | Full synthetic E2E test plan, missing permission regressions, data-repair/retry playbooks, screenshot checklist |

---

**Module 5 checkpoint:** The cross-role process is documented from the pinned source, including the reliable UI happy path and the incomplete invitation-specific path. This is a **source-based chapter**, not a verified live demonstration. **Stop before Module 6** until Amit explicitly requests the next module.
