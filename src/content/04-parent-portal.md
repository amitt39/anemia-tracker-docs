# Module 4 — Parent Portal

> **Project:** Anemia Tracker  
> **Source:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned commit:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302) (reviewed 30 November 2026)  
> **Status:** Source documented; device/browser screenshots and dedicated database-backed integration testing remain pending.  
> **Audience:** Parents and guardians, school staff, project evaluators, support staff, and developers.  
> **Related chapters:** [Module 1 — Authentication, Registration & Role Selection](./01-authentication-and-role-selection.md) · [Module 2 — School Admin Portal](./02-school-admin-portal.md) · [Module 3 — Teacher Portal](./03-teacher-portal.md).

The Parent Portal lets an eligible parent or guardian **sign in using their school-registered Indian mobile number, review school and child-link requests, see verified children's health records, and report scheduled tablets as taken**. It is not a student-registration, medical-diagnosis, prescription-management, or school-administration interface.

This chapter distinguishes **what the UI says**, **what the API actually does**, and **what still needs verification**. Where the implementation has contradictory or unsafe behavior, the discrepancy is recorded as a source finding rather than presented as an intended feature.

## 1. Role purpose and boundaries

### 1.1 What a parent can do

- Request and verify a six-digit one-time password (OTP) using a registered Indian mobile number.
- View pending school invitations and accept or decline them.
- View pending student-link requests and confirm or decline the proposed relationship.
- View children for whom all required authorization checks pass, including children from more than one school.
- Select one verified child at a time and read their Hb test history, tablet-course dates, and scheduled doses.
- Identify a dose as **Taken**, **Overdue**, **Due today**, or **Scheduled** according to the dashboard's local-date calculation.
- Mark a currently `scheduled` tablet dose as `taken`.
- Pull down to refresh, retry failed health-record loads, and sign out.

### 1.2 What a parent cannot do in the current interface

The Parent Portal has **no UI** to create a parent account independently, register/enroll a student, change the registered phone number, edit student details or a follow-up flag, record/edit Hb measurements, create/edit a tablet course, alter scheduled dates, mark a dose missed, reverse an already reported dose, export reports, or manage teacher/classroom assignments. The account and student records originate in school workflows; Hb and tablet-course creation are handled through teacher/school workflows.

The application schema contains an `expo_push_token` field on `parents`, but these Parent Portal screens do **not** implement a push-notification inbox, push-token registration, or notification-settings screen. Do not document notifications as a current parent feature.

## 2. Routes, screens and navigation

| Route | Screen | Entry / behavior | Main actions |
| --- | --- | --- | --- |
| `/parent/login` | Parent login | Reached from role selection; redirects to dashboard if `parent_token` is stored | Enter phone, request OTP, verify OTP, switch phone, choose another role |
| `/parent/dashboard` | Parent workspace | Reached after OTP verification or stored-token redirect | Invitations, student links, child selection, health records, dose reporting, refresh, sign out |
| `/parent/_layout.jsx` | Expo Router stack layout | Hides standard stack header | No independent user action |

These are **two user-facing Parent Portal pages** plus a layout file. There is no separate invitation page, child-detail route, dose-detail route or parent-profile route; all post-login activities are rendered within the dashboard.

Navigation:

1. **Role selection** → **Parent portal** → `/parent/login`.
2. Successful OTP verification → `router.replace('/parent/dashboard')`.
3. Existing locally stored `parent_token` → login screen immediately redirects to dashboard. This redirect **does not establish that the token remains valid**; protected API calls check that later.
4. Missing token on dashboard → `/parent/login`.
5. Protected-request HTTP `401` → clear parent session → `/parent/login?reason=session_expired`.
6. **Sign out** → clear parent session → `/parent/login`.

The initial app-level saved-session destination checks School Admin first, Teacher second and Parent third. If credentials from several roles happen to coexist on one device, the parent token does **not** necessarily take priority at app startup. See Module 1.

## 3. Prerequisites and parent onboarding paths

A parent is identified by the `parents` table, usually created by a school's student-enrollment or parent-invitation action. A successful phone OTP sign-in confirms control of that phone number, **but sign-in alone does not grant access to every child or every school**.

### 3.1 Path A — school enrolls a student with parent contact

This is the **immediately linked enrollment path** in the current backend:

1. School Admin creates a student with a valid `parent_phone` and a relationship (**Mother**, **Father**, **Guardian**, or **Other** with a description).
2. `POST /students` creates or reuses a `parents` record for the normalized phone number.
3. In one database transaction, it writes/updates that parent's `school_parents` association to `active` and creates a `student_parents` relationship with `status='verified'`.
4. It sets `parent_accepted_at` and `school_confirmed_at` immediately in the same operation.
5. The parent requests and verifies an OTP; `parents.phone_verified_at` is populated.
6. The linked child can then appear in **Your children** and health records can be requested.

**Important consent distinction:** Step 4 happens **without the parent clicking a separate student-link confirmation**. The backend treats the school-entered parent contact as already accepted and school-confirmed. Do not describe universal two-party approval for all enrollment paths.

**Response discrepancy:** The `POST /students` response contains `parent_contact.status: "pending"`, while the database insert creates a **verified** student-parent link. Documentation should use the actual database/authorization behavior, with this response inconsistency flagged for correction.

### 3.2 Path B — parent receives a school invitation, then a child link

This is the **explicit approval path**:

1. School Admin enters an Indian phone number in the parent connections/invitations workflow.
2. `POST /school/parents/invitations` creates or reuses the parent and writes a `school_parents` association with status `pending` (subject to existing-status rules).
3. That parent can request/verify an OTP and access their dashboard, even with no child yet visible.
4. The dashboard lists the pending school invitation. Parent presses **Accept**, changing `school_parents.status` to `active`; pressing **Decline** changes it to `declined`.
5. **Separately**, a school-authorized `POST /students/:student_id/parents` call creates a `student_parents.status='pending'` relationship for a parent with an **active** school association. The current School Admin UI exposes pending-link management, but it does **not** expose a direct button for creating this pending relationship through that endpoint.
6. Parent sees the pending child-link request and presses **Confirm**. The API sets `parent_accepted_at`; normally the relationship remains `pending`.
7. School Admin subsequently confirms it via `PATCH /students/:student_id/parents/:parent_id` with `{ "status": "verified" }`. The API refuses verification until `parent_accepted_at` exists.
8. Once the link is `verified`, the school association remains `active`, and OTP has verified the phone, the child appears in **Your children**.

