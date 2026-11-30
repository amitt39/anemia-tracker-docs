# Module 2 — School Admin Portal

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Source revision:** `edd63cc61ac5890bb7d9d915ab0a8f8b83783302` (`main`, inspected 30 November 2026)  
> **Documentation status:** Source-code documented. Screen captures, real-device testing and safe database-backed integration checks remain pending.  
> **Audience:** School administrators, implementers, support staff and maintainers.  
> **Related chapter:** [Module 1 — Authentication, Registration & Role Selection](./01-authentication-and-role-selection.md).

This chapter explains the school administrator's *implemented* workspace. It is designed to become a complete documentation-website section, with both a user guide and a source-grounded technical reference. Labels shown in quotation marks are from the application. Where a visible label promises behavior that is not implemented, the difference is called out explicitly.

## 1. What the School Admin Portal does

A registered school administrator sets up the school's screening program and oversees its records. In the current application, the role can:

- See school-wide student, teacher and classroom counts and screening progress.
- Create and manage teacher accounts, including deactivation/reactivation.
- Create class sections, assign teachers and maintain classroom rosters.
- Register students, including the initial parent/guardian contact, and edit their profiles.
- Mark or unmark students for health follow-up.
- Invite/revoke school-parent relationships and confirm eligible pending parent–child links.
- View recorded Hb results, supplementation schedules, missed doses, adherence and follow-up lists.
- Update the school's own name, email and password; sign out.

**Responsibility boundary:** School admins **do not record Hb tests or mark tablet doses taken in these screens**. Those actions belong to other role-specific workflows. The school admin's Hb and dose views are monitoring views, not data-entry forms. The full teacher workflow belongs in Module 3 and the parent workflow in Module 4.

## 2. Prerequisites and first access

1. Register a school or sign in through **School Admin Login** (see Module 1).
2. The app saves a school JWT as the `token` value in AsyncStorage; its school ID is also stored during login/registration.
3. Successful sign-in opens `/school/dashboard`.
4. The backend checks that the token has role `school`, identifies a real school and carries the current `session_version`. School-admin database queries are scoped to that school.
5. If a protected request reports an expired or invalid session, the screens ordinarily clear the school session and redirect to `/school/login?reason=session_expired`.

No separate district-admin approval, centralized school invitation or admin account hierarchy is implemented in this source version. School registration is self-service, as covered in Module 1.

### 2.1 Route and screen directory

| App route | Displayed screen | Primary function |
| --- | --- | --- |
| `/school/dashboard` | School Dashboard | Counts, shortcuts, screening-progress overview |
| `/school/teachers` | Teacher roster | Teacher list and account creation |
| `/school/teachers/[teacher_id]` | Teacher account | Edit details; activate/deactivate |
| `/school/classrooms` | Classroom directory | Create sections; quick teacher reassignment |
| `/school/classrooms/[classroom_id]` | Classroom details | Section settings, teacher, roster, additional sections, removal |
| `/school/students` | Student directory | Search, filter and enroll students |
| `/school/students/[student_id]` | Student profile | Edit details, follow-up flag, Hb history, tablet history, parent links |
| `/school/parents` | Parent connections | Invitations, revocation, parent–child link confirmation |
| `/school/reports` | Health report | Overview, follow-up queue, Hb record list |
| `/school/tablets` | Tablet courses | Monitor courses and dose schedules |
| `/school/profile` | School Profile | Account details, password/security, logout |

All these routes are implemented as [Expo Router](https://docs.expo.dev/router/introduction/) screens under `anemia-tracker/src/app/school/`. The `[...]` notation means a dynamic URL segment populated by an actual database identifier.

### 2.2 Navigation landmarks

- Dashboard shortcuts open **Student Directory**, **Teacher Roster**, **Classroom Directory** and **School Health Reports**.
- The dashboard's bottom row links to Dashboard, **Students**, **Records** (reports) and **Role** (teacher roster).
- The avatar in the dashboard header opens **School Profile**.
- The gear beside the school name opens **Reports**, not a settings page.
- Individual directory pages provide text links to related admin pages.
- The **Parents** and **Tablets** pages are linked from reports and other admin pages; neither has its own dashboard shortcut in the inspected dashboard.
- A screen's back link may navigate to its parent directory, while some fallback back actions return to the dashboard.

There is no single consistently present sidebar/menu that exposes every admin screen simultaneously; navigation is implemented separately on each screen.

## 3. Recommended operational workflow

The following is an *order of tasks* that works with the existing UI. It is not a mandatory server-side wizard.

```mermaid
flowchart TD
    A["Sign in as School Admin"] --> B["Create teacher accounts"]
    B --> C["Create classes and assign teachers"]
    C --> D["Enroll students and parent contacts"]
    D --> E["Teachers record Hb and manage screenings"]
    E --> F["Review reports and tablet courses"]
    F --> G["Flag students and coordinate follow-up"]
    D --> H["Manage parent access"]
    H --> F
```

1. **Establish the school:** register/login, check the school profile and correct its email if necessary.
2. **Provision teachers:** add each teacher with their own email and temporary password. Share passwords securely.
3. **Set up structure:** create `Class 1` through `Class 12` sections (e.g. `Class 6 – A`) and assign active teachers. Classrooms can also remain unassigned.
4. **Enroll students:** choose a classroom and positive roll number, enter their names, and supply a parent mobile/relationship unless contact is explicitly unavailable.
5. **Verify family access:** understand the difference between an automatically verified link created at student enrollment and a separate invitation/pending-link workflow (Section 8).
6. **Coordinate screening:** assigned teachers carry out their own role-specific workflow; new Hb records become visible to school administrators.
7. **Monitor supplementation:** check course dates, taken/missed/upcoming dose counts and individual schedules; admins view, but do not report, doses.
8. **Follow up:** open Health report → Follow-up, review flagged students/missed doses, use **Flag student** / **Remove flag** where appropriate, and inspect student profiles.

**Operational note:** An admin can create a teacher without assigning a classroom, and can enroll into a classroom without an assigned teacher. Those are legitimate intermediate states; screening capability requires a correctly assigned teacher.

## 4. Dashboard — `/school/dashboard`

### 4.1 What appears

The dashboard displays the school name, administrative branding, school counts and navigation cards. It fetches six resources concurrently:

1. `GET /schools/me`
2. `GET /teachers`
3. `GET /classrooms`
4. `GET /students`
5. `GET /school/reports`
6. `GET /hb-tests`

Its headline numbers are counts of records returned by the relevant list endpoints: **students**, **teachers** and **classrooms**. Teachers shown in the top-level count include active **and** inactive accounts; the nearby “Active faculty” wording is therefore not a filtered count. The dashboard also shows up to six classroom screening progress cards with a lead-teacher label, measured/total display and percentage bar.

The dashboard loads on first mount and refreshes when the route gains focus. On request failure it shows an error with **Retry**; a missing token redirects to school login. Screen width affects the layout (`width < 360` is treated as compact).

### 4.2 Actions

| Visible action | Actual behavior |
| --- | --- |
| **Student Directory** | Opens `/school/students` |
| **Teacher Roster** | Opens `/school/teachers` |
| **Classroom Directory** | Opens `/school/classrooms` |
| **School Health Reports** | Opens `/school/reports` |
| **Enroll New Student** | Opens the student directory; the enrollment form is opened there |
| **Download Compliance Report (CSV/PDF)** | **Only navigates** to `/school/reports`; it does not generate/download either format |
| **View All** beside screening progress | Opens `/school/reports` |
| Header avatar | Opens `/school/profile` |
| Gear beside school name | Opens `/school/reports` |

### 4.3 How dashboard screening progress is calculated

For each returned classroom breakdown row:

```text
total = classroom.student_count
measured = number of Hb-test records whose classroom_id matches
percentage = total > 0 ? min(100, round(100 × measured / total)) : 0
```

The **measured** value is an Hb-test *row count*, not a count of distinct screened students. If a student receives multiple Hb tests, the card can say more students were measured than actually were. The percentage is capped at 100%, masking overcounts in the bar. The main Health report summary uses a different, distinct-student calculation (Section 9).

## 5. Teacher roster and accounts

### 5.1 View the roster — `/school/teachers`

1. On the dashboard choose **Teacher Roster**, or open the roster from another admin page.
2. Review **Total teachers** and **Active accounts**.
3. Inspect individual teacher cards displaying name, email and active/inactive status.
4. Tap a teacher card to open its account detail page.
5. Pull down to refresh the directory. Newest-created teacher accounts appear first.

The total includes all school teacher rows. The active count filters `is_active === true`.

### 5.2 Add a teacher

1. Choose **+ Add teacher**.
2. Fill **First name**, **Last name**, **Email** and **Temporary password**.
3. Use an email in a conventional address format; supply a password of **at least eight characters** (frontend check).
4. Choose **Create teacher account**.
5. On success, see **Teacher added successfully**, and the roster reloads. The teacher can then sign in with those credentials through the teacher login screen (Module 1).

The API normalizes the email to lowercase, trims names, bcrypt-hashes the password and creates an active teacher bound to the authenticated school. Name fields may be at most 50 characters; email at most 255 characters. A duplicate email **within the school** produces `409 Email already exists`. The create API requires a nonempty password but **does not itself enforce the UI's eight-character minimum**, so direct API clients must not treat that frontend rule as a server-enforced guarantee.

The application advises securely communicating the temporary password. There is **no teacher invitation email sender or teacher password-reset action** exposed in the inspected admin pages.

### 5.3 Edit or deactivate — `/school/teachers/[teacher_id]`

1. Open the teacher from the roster.
2. Review their ID and account status.
3. Edit first name, last name or email; choose **Save account details**.
4. For access changes choose **Deactivate teacher** or **Reactivate teacher**.
5. Confirm the action in the native alert or web confirmation dialog.

The backend updates only the requested name/email fields or `is_active`. It checks that the teacher belongs to the current school; an unknown/out-of-school teacher returns `404`. An inactive teacher fails teacher sign-in/protected API access; historical Hb rows remain stored. A classroom can still contain that teacher's ID even after deactivation; assignments are not automatically removed by the status endpoint.

**Not exposed in this UI:** deleting teacher rows; changing a teacher password; assigning a teacher directly from this detail page. Classroom assignment happens from classroom screens.

## 6. Classroom directory and section management

### 6.1 Directory — `/school/classrooms`

The screen shows:

- **Classrooms:** number of school classroom records.
- **With a teacher:** number whose `teacher_id` is populated (not necessarily an *active* assigned teacher).
- Each classroom's grade/section or legacy name, teacher name and link to details.
- A quick **Primary teacher** selector for assignment or **Not assigned**.
- A create-classroom form opened with **+ Add class**.

It retrieves `GET /classrooms` and `GET /teachers`, refreshes via pull-down, and displays active teachers as assignment choices. The classroom cards render `classroom.student_count || 0`, **but `GET /classrooms` does not return `student_count`**. Therefore the directory's per-card student count is expected to show `0` even when students are enrolled; the classroom detail roster and Health report provide stronger evidence of enrollment.

### 6.2 Create a class section

1. Choose **+ Add class**.
2. Select a **Class level** from **Class 1** through **Class 12**.
3. Enter **Section** (for example `A`, `B` or `BLUE`). Input is normalized to uppercase.
4. Optionally choose an active teacher, or keep **Not assigned**.
5. Choose **Create classroom**.

Section rules: nonempty, at most **20 characters**, starts with `A–Z` or `0–9`, and thereafter contains only uppercase letters, digits, spaces, period, underscore or hyphen (`^[A-Z0-9][A-Z0-9 ._-]*$`). The API checks grade support and school ownership/status of assigned teachers. A school may not create duplicate grade/section combinations (`409`).

The backend also accepts a legacy `class_name` creation format, but the current form uses structured `grade_name` + `section_name`. It stores a corresponding generated `class_name` such as `Class 6 - A` for compatibility.

### 6.3 Change teacher from a classroom card

1. Locate the classroom.
2. Under **Primary teacher**, select another active school teacher or **Not assigned**.
3. The screen calls `PATCH /classrooms/:classroom_id` with `teacher_id` (or `null` to unassign).
4. It reloads the directory and shows **Teacher assignment updated**.

The API rejects teachers belonging to another school and teachers whose accounts are inactive. Reassignment changes which teacher is assigned for future role-scoped work; it does not rewrite historical screening records.

### 6.4 Classroom details — `/school/classrooms/[classroom_id]`

This page shows the selected classroom, sections of the same grade, editable attributes, primary teacher, students and removal action.

**Edit a structured classroom**

1. Open a classroom card.
2. If the classroom has `grade_name` and `section_name`, choose a section from the displayed options **A–D** or enter a custom section.
3. Select an active primary teacher or **Not assigned**.
4. Choose **Save changes**. The API updates the record and reloads its details; if the section changed, the user may be redirected to the appropriate class route/directory based on the screen's routing logic.

**Legacy classrooms:** A row without structured grade/section fields displays **Class name** instead; the screen explains that structured section management applies to newer records.

**Add another section**

1. From a structured class's detail page select **+ Add another section for [grade]**.
2. Supply a section name; the page suggests a next available letter, but allows a custom valid section.
3. Optionally assign a teacher.
4. Choose **Add section**. This calls `POST /classrooms` using the current grade and new section.

**Inspect students:** the roster is loaded with `GET /classrooms/:classroom_id/students`, sorted by roll number. Tapping a student opens that student's school-admin profile. A classroom may have no students.

**Remove a section**

1. Choose **Remove section**.
2. Confirm the native/web deletion prompt.
3. A successful `DELETE /classrooms/:classroom_id` removes the classroom and returns to the dashboard.
4. **If related student/health records exist**, the database foreign-key constraint blocks deletion and the API returns `409 Cannot delete classroom with related records`.

This is a real deletion action for an eligible classroom, unlike the non-existent student/teacher delete controls in their directories. Use it only for intentionally unused sections; do not present it as an archive feature.

## 7. Student directory and enrollment

### 7.1 Find students — `/school/students`

1. Open **Student Directory**.
2. Search by a student's **first/last name or roll number**.
3. Optionally select a classroom filter chip.
4. Choose a student card or **View profile** to open the full school-admin student profile.

The list comes from `GET /students` and is limited to students in this school through the classroom relationship. Its student count label reports how many records match the current filters. The list is ordered by creation time, newest first. There is no pagination in the current UI.

### 7.2 Add a student

1. Choose **+ Add student**.
2. Select a pre-existing classroom. If no classroom exists, create one first.
3. Enter a **positive integer** roll number.
4. Enter the student's **First name** and **Last name**.
5. Provide a **Parent mobile number** and choose **Mother**, **Father**, **Guardian** or **Other**; if **Other**, enter a description of **at most 30 characters**.
6. Alternatively choose **Parent contact unavailable**. Do not supply parent details in this branch.
7. Choose **Save student**. The new record appears in the directory after a successful refresh.

Field and data rules:

| Field | Requirement | Enforced in |
| --- | --- | --- |
| `classroom_id` | Positive integer referring to this school's classroom | UI + API |
| `roll_number` | Positive integer; unique **within that classroom**, not across the school | UI + API + DB |
| `first_name`, `last_name` | Nonempty; each at most 50 characters | UI required; API + DB limits |
| `parent_phone` | Valid Indian mobile, normalized to `+91...` | UI + API, unless contact unavailable |
| `relationship` | `Mother`, `Father`, `Guardian`, `Other` | UI + API when parent phone supplied |
| `relationship_description` | Required and maximum 30 characters only when relationship is `Other` | UI + API |
| `parent_contact_unavailable` | Boolean; choosing `true` disallows supplied parent details | UI + API |

**On a successful enrollment with parent contact**, the backend uses a single pinned PostgreSQL transaction to:

1. Verify classroom ownership.
2. Insert the student.
3. Create or reuse a parent record for the normalized phone number.
4. Create/activate the `school_parents` association with an accepted timestamp.
5. Insert a `student_parents` relationship with `status='verified'`, `parent_accepted_at=now()` and `school_confirmed_at=now()`.
6. Commit all changes and return the new student.

This means enrollment with parent contact **automatically grants a verified school–child link at the database level**. Parent access to the child still requires a phone-verified parent account. It does **not** wait for the separate invitation/confirmation workflow described in Section 8.

**Response inconsistency:** When an enrolled student has parent contact, the API response's `parent_contact.status` says **`pending`**, even though the saved `student_parents` row is **`verified`** and the school association is active. The UI ignores that response field. Technical consumers should not treat the response string as the actual link state without checking the saved record.

Possible errors include an invalid/missing field (`400`), classroom not found/outside school (`404`), duplicate classroom roll number (`409`) or missing required student migration (`503`). On transaction failure the creation is rolled back. A database constraint also prevents deletion of students with related records.

### 7.3 The student directory's limits

The UI supports **enroll**, **search**, **filter** and **open profile**. It does **not** provide a **Delete student** button. A school-scoped `DELETE /students/:student_id` API endpoint exists, but deletion is a **backend-only capability** here and refuses deletion where related records exist (`409`). Do not document it as a visible school-admin action.

## 8. Student profile and parent connections

### 8.1 Student profile — `/school/students/[student_id]`

The profile displays the student's ID, name, class, roll number, current follow-up flag, Hb records, tablet courses/schedules and linked parents.

**Edit a student:**

1. Open the student from a roster or report.
2. Choose **Edit profile**.
3. Change name, roll number and/or school classroom.
4. Choose **Save changes**. The API checks the new classroom is within the school and applies `PATCH /students/:student_id`.

**Flag for follow-up:** select **Flag for follow-up**, or **Remove flag** to clear it. The button updates `students.is_flagged`. The Health report follow-up queue also offers the same action. This flag is an administrative marker; the source does not automatically diagnose anemia or prescribe a treatment based on the Hb value.

**Hb Records:** shows test date, level in `g/dL` and the recording teacher's ID. These entries cannot be created or edited in this admin view.

**Tablet Supplementation:** lists courses with start/end dates and a calendar-derived **Active**/**Completed** badge, dose counts and expandable individual schedules. A past scheduled dose not marked taken is presented as missed. No course/dose editing control appears here.

**Parent links:** displays linked parent's phone, relationship and link status. To invite a parent or confirm an eligible pending link, navigate to **Parent connections**.

**Error-display caveat:** When fetching Hb tests, tablet courses or tablet doses, the profile silently substitutes empty arrays on request failure; in those cases **“No ... records” may be caused by an API failure**, not a true absence of data. The primary student/parent/profile fetches still surface errors.

### 8.2 Parent connections — `/school/parents`

This page manages **parent access to the school** and displays **which children are linked to each parent**. It is distinct from the public parent OTP login screen.

The page:

- Loads parent-school associations with `GET /school/parents`.
- Loads students and classrooms, then makes **one `GET /students/:id/parents` request per student**.
- Groups student links under the associated parent phone number.
- Shows parent account status, school association status and each link's verification status.
- Searches phone, status, student name, roll and classroom; filters by classroom.
- Allows inviting/revoking school parent access and confirming an already-existing pending student link after parent acceptance.

The per-student loading pattern is an **N+1 API request pattern**: a large student population can cause many parallel requests and longer initial load times.

### 8.3 Two different parent onboarding paths

**Path A — Parent contact collected during student enrollment**

1. School admin enrolls a student and supplies parent phone + relationship.
2. API creates/reuses the parent, activates the school association and marks the student link **verified immediately**.
3. Parent signs in using that same number and completes phone OTP verification.
4. The verified child can appear in the parent's authorized student list.

**Path B — Separate parent invitation + student linking**

1. Admin opens **Parent connections** → **+ Invite parent**.
2. Admin enters a valid Indian mobile and selects **Send invitation**.
3. API creates/reuses a parent record and a **`pending` school association**. The parent sees the invitation upon sign-in with that phone; **this operation does not send an SMS notification**.
4. The parent accepts the school invitation in the parent portal, making `school_parents.status='active'`.
5. A separate school-authorized link operation `POST /students/:student_id/parents` can attach an active school parent to a child in **`pending`** state.
6. Parent accepts that pending child link in their portal (`PATCH /parents/me/students/:student_id/accept`).
7. The school admin sees the eligible link under Parent connections and chooses **Confirm student link**. Verification succeeds only after `parent_accepted_at` is populated.

**Critical UI distinction:** The current School Admin pages provide the invitation and *final confirmation* controls, but **do not expose the intermediate “link this invited parent to an existing student” action**. That operation exists as a backend endpoint. Inviting someone alone does not attach them to a child, and an admin cannot complete Path B solely from the inspected School Admin screens unless an existing pending link has been created by another client/integration. This is a documented workflow gap, not an instruction to use unsupported UI.

### 8.4 Association versus child-link status

| Data object | Possible values in current schema | Meaning in this workflow |
| --- | --- | --- |
| `school_parents.status` | `pending` | Invited; awaiting parent choice |
| `school_parents.status` | `active` | School association accepted/active; prerequisite for visibility |
| `school_parents.status` | `declined` | Parent declined the school invitation |
| `school_parents.status` | `revoked` | School admin revoked the association |
| `student_parents.status` | `pending` | Parent–child link awaiting the required accept/confirm steps |
| `student_parents.status` | `verified` | Child link marked verified; parent phone verification and active school association are also required to see the child |

The dedicated **Confirm student link** button is disabled while `parent_accepted_at` is missing or the school association is revoked. Attempting backend verification before acceptance returns `409 Parent must accept the student link first`.

### 8.5 Revoke parent access

1. In **Parent connections**, find the parent.
2. Select **Revoke**.
3. Confirm **Revoke parent access?** in the native/web dialog.
4. The backend updates `school_parents.status='revoked'` and sets `revoked_at`.

The parent portal's verified-child listing and several child-data read endpoints require an **active** school association, so revocation removes the child's normal visibility there. The parent account itself is not deleted, and the historical parent–child link row is not erased.

**Security review caveat:** The parent `PATCH /tablet-doses/:dose_id` mutation checks verified child linkage and verified phone, **but does not join/check `school_parents.status`**. Based on the SQL, a revoked parent who knows a previously authorized dose ID may still be able to mark it taken. This is a source-level access-control concern requiring an isolated integration test and remediation; do not promise that revocation blocks *all* API mutations until it is addressed.

**Invitation transaction caveat:** The invitation endpoint calls `BEGIN`, successive queries and `COMMIT` on a shared connection *pool* (`pool.query`) rather than on a pinned `pool.connect()` client. With `pg` connection pooling, these statements are not guaranteed to run on the same connection. Unlike the student-enrollment transaction, its atomicity should not be assumed. This is a source-level finding, not a demonstrated production failure.

## 9. School Health Reports — `/school/reports`

The screen reads the school profile, precomputed report aggregates and the full school Hb-test list. It refreshes on focus and pull-down and offers a **Try again** action if loading fails.

### 9.1 Report tabs and actions

| Tab | Content | Actions allowed |
| --- | --- | --- |
| **Overview** | School metrics, classroom screening bars, supplementation snapshot, five recent Hb results | Open classroom or student |
| **Follow-up (N)** | Flagged students and/or students with overdue scheduled doses, latest Hb result, missed dose count | Search, filter, flag/unflag, open student |
| **Hb records (N)** | All school Hb readings with student, class, test date and `g/dL` | Search, filter, open student; read-only |

A priority banner above the tabs shows the number of **students** in the follow-up queue and opens the Follow-up tab. If there are no matches it shows the clear-queue state. The Follow-up and Hb tabs share name/roll-number search and class filter controls.

**No file export exists in the inspected reports screen.** There is no CSV generation, PDF generation, native share/download action or export API implemented in this module. The dashboard's **Download Compliance Report (CSV/PDF)** label currently links here only.

### 9.2 Key metrics and exact definitions

| Display / backend field | Actual calculation |
| --- | --- |
| `total_students` | Count of students in school classrooms |
| Screened students on Overview | Number of **distinct** `student_id` values in fetched Hb records |
| Screened percentage | `round(100 × distinct Hb-tested students / total students)`, or `0` for no students |
| `flagged_students` | Students with `is_flagged=true` |
| `total_hb_tests` | Number of recorded Hb-test rows; repeats for the same child count separately |
| `total_classrooms` | Number of this school's classroom records |
| `active_courses` | Tablet courses with `end_date >= CURRENT_DATE` (database date) |
| `completed_courses` | Tablet courses with `end_date < CURRENT_DATE` |
| `taken_doses` | Dose rows whose saved status is `taken` |
| `missed_doses` | Dose rows still `scheduled` with scheduled date **before** `CURRENT_DATE` |
| `upcoming_doses` | Dose rows still `scheduled` with scheduled date **on/after** `CURRENT_DATE` |
| `adherence_rate` | `round(100 × taken_doses / (taken_doses + missed_doses))`; `null`/dash if denominator is zero |

**Interpretation cautions:**

- “Missed” is **derived from overdue scheduled dates**, not stored as an explicit database dose status. Database statuses are `scheduled` and `taken`.
- The adherence figure excludes future scheduled doses; it measures reported taken doses among taken + overdue scheduled doses, **not** a medical adherence diagnosis.
- Active/completed refer to the scheduled **course end date**, not whether the student clinically recovered or took every tablet.
- Overview's school-wide screened count is based on distinct children, but each classroom progress card uses the number of **Hb test rows**. Repeated tests can overstate classroom progress.
- The UI caps per-class progress percentage at 100% but still prints raw `measured` rows as “students screened”.

### 9.3 Follow-up queue selection

The backend includes a student when **either**:

1. `students.is_flagged = true`; **or**
2. that student has one or more `tablet_doses` rows still `scheduled` and before today.

Each queue row contains the student's name, roll, classroom, flag, counts of missed/taken doses and the most recent Hb level/date (when present). Results are ordered flagged-first, then descending missed-dose count and last name. The screen shows the same flag toggle as the student profile.

**Example:** A child with no admin flag but two overdue scheduled tablets appears in Follow-up. Removing the flag does **not** remove the child from the queue while missed doses remain. Conversely, a flagged student appears even without any Hb test or tablet course.

The source defines **no automatic Hb threshold rule** that flags children. An Hb result is presented in `g/dL`, while flagging is a separate user action.

### 9.4 Classroom breakdown

`GET /school/reports` returns one row per school classroom with:

- `classroom_id`, `class_name`, `grade_name`, `section_name`
- `student_count` — distinct students
- `flagged_count` — distinct flagged students
- `course_count` — distinct tablet courses
- `taken_doses`, `missed_doses` — aggregate dose counts

The report's classroom `student_count` is reliable for enrollment totals because it is explicitly computed here; it is **not returned** by the simpler `/classrooms` directory endpoint.

## 10. Tablet monitoring — `/school/tablets`

### 10.1 Course overview

The screen loads the school profile, `GET /school/tablet-courses`, and school classrooms. It shows four top cards: **Total Courses**, **Active**, **Doses Taken** and **Doses Missed**.

Admins can filter by:

- **All:** every school course.
- **Active:** `end_date` today or later.
- **Completed:** `end_date` before today.
- **Missed Doses:** courses with `missed_doses > 0`.
- **Classroom:** a selected classroom or all classrooms.
- **Search:** student name or roll number.

Each course card shows the student's name, class, roll, course start and end date, optional baseline Hb level and test date, total/taken/missed/upcoming counts, and a date-based Active/Completed badge.

### 10.2 View an individual dose schedule

1. Find a course.
2. Choose **View dose schedule**.
3. The app requests `GET /tablet-courses/:course_id/tablet-doses` the first time that course is expanded and caches the returned schedule in screen state.
4. Review each `scheduled_date`, and whether it is **Taken**, **Overdue** or **Scheduled**. Taken entries may show the date they were reported.
5. Choose **Hide schedule** to collapse, or **Student details** to open the student's profile.

The backend validates the school JWT and verifies that the course's student belongs to the school before returning its dose rows. The expanded state lives in screen memory and is not a persistent server-side preference.

**Read-only:** The screen does not offer **Start course**, **Assign tablets**, **Mark taken**, **Edit dose**, **Delete course** or **Export** actions. It is a monitoring interface. Other role operations are documented in subsequent modules.

**Date nuance:** The frontend uses `new Date().toISOString().slice(0, 10)` (UTC) for some Active/Completed and schedule displays. The backend uses PostgreSQL `CURRENT_DATE`. Around local midnight the client badge and server-derived missed/upcoming totals can temporarily disagree, depending on database timezone.

### 10.3 Course source fields

The school course endpoint joins `tablet_courses`, `students`, `classrooms`, the associated `hb_tests` row and `tablet_doses`. Each returned row includes `course_id`, `student_id`, `test_id`, dates, student name/roll/flag, class identifiers, baseline `hb_level`/`test_date`, and `total_doses`, `taken_doses`, `missed_doses`, `upcoming_doses`.

## 11. School profile and security — `/school/profile`

The profile page is reached from the dashboard avatar and other page links.

### 11.1 Update school identity

1. Open **School Profile**.
2. In **School details**, edit **School name** and/or **Admin email**.
3. Choose **Save profile details**.
4. The backend updates only allowed fields, lowercases the email and returns the updated school record.

School name is nonempty and at most 100 characters; email must be valid and at most 255. A duplicate school email returns `409`. The page also shows account metadata such as ID and creation date.

### 11.2 Change password

1. Under **Password & security**, choose **Change password**.
2. Enter current password, a new password of **at least eight characters**, and confirmation.
3. Submit.
4. The backend compares the current password, hashes the replacement and increments the school's `session_version`.
5. The API returns a replacement JWT; the UI replaces its saved `token` and remains in the current session. Other previously issued school tokens are invalidated.

### 11.3 Sign out

The **Sign Out** action removes the locally stored school session and navigates to `/school/login`. It is different from changing a password: logout clears the current device's token, while password rotation also makes earlier tokens stale at the server.

For school registration, initial login, recovery codes, rate limits and OTP/cookie considerations, consult Module 1.

## 12. School-admin API reference (module-scoped)

All school-admin endpoints below are mounted on the Express API base URL, accept an `Authorization: Bearer <school_jwt>` header and enforce school scope unless marked otherwise. Endpoints in this table are selected because a School Admin screen uses them or because they are directly relevant to a capability the UI does not expose. Full request/response schemas belong in Module 7.

| Method and endpoint | Purpose / UI consumer | Response envelope / notes |
| --- | --- | --- |
| `GET /schools/me` | Dashboard, reports, tablets, profile | `{ "school": {...} }` |
| `PATCH /schools/me` | Profile save | `{ "school": {...} }` |
| `POST /schools/me/password` | Password change | New `token` after successful change |
| `GET /teachers` | Dashboard, roster, classroom assignment | `{ "teachers": [...] }` |
| `POST /teachers` | Create teacher | `201 { "message": "Teacher created successfully" }` |
| `GET /teachers/:teacher_id` | Teacher detail | `{ "teacher": {...} }` |
| `PATCH /teachers/:teacher_id` | Edit name/email | `{ "teacher": {...} }` |
| `PATCH /teachers/:teacher_id/status` | Activate/deactivate | `{ "teacher": {...} }` |
| `GET /classrooms` | Dashboard, students, sections, tablets | `{ "classrooms": [...] }`; no student count |
| `POST /classrooms` | Create class/section | `201 { "classroom": {...} }` |
| `GET /classrooms/:classroom_id` | Classroom detail | `{ "classroom": {...} }` |
| `PATCH /classrooms/:classroom_id` | Section and teacher edits | `{ "classroom": {...} }` |
| `DELETE /classrooms/:classroom_id` | Remove eligible section | `200 { "message": "Classroom deleted successfully" }` |
| `GET /classrooms/:classroom_id/students` | Classroom roster | `{ "students": [...] }` |
| `GET /students` | Dashboard, student directory, parents | `{ "students": [...] }` |
| `POST /students` | Enroll student/contact | `201 { "student": {...}, "parent_contact"?: {...} }` |
| `GET /students/:student_id` | Student profile | `{ "student": {...} }` |
| `PATCH /students/:student_id` | Student details and flag | `{ "student": {...} }` |
| `DELETE /students/:student_id` | **API only**; no delete UI | `200` or `409` with related records |
| `GET /students/:student_id/parents` | Student profile; parent page per-student calls | `{ "parents": [...] }` |
| `POST /students/:student_id/parents` | **API only** child linking for active school parent | `201 { "student_parent": {...} }`, initially pending |
| `PATCH /students/:student_id/parents/:parent_id` | School confirms pending child link | `{ "student_parent": {...} }` |
| `GET /school/parents` | Parent connections | `{ "parents": [...] }` |
| `POST /school/parents/invitations` | Invite parent by phone | `201 { "invitation": {...}, "parent": {...} }` |
| `PATCH /school/parents/:parent_id/revoke` | Revoke association | `{ "association": {...} }` |
| `GET /students/:student_id/hb-tests` | Student Hb history | `{ "hb_tests": [...] }` |
| `GET /hb-tests` | Dashboard/report Hb list | `{ "hb_tests": [...] }` |
| `GET /students/:student_id/tablet-courses` | Student profile | `{ "tablet_courses": [...] }` |
| `GET /students/:student_id/tablet-doses` | Student profile | `{ "tablet_doses": [...] }` |
| `GET /tablet-courses/:course_id/tablet-doses` | Tablet schedule expansion | `{ "tablet_doses": [...] }`; school or teacher role |
| `GET /school/tablet-courses` | Tablet monitoring | `{ "tablet_courses": [...] }` with dose aggregates |
| `GET /school/reports` | Dashboard, reports | `{ "summary": {...}, "classrooms": [...], "follow_up_queue": [...] }` |

**Other-role endpoints used in the cross-role process (not School Admin actions):** `GET/PATCH /parents/me/school-invitations`, `GET /parents/me/pending-student-links`, `PATCH /parents/me/students/:student_id/accept`, teacher Hb write and teacher/parent dose reporting endpoints. Document their complete interaction contracts in Modules 3–5 and 7.

### 12.1 Representative requests

These examples show **request shapes**, not live credentials or guaranteed database IDs. Replace the sample IDs with the school's actual IDs. Each request requires a valid school JWT.

**Create a teacher** — `POST /teachers`:

```json
{
  "first_name": "Meera",
  "last_name": "Shah",
  "email": "meera@example.edu",
  "password": "change-me-123"
}
```

**Create a section** — `POST /classrooms`:

```json
{
  "grade_name": "Class 6",
  "section_name": "A",
  "teacher_id": 14
}
```

The teacher field is optional, and the referenced teacher must be active and in the current school.

**Enroll a student with a parent contact** — `POST /students`:

```json
{
  "classroom_id": 27,
  "roll_number": 12,
  "first_name": "Aarav",
  "last_name": "Patel",
  "parent_phone": "+919876543210",
  "relationship": "Father",
  "parent_contact_unavailable": false
}
```

**Enroll without parent contact** — `POST /students`:

```json
{
  "classroom_id": 27,
  "roll_number": 13,
  "first_name": "Anaya",
  "last_name": "Patel",
  "parent_contact_unavailable": true
}
```

**Change follow-up flag** — `PATCH /students/:student_id`:

```json
{ "is_flagged": true }
```

**Invite a parent** — `POST /school/parents/invitations`:

```json
{ "phone_number": "+919876543210" }
```

**School confirmation of an accepted link** — `PATCH /students/:student_id/parents/:parent_id`:

```json
{ "status": "verified" }
```

### 12.2 Status codes and common failure states

| HTTP status | Examples in this module | Administrator guidance |
| --- | --- | --- |
| `200` | Successful fetch, edit, deactivate, revoke or eligible deletion | Continue; list/detail may need refresh |
| `201` | Teacher/classroom/student created; invitation saved | Verify new record/association appears |
| `400` | Invalid fields, unsupported class/section, inactive/out-of-school teacher, malformed IDs | Correct input; check role and current school |
| `401` | Missing/expired token, wrong role or invalid session version | Sign in again as School Admin |
| `404` | Requested record not in current school or link missing | Confirm ID and school ownership |
| `409` | Duplicate teacher email, grade/section, roll number; deletion blocked by related records; child link not parent-accepted | Resolve conflict; do not retry unchanged input blindly |
| `503` | Required student-parent contact database migration absent | Apply/migrate the expected schema in an authorized maintenance environment |
| `5xx` / network failure | Service unavailable or query failure | Retry safely; check backend/DB logs |

The frontend generally uses one message box for API failures and a loading indicator during writes. Where UI error handling differs materially, the limitation is recorded in Section 15.

## 13. Data model behind admin actions

The following summary is limited to relationships relevant to this portal; Module 6 will document all tables, constraints and migrations.

```mermaid
erDiagram
    SCHOOLS ||--o{ TEACHERS : employs
    SCHOOLS ||--o{ CLASSROOMS : owns
    TEACHERS o|--o{ CLASSROOMS : assigned_to
    CLASSROOMS ||--o{ STUDENTS : enrolls
    STUDENTS ||--o{ HB_TESTS : screened
    STUDENTS ||--o{ TABLET_COURSES : receives
    TABLET_COURSES ||--o{ TABLET_DOSES : schedules
    SCHOOLS ||--o{ SCHOOL_PARENTS : associates
    PARENTS ||--o{ SCHOOL_PARENTS : member
    STUDENTS ||--o{ STUDENT_PARENTS : links
    PARENTS ||--o{ STUDENT_PARENTS : linked_to
```

| Table | Important admin-relevant fields | Source of truth / usage |
| --- | --- | --- |
| `schools` | `school_id`, `school_name`, `email`, `password_hash`, `session_version` | School identity and session rotation |
| `teachers` | `teacher_id`, `school_id`, names, email, `password_hash`, `is_active` | Teacher roster and permission to access assigned work |
| `classrooms` | `classroom_id`, `school_id`, `teacher_id`, `class_name`, `grade_name`, `section_name` | Section directory and assignment |
| `students` | `student_id`, `classroom_id`, `roll_number`, names, `is_flagged`, `parent_contact_unavailable` | Enrollment/profile/follow-up |
| `hb_tests` | `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by` | Screening history; teacher attribution |
| `tablet_courses` | `course_id`, `student_id`, `test_id`, `start_date`, `end_date` | Supplementation period linked to Hb test |
| `tablet_doses` | `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | Taken vs scheduled; overdue is derived |
| `parents` | `parent_id`, normalized `phone_number`, `phone_verified_at`, `status` | Parent identity and verified phone |
| `school_parents` | `school_id`, `parent_id`, `status`, invite/accept/revoke timestamps | School-level parent access |
| `student_parents` | `student_id`, `parent_id`, relationship, `status`, parent/school confirmation timestamps | Child-specific access |

### 13.1 Schema changes required for this UI version

- `001_add_teacher_active_status.sql`: teacher active-status support.
- `002_school_parent_associations.sql`: school-parent invitation/association table and parent/school confirmation timestamps on `student_parents`.
- `003_school_password_reset.sql`: school session version and password recovery structures (Module 1).
- `004_student_parent_contact_availability.sql`: `students.parent_contact_unavailable BOOLEAN NOT NULL DEFAULT FALSE`.
- `005_classroom_grade_sections.sql`: adds `grade_name`, `section_name` and a per-school unique index for non-null grade/section pairs.

The base `anemia_tracker_schema.sql` describes the original schema; the migrated runtime schema has additional fields and relationships. New structured classroom features and the current student-enrollment form depend on the migrations. Do not attempt to infer full current database behavior from the base SQL dump alone.

### 13.2 Retention and uniqueness rules

- Teacher email is unique in the relevant school; deactivation changes access but preserves the teacher row and historical screening attribution.
- Structured grade/section combination is unique *per school* when both fields are non-null.
- Roll number is unique within a classroom; the same roll number may exist in another classroom.
- Removing a classroom or student is blocked when dependent records hold foreign-key references; there is no soft-delete/archive workflow implemented in these admin screens.
- A parent can be associated with multiple schools and linked to multiple students, subject to verified phone, school association and child-link constraints.

## 14. Authorization and data privacy

School routes use `requireSchoolAuth`: JWT verification, role validation, school ID validation and comparison with `schools.session_version`. Queries normally include the current school ID directly or join through that school's classrooms. That prevents School A from reading/editing School B's teacher, class or student simply by guessing IDs.

Sensitive design distinctions:

- Password hashes are not returned by teacher list/details or school profile responses.
- Teacher passwords are hashed using bcrypt before database insertion.
- Parent numbers are identifiable contact data; they should be masked/redacted in public screenshots, demo accounts and issue reports.
- Student profiles and Hb levels are sensitive school-health information; use synthetic data for public documentation examples.
- Parent phone OTP verification is required before a verified child appears in the normal parent listing. A link status of `verified` alone is insufficient for access.
- Most school JWT invalidation is centralized through `session_version`. Teacher deactivation is checked per protected teacher request.

**Security boundary pending verification:** Because `PATCH /tablet-doses/:dose_id` does not check school-parent association status, the intended effect of revocation is broader in the UI's wording than the source's demonstrated authorization conditions. Treat this as a security review item until tested/fixed.

## 15. Current implementation limitations and review findings

These are **source-observed facts or explicitly labeled inferences**, not runtime test results. They should be captured in the website's “Known limitations” page and revisited after any code change.

| Priority | Area | Finding and user impact | Evidence / next check |
| --- | --- | --- | --- |
| High | Parent access | Student enrollment auto-verifies parent and child link without the separate invitation/acceptance steps; the `parent_contact.status` response says `pending` despite saved `verified`. Avoid presenting one universal approval flow. | `POST /students` and authorization test for auto-link; verify intended consent policy |
| High | Revoked parent dose mutation | Parent dose-update SQL lacks active `school_parents` condition. Normal visibility is revoked, but a known dose ID could remain mutable. **Source-based security concern**, not a tested exploit. | `PATCH /tablet-doses/:dose_id`; safe isolated test and authorize fix |
| High | Incomplete invite-to-child UI | Admin can invite parent and confirm existing pending link, but has no visible action to attach an invited parent to an existing student. | `/school/parents` vs backend `POST /students/:id/parents` |
| Medium | CSV/PDF report | Dashboard button claims download; only routes to Health report. No export exists there. | `/school/dashboard`, `/school/reports`; implement or relabel |
| Medium | Student counts in classroom directory | Cards render `student_count`, absent from `/classrooms` response; enrolled sections appear to have zero students. | `/school/classrooms` + `GET /classrooms`; add API count or compute |
| Medium | Classroom screening counts | Progress uses Hb-test rows, not distinct students, so repeat tests inflate measured count and can hide behind 100% cap. | Dashboard/Health report component; deduplicate `student_id` |
| Medium | Invitation transaction | API calls `pool.query('BEGIN')`, further `pool.query`s and `COMMIT`; connection not pinned. Transaction isolation/atomicity is not guaranteed. | `/school/parents/invitations`; review with `pool.connect()` |
| Medium | Parent-page request fan-out | Loading `N` students performs `N` parent-link calls, raising load time/API pressure for larger schools. | `/school/parents` load function; consider aggregate school-link API |
| Medium | Admin profile health-data failures | Hb/courses/doses fetch errors are turned into empty arrays on Student profile, potentially misreporting missing records. | `/school/students/[student_id]`; surface partial-load errors |
| Low | Dashboard teacher label | Top count includes inactive teachers despite “Active faculty” wording. | `/school/dashboard`; filter or relabel |
| Low | Class assignment metric | “With a teacher” checks non-null `teacher_id` and can count inactive accounts. | `/school/classrooms`; distinguish assigned vs active |
| Low | Timezone discrepancies | UTC client date vs PostgreSQL `CURRENT_DATE` could make Active/Missed labels temporarily inconsistent near midnight. | `/school/tablets` and report SQL; agree a program timezone |
| Low | Inconsistent session clearing | `/school/students` removes `token` only on expired session; other screens call `clearSchoolSession()` (also clears `school_id`). | Student directory and API helper; unify cleanup |
| Informational | UI-only missing actions | No admin Hb entry, tablet dose reporting, teacher password reset, teacher deletion or student deletion UI; student delete endpoint exists but is not surfaced. | Screen components and relevant API routes |

**Scope reminder:** None of these findings was verified by interacting with a deployed instance. They reflect what the checked-in code does or what a specific query logically allows. For high-priority access issues, obtain an isolated test database before making user-facing security guarantees.

## 16. Troubleshooting for school administrators

| Symptom | Likely explanation from source | What to try |
| --- | --- | --- |
| “Session expired” / redirected to login | Token expired/invalid or school session version rotated | Sign in again; if recently changed password, expect old sessions to fail |
| Teacher cannot sign in | Inactive teacher account, wrong credentials or wrong school context | Check Teacher roster/status and the teacher's school login details |
| Teacher cannot be assigned to class | Teacher inactive or from another school | Choose an active teacher belonging to the same school |
| “That class and section already exists” | Duplicate structured grade/section combination | Open existing class or use another section |
| “Roll number already exists in this classroom” | Duplicate roll within selected classroom | Check class roster and correct roll/classroom |
| “Cannot delete classroom with related records” | Student or other foreign-key-dependent rows exist | Keep class; investigate related records through an authorized maintenance workflow |
| Parent invitation not visible by SMS | Invitation creates database state, not an SMS send | Ask parent to sign in to the parent portal with the matching number |
| Parent invited but cannot see child | School invitation alone does not attach student; child link may be pending; phone may be unverified | Check school association, child link and OTP/phone verification; see Section 8 |
| **Confirm student link** disabled | Parent has not accepted pending link, or association is revoked | Have parent complete acceptance, then confirm |
| Classroom card says zero enrolled | Directory API lacks `student_count` | Open classroom roster or report for actual records |
| Compliance report button does not download | Export not implemented | Use on-screen reports; do not promise CSV/PDF until developed |
| Follow-up still contains an unflagged student | Student has overdue scheduled doses | Review tablet history; removing flag alone is not sufficient |
| Student profile says no Hb/dose records but reports show some | The detail page may silently replace failing subrequests with empty lists | Retry/reopen and check API/logs |

## 17. Verification checklist before publishing the website

### 17.1 Visual walkthrough and screenshots

Use a **test school** with fabricated students, teachers and contact details. Capture screenshots in both a common mobile viewport and web/responsive layout where applicable.

- [ ] School dashboard: empty, populated, error/retry, and classroom progress.
- [ ] Teacher roster: empty list, creation form, active/inactive cards, details, status-confirmation modal.
- [ ] Classroom directory: structured grades, section creation, teacher reassignment, section detail, roster, deletion blocked by references.
- [ ] Student directory: search/filter, enroll with contact, enroll contact-unavailable, validation messages.
- [ ] Student profile: edit, follow-up toggle, Hb history, expanded tablet schedule, parent links.
- [ ] Parent connections: pending invitation, active/revoked association, pending child link awaiting acceptance, confirmed child link.
- [ ] Reports: Overview, Follow-up and Hb records, including empty states and filters.
- [ ] Tablet courses: All/Active/Completed/Missed, filters and expanded schedule.
- [ ] School Profile: update details, password change, signed-out state.
- [ ] Document exact text, confirmation dialogs and screens at the final build revision; redact real health/contact data.

### 17.2 Test cases for safe integration validation

- [ ] School A cannot read/modify School B's teacher, classroom, student or parent link.
- [ ] Teacher creation validates fields and duplicate emails; inactive teacher loses access.
- [ ] Structured classroom duplicate and inactive/out-of-school teacher assignments return expected errors.
- [ ] Classroom removal with a student returns `409`; unused class removal succeeds.
- [ ] Student creation with valid parent contact results in `verified` child link/`active` association; no-contact enrollment creates neither; duplicate roll returns `409`.
- [ ] Parent phone OTP verification gates normal child listing after automatic enrollment.
- [ ] Invitation, parent acceptance, backend pending child-link creation and school confirmation complete in the intended order.
- [ ] Revoking a parent association blocks **all** intended read and write operations, including `PATCH /tablet-doses/:dose_id`; treat present code as potentially deficient until tested.
- [ ] Repeat Hb tests for one child expose the difference between distinct student count and row count.
- [ ] Report adherence and missed/upcoming counts match seeded test dose dates.
- [ ] UTC/date boundary behavior is checked against the intended Indian school-program timezone.
- [ ] Password rotation invalidates old school JWTs and keeps the new current session valid.
- [ ] No testing or migration command touches a real deployment or production database.

The repository contains `anemia-tracker-api/test/authorization.test.js` with source tests for school-scoped teacher/classroom access, parent invitation/link behavior, student automatic parent linking, dose ownership and other roles. Those tests **skip** unless `TEST_DATABASE_URL` is set to a **dedicated database different from `DATABASE_URL`**. The chapter does not claim they were executed or passed during this documentation exercise.

## 18. Source inventory and traceability

All links below point to the pinned Git revision. Revisit them when the repository changes.

### 18.1 Frontend screen-by-screen inventory

| Source file | Covered behaviors |
| --- | --- |
| [`school/_layout.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/_layout.jsx) | School route layout |
| [`school/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/dashboard.jsx) | Dashboard fetches, metrics, shortcuts, progress formula and download-label mismatch |
| [`school/teachers.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/teachers.jsx) | Teacher roster and create form |
| [`school/teachers/[teacher_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/teachers/%5Bteacher_id%5D.jsx) | Teacher edit and deactivation confirmation |
| [`school/classrooms.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/classrooms.jsx) | Create section, quick teacher assignment and missing student-count field |
| [`school/classrooms/[classroom_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/classrooms/%5Bclassroom_id%5D.jsx) | Edit structured/legacy class, more sections, roster and deletion |
| [`school/students.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/students.jsx) | Student list, filters, enrollment and contact-unavailable branch |
| [`school/students/[student_id].jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/students/%5Bstudent_id%5D.jsx) | Student edit, flag, Hb/tablet history, read-only parent links and silent partial-load failures |
| [`school/parents.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/parents.jsx) | Parent invitations, revocation, confirmation and per-student requests |
| [`school/reports.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/reports.jsx) | Report views, calculations, flags, filters and absent export |
| [`school/tablets.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/tablets.jsx) | Course monitoring, filters, schedule expansion and UTC-based labels |
| [`school/profile.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/app/school/profile.jsx) | School identity, password rotation and logout |

**Authentication screens** (`school/login.jsx`, `school/register.jsx`, `school/forgot-password.jsx`, `school/reset-password.jsx`) were reviewed in **Module 1** and intentionally are not re-described as independent admin functions here.

### 18.2 Shared frontend, backend, database and test evidence

| File and range | What was traced |
| --- | --- |
| [`anemia-tracker/src/lib/school-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker/src/lib/school-api.js) | HTTP methods, path wrappers, session cleanup and Indian mobile validation |
| [`anemia-tracker-api/index.js` L192–299](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L192-L299) | JWT and school/teacher/parent authorization guards |
| [`index.js` L300–435](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L300-L435) | School profile and password change |
| [`index.js` L1018–1200](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1018-L1200) | Teacher create/list/detail/edit/status |
| [`index.js` L1201–1468](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1201-L1468) | Classroom CRUD/assignment/roster |
| [`index.js` L1469–1765](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1469-L1765) | Student creation transaction, CRUD and contact semantics |
| [`index.js` L1933–2084](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L1933-L2084) | Parent visibility, school invitation and revocation |
| [`index.js` L2085–2315](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2085-L2315) | Parent and child-link CRUD/accept/confirm rules |
| [`index.js` L2887–3111](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L2887-L3111) | Tablet schedule access and parent dose mutation caveat |
| [`index.js` L3112–3305](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/index.js#L3112-L3305) | Hb records, course summaries, report formulas and follow-up queue |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia_tracker_schema.sql) | Base entity definitions, keys and constraints |
| [`001` teacher status](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/001_add_teacher_active_status.sql) | Active/inactive teacher schema |
| [`002` school-parent associations](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/002_school_parent_associations.sql) | Association and acceptance timestamps |
| [`003` password reset](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/003_school_password_reset.sql) | School sessions/recovery |
| [`004` contact unavailable](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/004_student_parent_contact_availability.sql) | Required parent-contact choice |
| [`005` grade sections](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/migrations/005_classroom_grade_sections.sql) | Structured class/section uniqueness |
| [`test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc/anemia-tracker-api/test/authorization.test.js) | Tests for cross-school isolation, constraints, auto-parent links and parent authorization |

## 19. Publication plan for this chapter

When the documentation website is authorized later, this Markdown can be split into pages without changing its factual content:

1. **School Admin Overview** — responsibility matrix, prerequisites, routes, recommended workflow.
2. **Dashboard** — cards, progress formulas, actions and current limitations.
3. **Teacher Management** — create, edit, deactivate/reactivate, troubleshooting.
4. **Classroom Management** — sections, teacher assignments, student rosters, removal.
5. **Student Enrollment & Profiles** — add/edit, parent contact branches, Hb and supplementation views.
6. **Parent Connections** — association vs child verification, invitations, confirmation and revocation.
7. **Reports & Follow-up** — metrics, queues, flags, Hb list and absent export.
8. **Tablet Monitoring** — course states, schedule expansion and date semantics.
9. **School Profile & Security** — account and password management.
10. **Admin API & Troubleshooting** — endpoint matrix, status codes, limitations and QA scenarios.

Screenshots, narrated walkthroughs, real sample responses and verified test results can be added after this source-based chapter is reviewed. **Do not publish a claim that the app downloads reports, sends invitation SMS, or requires approval for every parent enrollment** unless the application code is changed and the new behavior is verified.

---

**Module 2 checkpoint:** School Admin Portal source analysis and documentation draft complete at commit `edd63cc`. No application code was modified, no database mutations or integration tests were run, and no website was created. The next independently reviewed module is **Module 3 — Teacher Portal**, subject to explicit user approval.