```mermaid
flowchart TD
    A["School invites phone"] --> B["Parent signs in with OTP"]
    B --> C{"Accept school invitation?"}
    C -- "No" --> D["Association declined"]
    C -- "Yes" --> E["Association active"]
    E --> F["School/API creates pending child link"]
    F --> G["Parent confirms child link"]
    G --> H["School verifies link"]
    H --> I["Child records become visible"]
```

This diagram describes the **intended accept/confirm path**. Two decline-related implementation problems are detailed in §5 and §6.

### 3.3 What an invitation does *not* do

- A school-invitation entry in the database is not, by itself, proof that the system sent the parent an SMS invitation. The invitation handler only writes database records; **OTP delivery** is a separate operation initiated by the parent at login.
- Accepting a school invitation does **not** automatically create or verify a student-parent link.
- A parent with an active school association and a verified phone may still see **No verified children linked** until the student relationship is verified.
- For a parent enrolled through Path A, the explicit pending-invitation and pending-child-link stages may not appear at all.

## 4. OTP login — step-by-step user documentation

### 4.1 Step 1: Request a code

1. From **Choose your role**, open the **Parent portal**.
2. Enter the **Registered phone number** supplied to the school.
3. Tap **Send OTP**.
4. If the request succeeds, the screen moves to a six-digit code entry and displays: **“OTP sent. It expires after a short time.”**

The frontend and API use the same Indian mobile-number rules:

| Input rule | Behavior |
| --- | --- |
| Ten-digit national mobile number | Valid if first digit is `6`, `7`, `8` or `9` |
| Country code | `+91` accepted; normalized storage/API format `+91xxxxxxxxxx` |
| Formatting | Spaces, parentheses, periods and hyphens are accepted in supported positions |
| Other international prefixes, incorrect length, alphabetic input, malformed `+` | Rejected |
| Example | `98765 43210` → `+919876543210` (**illustrative number only**) |

Common frontend validation messages include “Enter a complete 10-digit Indian mobile number” and “Indian mobile numbers must start with 6, 7, 8, or 9.” During the OTP step, the phone field becomes read-only.

**Privacy and delivery nuance:** For a well-formed but unknown/inactive phone number, the backend can return the same generic HTTP `200` response used for an eligible number **without creating/sending an OTP**. Thus the UI's “OTP sent” banner is not proof of SMS delivery or registration. An unconfigured SMS service returns `503` instead.

### 4.2 Step 2: Verify the OTP

1. Enter the code in the **One-time password** field. Input is restricted to numeric characters and at most six digits.
2. Press **Verify OTP**.
3. A successful verification saves the parent credentials locally and opens the dashboard.
4. If the OTP is wrong, expired or unavailable, an error is shown and sign-in does not complete.
5. **Use a different phone number** resets the screen to the phone entry stage; it may also be used to request a fresh code for the same number after the backend cooldown, but there is no dedicated **Resend OTP** button or on-screen countdown.

### 4.3 Actual OTP limits and handling

| Constraint | Code behavior |
| --- | --- |
| OTP format | Random six-digit numeric string |
| OTP lifetime | **5 minutes** from generation |
| Wrong-code attempts | **5** per issued OTP; deleted after limit |
| Request cooldown | **60 seconds per normalized phone number**, with `429` and `retry_after_seconds` |
| IP rate limit for request | **5 requests per 15 minutes** (shared `otpRequestLimiter`, keyed by socket remote address) |
| IP rate limit for verification | **10 requests per 5 minutes** (shared `otpVerifyLimiter`) |
| Storage of active codes | Server process memory: `parentOtpStore` contains a hashed OTP, expiry and remaining attempts |
| Hash comparison | SHA-256 of phone + OTP + server secret, checked by timing-safe comparison |
| Successful verification | Marks `parents.phone_verified_at` if unset, consumes OTP, returns 7-day parent JWT |
| Unknown/inactive phone | Generic successful request response; no usable code created |

The request and verification rate limiters are **in-memory and socket-address based**. The cooldown is another **in-memory map**. Restarting or horizontally scaling the API can disrupt outstanding OTPs and make per-process rate limits inconsistent; this is an operational limitation, **not a claim about production deployment behavior already tested**.

### 4.4 SMS provider and development mode

The API accepts `OTP_SMS_PROVIDER=twilio` with `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_FROM_NUMBER` configured to deliver actual SMS. Its outgoing Twilio message states that the code expires in five minutes.

Outside production, `OTP_SMS_PROVIDER=mock` is permitted; its mock delivery history retains phone numbers and timestamps, not the plaintext OTP. A separate non-production flag, `ALLOW_DEV_OTP=true`, allows the request response to contain `otp` for development. The production logic explicitly disables mock mode and development OTP exposure. Configuration is covered more fully in Module 8.

The **parent login UI ignores any development `otp` returned in the request response**; it only shows the standard success message. Avoid instructing parents to retrieve codes from the frontend in development mode.

### 4.5 Authentication request and response examples

`POST /parents/login/request-otp` (unauthenticated):

```json
{ "phone_number": "+919876543210" }
```

Representative successful production response, regardless of whether this phone was eligible:

```json
{
  "message": "If the number is registered and eligible, an OTP can be requested.",
  "expires_in_seconds": 300
}
```

`POST /parents/login/verify-otp` (unauthenticated):

```json
{ "phone_number": "+919876543210", "otp": "123456" }
```

Representative success (**placeholder values**):

```json
{
  "message": "Login successful",
  "token": "<parent-jwt>",
  "parent_id": 42
}
```

**Never publish a real JWT, SMS code, phone number or a child's health record in the documentation.** These examples are synthetic.

## 5. School invitations

### 5.1 What the parent sees

The **School invitations** section appears only when `GET /parents/me/school-invitations` returns one or more pending invitations. For each request it displays:

- School name.
- Invitation date (`invited_at`, rendered as `YYYY-MM-DD`).
- **Accept** and **Decline** buttons.

Tapping **Accept** sends `PATCH /parents/me/school-invitations/:school_id` with `{ "status": "active" }`. A successful response updates the school association, sets `accepted_at` and refreshes the dashboard. The confirmation message is **“School invitation accepted.”**

Tapping **Decline** sends the same endpoint with `{ "status": "declined" }`; the pending invitation disappears after refresh and a confirmation message is shown. No secondary confirmation dialog appears before either action.

### 5.2 School association lifecycle

| Status | Meaning in code | Appears in parent invitation list? | Allows linked-child record access? |
| --- | --- | --- | --- |
| `pending` | School created invitation; awaiting decision | Yes | No |
| `active` | Accepted by parent, or activated directly through Path A | No | Potentially, **also** requires verified student link and phone |
| `declined` | Parent declined invitation | No | No |
| `revoked` | School explicitly revoked association | No | No on checked child-read endpoints |

The combination `(school_id, parent_id)` is unique, allowing one parent to be associated with multiple schools. One school may contain multiple linked students for the same parent.

### 5.3 Known re-invitation limitation

The School Admin invitation `INSERT ... ON CONFLICT` resets an existing `revoked` association to `pending`, **but leaves an existing `declined` association unchanged**. As implemented, re-inviting a parent who previously declined can return a `declined` association without creating a new pending invitation. School support cannot assume tapping **Invite** will make a declined request reappear. This is a **source-confirmed workflow gap; runtime confirmation remains pending**.

## 6. Child-link requests and verification

### 6.1 Pending request card

The **Child link requests** section appears when the API returns `student_parents` records with `status='pending'` and an `active` association to the student's school. Cards show:

| Field | Rendered information |
| --- | --- |
| Student | First + last name (fallback: “Linked child”) |
| School | `school_name` |
| Class/roll | `class_name`, `roll_number` |
| Relationship | Relationship text or “Not provided” |
| Action | **Confirm** or **Decline** |

`parent_accepted_at` and `school_confirmed_at` are returned by the API but **not shown as independent progress badges**. A parent may still see a pending request after they have pressed **Confirm**, because the query selects all links with `status='pending'` even if `parent_accepted_at` already has a timestamp.

### 6.2 Confirm path

1. Parent presses **Confirm**.
2. Client calls `PATCH /parents/me/students/:student_id/accept` with `{ "accepted": true }`.
3. API writes `parent_accepted_at=now()`.
4. If `school_confirmed_at` already exists, it can set `status='verified'` immediately; otherwise, status remains `pending`.
5. UI says **“Child link accepted. The school must confirm it before records appear.”**
6. School Admin verifies the accepted link using `PATCH /students/:student_id/parents/:parent_id`, body `{ "status": "verified" }`.
7. Child becomes eligible to appear in the verified list after all additional authorization conditions pass.

The school verification API returns `409 Parent must accept the student link first` if acceptance is missing. The school can also set the relationship back to `pending`; that operation clears `school_confirmed_at`.

### 6.3 Decline path — discrepancy

**The current child-link Decline action does not persist a declined state.** The frontend sends `{ "accepted": false }` and displays **“Child link declined.”** But the backend changes `parent_accepted_at` to `NULL` while keeping `status='pending'`. The `student_parents` schema supports only `pending` and `verified`, not `declined`. Consequently, the pending-link list can immediately include that same request again, and a parent who has already confirmed but is still pending may repeatedly see **Confirm** and **Decline**.

This is a **behavioral defect in the current source**, not the intended end-user promise. The documentation website should not instruct a parent that declining a child request permanently removes it until the implementation is fixed and verified.

### 6.4 Administrative creation limitation

An invitation alone does not produce a pending student link. Although a school-authorized endpoint exists to create one (`POST /students/:student_id/parents`), the current School Admin parent-connections screen does **not** provide a corresponding creation action; it provides school invitations and management of **already existing** student-parent links. Path A avoids this limitation by creating a verified relationship during student enrollment.

For demonstrations of Path B, explicitly record how the pending link was created (e.g. a controlled, documented API operation on synthetic demo data), because the UI alone does not implement that step.

## 7. Verified children and access rules

### 7.1 The “Your children” list

After login, the dashboard requests `GET /parents/me/students`. Each returned child displays:

- Student's name.
- School name.
- Classroom name and roll number.
- **View records** or **Currently selected** label.

If the list is non-empty, the first child is selected automatically. When the list reloads, a previously selected child remains selected if still present; otherwise the first available child is chosen. Tapping another card selects that child and triggers its record requests. The interface is designed for **multiple linked children and more than one school**, but displays health records for only **one selected child at a time**.

If no child passes the checks, the screen displays **“No verified children linked”** and suggests contacting the school. Pending invitations and child-link requests may nevertheless appear above the empty-state message.

### 7.2 Exact read-access checks

The parent-specific verified-child list and per-child Hb/course reads require **all** of:

1. A valid parent JWT (`role='parent'`, positive `parent_id`), with an existing `parents.status='active'` account via `requireParentAuth`.
2. `student_parents.parent_id` matches the authenticated parent and `student_parents.status='verified'`.
3. An `school_parents` association for the **student's classroom's school** and the parent, with `status='active'`.
4. `parents.phone_verified_at IS NOT NULL`.

The shared tablet-dose **read** endpoint uses the same linked-child/school-association/phone-verification check for the parent branch, though it starts with generic JWT middleware rather than `requireParentAuth` (see §11 security finding).

```mermaid
flowchart TD
    A["Parent requests child records"] --> B{"Verified parent-child link?"}
    B -- "No" --> X["Records denied"]
    B -- "Yes" --> C{"Active school association?"}
    C -- "No" --> X
    C -- "Yes" --> D{"Phone verified?"}
    D -- "No" --> X
    D -- "Yes" --> E["Records returned"]
```

Unauthorized parent-specific Hb/course requests deliberately respond with a generic **`404 Student not found`**, rather than exposing whether another parent's student exists. A `404` may therefore mean either the ID is nonexistent **or** the caller lacks the required link.

## 8. Dashboard loading, refresh and failure states

The dashboard uses three different loading phases:

1. **Initial session/children:** Retrieve `parent_token` from AsyncStorage, load verified children and then load invitation/link requests.
2. **Access requests:** Fetch invitations and pending links **in parallel** using `Promise.allSettled`. A failure in one does not necessarily hide the other's successful results. Partial failure shows **“Some access requests could not be loaded. Pull to refresh and try again.”**
3. **Selected-child records:** Fetch Hb tests, tablet courses and tablet doses **in parallel**, again with `Promise.allSettled`, so one section can display records even if another fails. There is an overall **Retry records** action and individual inline errors.

The screen clears prior selected-child record arrays before a new fetch. It uses a request-incrementing reference to prevent results from an earlier child's fetch overwriting a newer selection. After a mutation, the relevant dashboard data is reloaded.

The user can pull down to refresh the dashboard. This reloads children and access requests, then also attempts the current selected child's records. Because refresh works with the previous selection captured by the current render, an immediately changing selection can cause a redundant detail request, but the request ID guard is intended to prevent stale display.

On any explicitly detected `SESSION_EXPIRED` error, the portal clears saved parent credentials and returns to login. Ordinary network/server failures show a message, preserving the session for retry.

**Interpretation of counters during partial failures:** The three summary metrics are simple lengths/counts of the arrays successfully loaded. If a request fails and the array is empty, its summary number may display `0` even though the actual record count is unknown; consult the inline load error before treating zero as a clinical/reporting fact.

## 9. Health records and read-only information

### 9.1 Summary cards

| Dashboard label | Exact computation | Interpretation |
| --- | --- | --- |
| **Recorded Hb tests** | `hbTests.length` | Number of returned Hb-test rows for selected child, not number of abnormal tests |
| **Tablet courses** | `courses.length` | Number of returned supplementation-course rows |
| **Doses reported** | Count of dose rows where `status === 'taken'` | Count marked taken; not a compliance percentage or number scheduled |

These counters do not independently query an aggregate endpoint. They derive from the selected child's currently loaded lists and can be incomplete under partial-fetch failure.

### 9.2 Hb test history

`GET /parents/me/students/:student_id/hb-tests` returns Hb rows ordered by `test_date DESC, created_at DESC`. Each card displays:

- **Hb `<value>` g/dL**.
- **Test date:** date shown as `YYYY-MM-DD`.

The API also returns `test_id`, `student_id`, `recorded_by`, `created_at`, but the parent card does **not** display the recording teacher, clinical classification, reference range, anemia severity, diagnoses, treatment recommendations, or follow-up interpretation. A parent cannot create or edit Hb tests here.

Empty state: **“No Hb tests have been recorded for this child.”** Error state: **“Hb history could not be loaded.”**

### 9.3 Tablet supplementation courses

`GET /parents/me/students/:student_id/tablet-courses` returns rows ordered by `start_date DESC, created_at DESC`. Each card displays:

- **Course #`course_id`**.
- **Start:** `YYYY-MM-DD`.
- **End:** `YYYY-MM-DD`.

The API also provides the linked Hb `test_id` and creation timestamp, but the Parent Portal does not surface those details, dose strength, number of tablets, prescriber information, or instructions. Course creation and weekly schedule generation are documented under Module 3.

Empty state: **“No tablet courses have been recorded for this child.”** Error state: **“Tablet-course information could not be loaded.”**

### 9.4 Dose schedule listing

`GET /students/:student_id/tablet-doses` returns **all doses for the selected student** ordered by `scheduled_date ASC, created_at ASC`. The parent UI places them in one schedule, not nested by course. The response includes `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, and `reported_by`. The card shows the scheduled date, a derived status label, and either a report button or the report date. It does not display the course ID, the reporting parent's name or the full reporting timestamp.

Empty state: **“No dose schedule has been recorded for this child.”** Error state: **“Dose schedule could not be loaded.”**

## 10. Dose reporting: what “Mark taken” really does

### 10.1 Status labels and date rules

The dashboard compares the `YYYY-MM-DD` scheduled date with **the device's local calendar date**. It does not use a server-defined school timezone or a clinical time window.

| Persisted status | Scheduled date compared with local today | UI label | Action |
| --- | --- | --- | --- |
| `taken` | Any date | **Taken** | Shows `Reported YYYY-MM-DD` or `Reported`; no button |
| `scheduled` | Before today | **Overdue** | **Mark taken** |
| `scheduled` | Today | **Due today** | **Mark taken** |
| `scheduled` | After today | **Scheduled** | **Mark taken** |

**Crucial:** The button appears for **every `scheduled` dose**, including a date in the future. There is no frontend date guard and no backend rule forbidding early reporting. “Overdue” is a *display label*, not a separate stored database status. “Missed” is not a stored status.

### 10.2 Parent workflow

1. Open the dashboard, choose the correct child and review the **Dose schedule**.
2. Find the intended date/dose row and tap **Mark taken**.
3. The app calls `PATCH /tablet-doses/:dose_id` with exactly `{ "status": "taken" }`.
4. On success, the database changes the dose from `scheduled` to `taken`, records server time in `taken_at`, and records the authenticated parent's ID in `reported_by`.
5. The UI shows **“Dose marked as taken.”**, reloads that child's records and subsequently displays **Taken** with the report date.

There is no in-app pre-submission confirmation, no undo action, no proof of ingestion, no tablet quantity field, and no reason/comment capture. Marking a dose means a parent **reported** it taken; it is not independently verified medication administration.

### 10.3 Exact update contract

Request:

```http
PATCH /tablet-doses/123
Authorization: Bearer <parent-jwt>
Content-Type: application/json
```

```json
{ "status": "taken" }
```

Representative success (**illustrative IDs/dates/timestamp**):

```json
{
  "tablet_dose": {
    "dose_id": 123,
    "course_id": 9,
    "scheduled_date": "2026-12-04",
    "status": "taken",
    "taken_at": "2026-11-30T09:25:00.000Z",
    "reported_by": 42
  }
}
```

The actual JSON serialization of timestamp columns depends on the database/driver runtime. The sample is not a promise about exact date formatting in every deployment.

### 10.4 One-way update behavior

- Exactly one request-body key is accepted: `status`, with value `"taken"`.
- Invalid payload/ID results in `400`.
- Already-`taken` doses return **`400 Tablet dose has already been reported`**.
- An unknown or inaccessible dose returns **`404 Tablet dose not found`**.
- The database constraint requires scheduled doses to have `taken_at=NULL`, `reported_by=NULL` and taken doses to have both populated.
- Reversing a mistaken report would currently require an authorized backend/data correction outside the Parent Portal; no user-facing reversal workflow is implemented.

## 11. Backend and frontend API contract index

Unless noted as public, all Parent Portal endpoints require an `Authorization: Bearer <parent-token>` header. The shared dose-read route accepts several roles but applies parent-specific checks for parent tokens.

| Method | Path | UI origin | Body / key success payload | Access requirements |
| --- | --- | --- | --- | --- |
| `POST` | `/parents/login/request-otp` | **Send OTP** | `{phone_number}` → `message`, `expires_in_seconds`; development-only `otp` possible | Public, validated Indian phone; delivery/cooldown/rate limits |
| `POST` | `/parents/login/verify-otp` | **Verify OTP** | `{phone_number, otp}` → `token`, `parent_id` | Public, valid unexpired OTP and active parent |
| `GET` | `/parents/me/school-invitations` | School invitation section | `invitations: []` | Authenticated active parent; pending invitations only |
| `PATCH` | `/parents/me/school-invitations/:school_id` | Invitation **Accept/Decline** | `{status:"active"|"declined"}` → `association` | Own `pending` association |
| `GET` | `/parents/me/pending-student-links` | Child link section | `student_links: []` | Own pending links with active school association |
| `PATCH` | `/parents/me/students/:student_id/accept` | **Confirm/Decline** child link | `{accepted:true|false}` → `student_parent` | Own `pending` child link and active school association |
| `GET` | `/parents/me/students` | **Your children** | `students: []` | Verified child + active school association + verified phone |
| `GET` | `/parents/me/students/:student_id/hb-tests` | Hb history | `hb_tests: []` | Same verified child access |
| `GET` | `/parents/me/students/:student_id/tablet-courses` | Tablet courses | `tablet_courses: []` | Same verified child access |
| `GET` | `/students/:student_id/tablet-doses` | Dose schedule | `tablet_doses: []` | Shared role route; parent-specific verified child + active association + verified phone |
| `PATCH` | `/tablet-doses/:dose_id` | **Mark taken** | `{status:"taken"}` → `tablet_dose` | Parent role, verified link, verified phone; **active school association check missing in current handler** |

### 11.1 Related school-side APIs, not parent actions

| Method | Path | Function in end-to-end workflow |
| --- | --- | --- |
| `POST` | `/students` | School enrolls student; optional parent phone **auto-activates** association and **auto-verifies** child link |
| `POST` | `/school/parents/invitations` | School creates/reuses parent association and pending invitation |
| `GET` | `/school/parents` | School sees its associated parents |
| `PATCH` | `/school/parents/:parent_id/revoke` | School revokes association |
| `POST` | `/students/:student_id/parents` | School creates pending child link; API exists, UI creation action is missing |
| `GET` | `/students/:student_id/parents` | School reviews linked parent relationships |
| `PATCH` | `/students/:student_id/parents/:parent_id` | School final-verifies relationship after parent acceptance |

### 11.2 Representative read responses

These **synthetic illustrations** show the field shape useful for generating website tables and API examples. They are not captured from a real student's account.

`GET /parents/me/students`:

```json
{
  "students": [
    {
      "student_id": 18,
      "first_name": "Example",
      "last_name": "Student",
      "roll_number": 7,
      "classroom_id": 3,
      "class_name": "Class 7 A",
      "school_name": "Example School"
    }
  ]
}
```

`GET /parents/me/pending-student-links`:

```json
{
  "student_links": [
    {
      "student_id": 18,
      "parent_id": 42,
      "relationship": "Mother",
      "status": "pending",
      "parent_accepted_at": null,
      "school_confirmed_at": null,
      "first_name": "Example",
      "last_name": "Student",
      "roll_number": 7,
      "class_name": "Class 7 A",
      "school_id": 2,
      "school_name": "Example School"
    }
  ]
}
```

`GET /parents/me/students/:student_id/hb-tests`:

```json
{
  "hb_tests": [
    { "test_id": 55, "student_id": 18, "test_date": "2026-11-20", "hb_level": "11.2", "recorded_by": 6, "created_at": "2026-11-20T10:00:00.000Z" }
  ]
}
```

`GET /parents/me/students/:student_id/tablet-courses`:

```json
{
  "tablet_courses": [
    { "course_id": 9, "student_id": 18, "test_id": 55, "start_date": "2026-11-23", "end_date": "2027-01-04", "created_at": "2026-11-21T10:00:00.000Z" }
  ]
}
```

`GET /students/:student_id/tablet-doses`:

```json
{
  "tablet_doses": [
    { "dose_id": 123, "course_id": 9, "scheduled_date": "2026-12-04", "status": "scheduled", "taken_at": null, "reported_by": null }
  ]
}
```

### 11.3 Common errors and response behavior

| HTTP code | Example / trigger | Parent-facing outcome |
| --- | --- | --- |
| `400` | Invalid phone / invalid OTP format / invalid path ID / unsupported status | API message displayed on relevant action |
| `400` | `Only status: taken is allowed` | Invalid tablet report payload (app itself sends valid payload) |
| `400` | `Tablet dose has already been reported` | Dose error near schedule; refresh may show Taken |
| `401` | Invalid/expired OTP | Login cannot proceed |
| `401` | Missing/expired/invalid protected JWT; inactive parent on `requireParentAuth` | Protected wrapper maps to `SESSION_EXPIRED`, clears session and redirects |
| `404` | `Student not found` or `Tablet dose not found` | Not found **or** not authorized; no existence disclosure by child-specific reads |
| `404` | `Invitation not found` / `Student link not found` | Request no longer pending or not owned/eligible |
| `429` | Phone cooldown or IP request limit | Retry later; login UI displays server message but no countdown |
| `503` | OTP SMS delivery not configured | Unable to request login OTP; server configuration required |
| Network/server error | Unreachable server or failing query | Generic connection or API error, with refresh/retry where available |

One frontend nuance: `school-api.js` maps **public OTP verification** `401` to a generic **“Your email or password is incorrect.”** message despite this being a **phone/OTP** login. This misleading error text should be corrected before final screenshot-based documentation.

## 12. Data model and state transitions

### 12.1 Related entities

| Table | Key fields used by Parent Portal | Constraints / role |
| --- | --- | --- |
| `parents` | `parent_id`, unique `phone_number`, `status`, `phone_verified_at`, `expo_push_token` | Parent identity; allowed status `active`/`inactive` |
| `school_parents` | Composite `(school_id,parent_id)`, `status`, `invited_at`, `accepted_at`, `revoked_at` | School membership; pending/active/declined/revoked, added in migration 002 |
| `student_parents` | `(student_id,parent_id)`, `relationship`, `status`, `parent_accepted_at`, `school_confirmed_at` | Child link; only `pending`/`verified` status |
| `schools` | `school_id`, `school_name` | Identifies school for pending invitations and linked children |
| `classrooms` | `classroom_id`, `school_id`, `class_name` | Locates each student's school for access checks |
| `students` | `student_id`, `classroom_id`, first/last name, `roll_number` | Selected child and student ownership |
| `hb_tests` | `test_id`, `student_id`, `test_date`, `hb_level`, `recorded_by` | Read-only Hb history (DB `numeric(4,1)`) |
| `tablet_courses` | `course_id`, `student_id`, `test_id`, `start_date`, `end_date` | Read-only supplementation courses |
| `tablet_doses` | `dose_id`, `course_id`, `scheduled_date`, `status`, `taken_at`, `reported_by` | Dose read/report; status only `scheduled` or `taken`, reporter FK to parent |

One parent can connect to several schools through `school_parents` and several students through `student_parents`; a student's school is determined by their current classroom. Parent health reads join these relationships rather than trusting a client-supplied school ID.

### 12.2 States to explain carefully

**School association:**

```mermaid
stateDiagram-v2
    [*] --> pending: School invitation
    pending --> active: Parent accepts
    pending --> declined: Parent declines
    active --> revoked: School revokes
    revoked --> pending: School re-invites
```

**Student-parent link:**

```mermaid
stateDiagram-v2
    [*] --> pending: School links parent
    pending --> pending: Parent confirms, school not yet confirmed
    pending --> verified: Parent accepted and school confirms
    verified --> pending: School sets pending
    [*] --> verified: Student enrolled with parent phone
```

There is deliberately no `declined` student-link state in this diagram: the implemented backend does **not** persist one. The **student enrollment** shortcut to `verified` and the **pending link** approval path are distinct.

## 13. Privacy, authorization and security notes

1. **Role separation:** `requireParentAuth` checks token role and active parent status for most parent routes. A school or teacher JWT cannot substitute for a parent JWT.
2. **Scope of access:** Parent-specific Hb/course reads require verified link + active school association + phone verification, returning a generic `404` otherwise.
3. **One shared endpoint:** `GET /students/:student_id/tablet-doses` accepts school, teacher and parent roles with separate branches. Its parent branch checks link/association/phone but does not call `requireParentAuth` and therefore does not independently check `parents.status='active'` on every request. An existing parent JWT for an inactive parent may still satisfy that branch if the other fields remain valid. **Source-based authorization inconsistency, not runtime-tested.**
4. **Important write-access gap:** `PATCH /tablet-doses/:dose_id` verifies `student_parents.status='verified'` and `parents.phone_verified_at` but **omits the `school_parents.status='active'` join** used by the read endpoints. A parent whose association was revoked could potentially issue a direct PATCH for a previously known dose ID, despite no longer being able to view that student's records through the normal dashboard. This is a **source-supported security concern requiring dedicated integration testing and a backend fix**. The UI itself does not provide an easy way to retrieve such a dose after revocation; that does not resolve the endpoint-level gap.
5. **OTP handling:** OTPs are generated using cryptographic randomness, stored only as hashes in process memory, limited by expiry/attempts/cooldowns, and consumed after success. A password is not used for the parent login flow.
6. **Session persistence:** The parent JWT is stored in React Native AsyncStorage as `parent_token`. The current frontend does not add a biometric/PIN gate or refresh-token flow. Production security review should evaluate local-storage threat model and device sharing.
7. **No patient-data export in parent UI:** Sensitive Hb/dose values are rendered to the authenticated user; screenshots/demo material must use synthetic data and avoid publishing real identifiers.
8. **Clinical framing:** Hb records are measurements, not diagnoses. Dose rows reflect parent reports, not guaranteed ingestion; no clinical decision support is implemented on this dashboard.

## 14. Implementation findings to resolve before final publication

The following are **source review findings**, not measured incident reports. Severity indicates likely importance for documentation, privacy or correct workflows.

| ID | Priority | Finding | Source evidence | Consequence / follow-up |
| --- | --- | --- | --- | --- |
| P-01 | **High — access** | Dose-report PATCH does not require active `school_parents` association | `index.js` `/tablet-doses/:dose_id` vs parent dose GET | Add association check to both lookup and UPDATE; integration-test revoked association |
| P-02 | **High — workflow** | Child-link **Decline** leaves link in `pending` and clears acceptance only | `index.js` `/parents/me/students/:student_id/accept` | Request can reappear; define declined/cancelled handling and update schema/UI |
| P-03 | **Medium — access** | Shared tablet-dose GET parent branch omits active-parent-status check done by `requireParentAuth` | `index.js` `/students/:student_id/tablet-doses` | Consider uniform parent auth middleware; test inactive parent |
| P-04 | **Medium — workflow** | Declined school invitation is not reset on re-invitation (only `revoked` is) | `index.js` `/school/parents/invitations` conflict update | School cannot restore declined request through same API; define re-invite policy |
| P-05 | **Medium — workflow** | School UI lacks action to create pending child-parent link after invitation | School Admin `parents.jsx` vs `POST /students/:student_id/parents` | Path B incomplete entirely through UI; create workflow or explain admin/API workaround |
| P-06 | **Medium — consent** | Student enrollment with parent phone directly verifies link and timestamps without parent review | `index.js` `POST /students` | Document shortcut and decide whether explicit parent consent is required |
| P-07 | **Medium — data integrity** | Student create response labels contact `pending` even though inserted link is `verified` | `index.js` `POST /students` | Correct response or clarify status semantics |
| P-08 | **Medium — reporting** | Future `scheduled` doses can be marked taken | `dashboard.jsx` button condition and `index.js` PATCH | Decide whether early reporting is allowed; enforce date rules if not |
| P-09 | **Medium — operation** | OTPs, per-phone cooldowns and IP rate limits live only in per-process memory | `index.js`, `otp.js` | Multi-instance/restart behavior; consider shared durable ephemeral store |
| P-10 | **Low — UX** | Public OTP `401` renders email/password error text | `school-api.js` shared request wrapper | Show phone/OTP-specific message |
| P-11 | **Low — UX** | UI says “OTP sent” after generic success, including unknown/inactive numbers; no resend countdown | `login.jsx`, request-OTP route | Keep privacy-safe response but make help text accurate |
| P-12 | **Low — UX/data** | Counters show zero from cleared arrays when a section's fetch fails | `dashboard.jsx` parallel loads and summary cards | Use unknown/error state for unavailable metric rather than implied zero |

These findings belong in the project's internal developer/maintainer documentation. For a public parent help website, describe current supported actions truthfully and include appropriately scoped user-facing caveats without disclosing operational exploit instructions.

## 15. Troubleshooting and help-desk decision tree

### “I never received an OTP.”

1. Check the phone matches the one registered at school, including the `+91` format.
2. Wait at least 60 seconds before attempting another request (IP limits may also apply).
3. Remember that a generic request-success banner does not prove the phone is registered or SMS was delivered.
4. Check whether the API has a configured OTP SMS delivery provider and whether the SMS provider accepted the request.
5. If the school has no parent record for the phone, ask school staff to add/invite the contact; the app has no parent self-signup.

### “My OTP is invalid or expired.”

1. Use the latest code within five minutes; enter exactly six digits.
2. An OTP has five incorrect attempts before being removed.
3. A server restart can invalidate an outstanding code because storage is process-local.
4. Return to the phone step and request another code after cooldown, if necessary.

### “I signed in, but my child is missing.”

1. Confirm the correct phone was used and OTP verification succeeded.
2. Check **School invitations**; accept a pending association if appropriate.
3. Check **Child link requests**; confirm a relevant pending link.
4. Ask School Admin to verify any parent-accepted child link.
5. Ask School Admin whether the child was enrolled with the correct phone and is in the expected school/class.
6. If the association was revoked or the link became pending, visibility is intentionally removed by the child-read endpoints.

### “I accepted the child link, but it still says pending.”

The API normally leaves the relationship `pending` until the school verifies it. The request may continue appearing even after acceptance because the pending-query filters only by status, not by `parent_accepted_at`. Ask School Admin to confirm the link.

### “I declined a child link, but it came back.”

This matches the current source discrepancy P-02. The backend does not record a persistent decline. Support should escalate rather than claim the decline is permanent.

### “My child's Hb/course/dose section is empty.”

Check whether that section shows a loading error. If it does, use **Retry records** or pull to refresh. If there is no error and the section says no data exists, the teacher/school may not yet have recorded a test, course, or generated schedule. A zero summary count during failed load is not proof of no records.

### “I marked the wrong tablet as taken.”

No reversal is offered through the current parent interface; already reported doses cannot be marked again. Escalate through the project's authorized data-correction process. Do not advise a parent to attempt direct database changes.

### “It says my session expired.”

A protected API `401` triggers clearing of `parent_token`, `parent_id` and `parent_phone` and redirects to login with an expiry message. Sign in again with a new OTP; a stored JWT lasts up to seven days, subject to server validation.

## 16. Suggested documentation-website layout

The following page hierarchy is a **future content plan**, not a website currently built:

1. **Parents → Get access** — who registers the phone, two onboarding paths, why being invited does not yet reveal a child.
2. **Parents → Sign in with OTP** — illustrated two-step walkthrough, code expiry, request limits, common problems.
3. **Parents → School invitations** — accept/decline, school association, distinctions from child links.
4. **Parents → Confirm your child** — pending link approval, school final confirmation, verified-child list.
5. **Parents → View health records** — Hb history and tablet courses; explain read-only scope and units.
6. **Parents → Track tablets** — scheduled/due/overdue/taken labels, report action, report-only semantics, no undo.
7. **Parents → Troubleshoot** — missing child, expired session, empty data, reporting mistake.
8. **Developers → Parent APIs & access** — endpoint matrix, schema, status transitions, security review and integration test cases.

For user-facing pages, capture each illustration using **synthetic demo identities** with a visible footer note: *Screens and sample records are illustrative; dates and names may vary.*

## 17. Screenshots and visual assets still required

Do **not** treat the following as completed screenshots. They are the capture checklist for a future controlled app run.

| Screenshot ID | Expected screen/state | What it should prove |
| --- | --- | --- |
| `P-S01` | Role selection with Parent option | Parent entrypoint |
| `P-S02` | Phone input and validation error | Indian mobile-number rules |
| `P-S03` | OTP entry + success feedback | Two-step login |
| `P-S04` | Pending school invitation | School-name/date and Accept/Decline buttons |
| `P-S05` | Pending child-link card | Student/class/roll/relationship and Confirm/Decline |
| `P-S06` | No verified children linked | No-access/empty state, with or without pending requests |
| `P-S07` | Two verified children on dashboard | Selection UI and multi-child support |
| `P-S08` | Hb tests and tablet-course cards | Read-only record fields |
| `P-S09` | Dose statuses: Taken, Overdue, Due today, Scheduled | Label calculation and report eligibility |
| `P-S10` | Mark-taken success / reported date | Action and resulting status |
| `P-S11` | Partial record load error + Retry records | Independent error handling |
| `P-S12` | Expired session and sign out | Session lifecycle |

Also capture a diagram of **School Admin → Parent → School Admin** handoffs using verified synthetic fixture records after Module 5's cross-role analysis is complete.

## 18. Safe verification and test checklist

The following are **proposed** checks; they have not been run for this documentation review. Use a **dedicated test database** different from `DATABASE_URL`, synthetic students, and non-production SMS/mock delivery. Never test by mutating production health records.

### 18.1 Login and OTP

- [ ] Registered active parent gets OTP under configured development/mock provider; invalid phone gets `400`.
- [ ] Unknown/inactive phone returns generic response and cannot complete verification.
- [ ] OTP expires after five minutes and is consumed after success.
- [ ] Wrong OTP is rejected, including fifth failed attempt.
- [ ] Per-phone 60-second cooldown and 429 response function as intended.
- [ ] Seven-day JWT authenticates only as parent and is rejected when expired.
- [ ] Inactive parent account is blocked on protected parent-specific routes.
- [ ] End-user error text for OTP-specific `401` is reviewed.

### 18.2 Association and child links

- [ ] Path A: student creation with parent phone writes active school association and verified child link but requires OTP-verified phone for child read.
- [ ] Path B: invitation alone does not reveal the child; acceptance alone does not create child link.
- [ ] Parent acceptance leaves link pending; school confirmation moves it to verified.
- [ ] A parent cannot accept another parent's pending link or a link from a non-active school.
- [ ] A parent with children at multiple schools sees only currently authorized children.
- [ ] Revoking a school association removes child from parent list and denies Hb/course/dose reads.
- [ ] Re-invitation of a declined association reproduces or disproves P-04.
- [ ] Declining a child link reproduces or disproves P-02.
- [ ] School Admin UI's pending-link creation gap is confirmed in browser/device walkthrough.

### 18.3 Health records and tablet reporting

- [ ] Parent sees correct child-scoped Hb tests, course dates and ordered doses; cannot view another parent's child.
- [ ] Partial failure leaves successful health sections usable and shows inline errors.
- [ ] Switching children quickly never displays the previous child's record list.
- [ ] Due/overdue/taken labels match device local day across midnight/timezone cases.
- [ ] Parent can mark own scheduled dose taken; `taken_at` and `reported_by` persist.
- [ ] Repeat mark-taken fails; `missed` or other payload status is rejected.
- [ ] Future-date early reporting is either accepted as observed in source or corrected.
- [ ] **Security regression P-01:** revoked parent cannot PATCH a formerly known dose ID.
- [ ] **Security regression P-03:** inactive parent cannot access shared parent dose-read branch.
- [ ] Parent logout removes all three parent storage keys and returns to login.

### 18.4 Existing test evidence and limitations

The repository contains `anemia-tracker-api/test/otp.test.js` for phone validation, mock/Twilio behavior, dev OTP gating and resend cooldown. `anemia-tracker-api/test/authorization.test.js` includes parent enrollment/link authorization, invitation safety, and tests that a different parent cannot report a dose while the owner can. Some authorization tests **skip** without a distinct `TEST_DATABASE_URL`; their mere existence does not verify behavior in this analysis environment. Current tests do not conclusively cover the revoked-school PATCH gap, inactive-parent shared dose GET gap or durable child-link decline behavior.

**Review policy:** The documentation pass read the code and tests but did **not** execute database-changing tests or interact with real parent phone numbers.

## 19. File-by-file source evidence and analysis boundary

The following file inventory records exactly which sources underpin this module. Some cross-role functions appear in files already analyzed in earlier modules; reviewing the relevant portions again does not mean the entire repository has been audited.

| Source file | Area inspected | Why it matters |
| --- | --- | --- |
| [`anemia-tracker/src/app/parent/_layout.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/parent/_layout.jsx) | Whole file | Parent route stack/header |
| [`anemia-tracker/src/app/parent/login.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/parent/login.jsx) | Whole file | Phone validation, OTP request/verify, session storage and navigation |
| [`anemia-tracker/src/app/parent/dashboard.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/parent/dashboard.jsx) | Whole file | All invitations, child links, selection, Hb/course/dose UI, refresh, errors, logout |
| [`anemia-tracker/src/lib/school-api.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/lib/school-api.js) | Shared request wrapper and parent endpoint functions | Bearer auth, `SESSION_EXPIRED`, API route mapping |
| [`anemia-tracker/src/lib/navigation.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/lib/navigation.js) | Stored-session logic | Parent session redirect and role startup priority |
| [`anemia-tracker/src/app/school/parents.jsx`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker/src/app/school/parents.jsx) | Parent connection list, invitations and existing-link management | Confirms absence of a pending-link creation button |
| [`anemia-tracker-api/index.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/index.js) | Auth, OTP, parent reads, invitations, pending links, student creation, school link verification, dose GET/PATCH | Backend data rules, access control, known gaps |
| [`anemia-tracker-api/otp.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/otp.js) | Whole helper file | Phone normalization, cooldown, SMS providers, dev behavior |
| [`anemia_tracker_schema.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia_tracker_schema.sql) | Parent, student-parent, Hb, courses, doses definitions | Constraints, keys and recorded fields |
| [`anemia-tracker-api/migrations/002_school_parent_associations.sql`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/migrations/002_school_parent_associations.sql) | Whole migration | School association statuses, approvals and backfill |
| [`anemia-tracker-api/test/otp.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/otp.test.js) | Phone, provider, dev gating, cooldown and API test cases | Source-level test coverage |
| [`anemia-tracker-api/test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/authorization.test.js) | Relevant parent, school-association, student-link and dose tests | Role isolation and current coverage gaps |
| [`anemia-tracker-api/README.md`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/README.md) | OTP provider/deployment notes | Production vs development configuration |

**Scope boundary:** The Parent Portal's three route files were inspected in full. Relevant portions of shared client code, Express backend, schema, migration, tests and README were inspected for their direct interactions with Parent Portal. This is **not** a claim that every unrelated backend route, migration, configuration or source file has been exhaustively analyzed; those belong to Modules 5–9.

## 20. Handoff to upcoming modules

| Upcoming chapter | Parent Portal facts to carry forward |
| --- | --- |
| **Module 5 — Cross-role workflows** | Path A vs Path B; school invitation → parent acceptance → pending child link → school verification; teacher Hb/course → parent dose report; timing/consent gaps |
| **Module 6 — Database and migrations** | Parent phone uniqueness, `school_parents`, `student_parents`, verification timestamps, dose status constraints, reporter FK |
| **Module 7 — Full backend API** | All eleven parent/client endpoints plus six related school operations; role-specific guards and access discrepancies |
| **Module 8 — Architecture and deployment** | Twilio/dev OTP config, 7-day JWT, AsyncStorage, in-memory OTP/rate limits, deployment scaling limitations |
| **Module 9 — Testing and maintenance** | P-01 through P-12 review items, dedicated test DB, privacy-safe screenshots, acceptance and regression checklist |

---

**Module 4 checkpoint:** Parent Portal source review and documentation are complete at the pinned commit. Device/browser behavior, screenshots, clinically appropriate text review, and security/integration verification are **not** yet complete. **Stop here before Module 5** until the project owner explicitly requests the next module.
