# Module 9 — Testing, Troubleshooting, Maintenance and Honest Feature Status

> **Project:** Anemia Tracker  
> **Repository:** [amitt39/anemia-tracker-app](https://github.com/amitt39/anemia-tracker-app)  
> **Pinned revision:** [`edd63cc61ac5890bb7d9d915ab0a8f8b83783302`](https://github.com/amitt39/anemia-tracker-app/tree/edd63cc61ac5890bb7d9d915ab0a8f8b83783302)  
> **Reviewed:** 30 November 2026  
> **Status:** **Source-documented; no complete live or production test performed.**  
> **Audience:** Maintainers, QA engineers, contributors, students learning full-stack development, and readers evaluating project completeness.  
> **Related modules:** [01 Authentication](./01-authentication-and-role-selection.md) · [02 School Admin](./02-school-admin-portal.md) · [03 Teacher](./03-teacher-portal.md) · [04 Parent](./04-parent-portal.md) · [05 Workflows](./05-cross-role-end-to-end-workflows.md) · [06 Database](./06-database-and-migrations.md) · [07 API](./07-full-backend-api-reference.md) · [08 Setup/Deployment](./08-architecture-local-setup-and-deployment.md).

This chapter is the project's **testing and operations handbook** *and* its central **feature-status / known-limitations register**. A feature may have a screen, an API endpoint and automated test code yet still not be fully operational, integrated or configured for production. That distinction is especially important because Amit built this as a **learning project**: production SMS payment/provider setup and other commercial infrastructure were not part of the original scope.

## 1. Evidence standard: what we can honestly say

The source review provides precise descriptions of existing code, but **code existence is not proof of runtime success**. The following labels are used throughout this chapter:

| Status label | Meaning | Appropriate public-doc wording |
| --- | --- | --- |
| **Implemented in source** | Frontend/handler and associated logic exist in pinned code | “The project implements …”; do **not** automatically say “works in production” |
| **Automated test defined** | A checked-in test case asserts a behavior | “Covered by a test case”; don't say “test passed” without its run result |
| **Source-verified limitation** | Code conclusively lacks a promised action or intentionally refuses a mutation | “Currently unavailable / not implemented” |
| **Developer-reported locally working** | Amit reports behavior he saw locally | “Reported working in local development”; review has **not** independently reproduced it |
| **Configuration-dependent** | Function needs environment credentials, paid/approved provider, browser/domain policy or network | “Requires configuration and real integration verification” |
| **Unverified** | No trustworthy test or run evidence yet | “Not yet verified”; never silently classify it as broken or working |
| **Source-derived risk** | Code suggests an authorization, workflow or deployment defect | “Requires isolated regression test and possibly a fix”; do not present as an observed exploit |
| **Production-verified** | End-to-end deployed flow has been safely observed with evidence | **None established in this documentation review** |

**Reader expectation:** Anemia Tracker is an educational prototype with real code paths for three roles. It should not be described as a certified clinical system, fully hosted production app, or operational paid-SMS service. Do not claim Hb recording automatically diagnoses anemia or that a scheduled tablet was actually ingested because a button changed its status.

### 1.1 Evidence recorded so far

- **Source pinned:** Git commit `edd63cc61ac5890bb7d9d915ab0a8f8b83783302`; 88 tracked Git files.
- **Backend inventory:** 69 declared Express routes, exhaustively mapped and source-matched in Module 07.
- **Automated tests:** **46 named test cases** across four `.test.js` files, fully inventoried below. The named tests are **not** a complete 69-endpoint integration suite.
- **Observed check:** Backend `npm run check` passed syntax checks on entry/OTP/seed scripts during Module 08; **9 additional test/maintenance JavaScript files parsed without syntax error** during Module 09, with no code executed.
- **Not run in this documentation workflow:** `npm ci` for either package; `npm test`; DB migrations; API/server HTTP flow; Expo lint/TS/export; real-device login; SMS/email provider; hosted site; deployment.
- **User-provided context:** Amit reports parent OTP works in local development but has not paid/configured a production SMS service. School forgot-password and other features may be untested or incomplete. These are **reports**, not measured production outcomes.
- **Unchanged application:** The codebase was analyzed without editing frontend, backend, SQL, deployment config or the separate Vite documentation website.

## 2. Test architecture and execution dependencies

`anemia-tracker-api/package.json` defines:

```json
{
  "scripts": {
    "check": "node --check index.js && node --check otp.js && node --check scripts/seed-demo-data.js",
    "test": "node test/otp.test.js && node test/email.test.js && node test/reset-school-password.test.js && node test/authorization.test.js"
  }
}
```

The frontend package defines `npm run lint` (`expo lint`) but **no `test` script**. Its README also suggests `npx tsc --noEmit` and `npx expo export --platform web`. No Jest/React Native Testing Library, Playwright, Detox, Maestro or E2E runner is configured in the checked-in frontend package scripts. This does not prove no testing was ever done manually; it describes the visible automated setup.

| Test file | Named cases | Dependence / strategy | What it cannot prove alone |
| --- | ---: | --- | --- |
| `test/otp.test.js` | **12** | Node `node:test`, OTP helper; starts Express on an ephemeral local port and stubs SQL/provider requests for selected HTTP cases | Real phone receipt, paid Twilio credentials, production SMS deliverability, multi-process OTP state |
| `test/email.test.js` | **3** | Direct email adapter unit tests with mocked `fetchImpl` | Actual sender-domain authentication, Resend account quota/delivery, production reset cookie flow |
| `test/reset-school-password.test.js` | **3** | Unit tests for **maintenance script**, not user-facing reset HTTP route | Email request→verify→complete end-to-end, session-version invalidation after script reset |
| `test/authorization.test.js` | **28** | Starts Express with fixtures in a dedicated PostgreSQL test database **only if opt-in conditions pass** | All 69 routes, every negative authorization case, live provider integration or frontend rendering |
| **Total** | **46** | Four files, sequential in `npm test` | Production readiness or full functional coverage |

The tests rely on **Node's built-in** `node:test` and `assert/strict`. The OTP test temporarily replaces the pool's query implementation; the authorization suite creates real synthetic rows and starts an ephemeral local HTTP server when enabled. These are **different levels of testing** and must not be combined into one vague “everything is tested” claim.

### 2.1 Why 28 authorization tests may all be skipped

The `authorization.test.js` guard is:

```js
const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const originalDatabaseUrl = process.env.DATABASE_URL;
const hasSafeTestDatabase =
  Boolean(testDatabaseUrl) && testDatabaseUrl !== originalDatabaseUrl;
```

Without that condition, every DB-dependent test is registered with a **skip reason**. The test file does **not** install the base schema/migrations automatically. On an accepted target, it creates schools, teachers, classes, students, parent associations and health fixtures, makes HTTP requests, and attempts cleanup afterward.

**Safety warning:** String inequality between two connection URLs is a **weak sanity check**, not proof they point to different actual databases. Different connection-string spellings/options can refer to the *same* target. The operator must verify the database name, host, credentials and contents independently. The fixture suite performs `INSERT`, `UPDATE` and `DELETE`; a failure/interrupt may leave residual test rows. Never run with production or shared real-student data, even if the URL string comparison passes.

### 2.2 Coverage map and trust levels

```mermaid
flowchart TB
    A["Source review"] --> B["46 named automated tests"]
    B --> C["18 unit/mocked cases"]
    B --> D["28 DB-gated cases"]
    C --> E["Independent service checks still required"]
    D --> E
    E --> F["Browser + device + provider verification"]
```

An automated unit test of a Twilio HTTP request shape **does not send** an SMS. A mocked Resend success **does not send** an email. A frontend button with an `onPress` handler **does not necessarily implement** the action named in its label. These distinctions should appear visibly on the documentation website.

## 3. Complete named test-case inventory (46 cases)

### 3.1 Parent OTP tests — 12 cases

All from [`test/otp.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/otp.test.js).

| # | Test behavior asserted | Evidence/limit |
| ---: | --- | --- |
| OTP-01 | Valid Indian phone formats normalize; malformed/incomplete/wrong country/prefix inputs rejected | Pure helper test |
| OTP-02 | Mock provider available outside production, stores metadata but not OTP contents in mock delivery history | Fake delivery, no SMS |
| OTP-03 | Mock provider rejected in production | Security/availability gate |
| OTP-04 | Twilio adapter builds a form-encoded POST with recipient/message/auth | `fetchImpl` is mocked; **not** a live Twilio send |
| OTP-05 | Development OTP visibility requires explicit flag and is disabled in production | Provider-independent feature gate |
| OTP-06 | Phone cooldown normalizes keys and removes expired entries | In-memory only |
| OTP-07 | Mock delivery history has a bounded size | Helper memory contract |
| OTP-08 | Production parent OTP request returns 503 before querying DB when configured only with mock provider | Local HTTP test with stubbed pool |
| OTP-09 | Eligible mock request does not expose OTP without explicit dev gate | Local HTTP with stubbed active parent |
| OTP-10 | Eligible dev-gated request includes a 6-digit OTP | Local HTTP with stubbed active parent |
| OTP-11 | Expired OTP is rejected | Manipulates time, no actual 5-minute wait |
| OTP-12 | Five wrong attempts exhaust code and block later correct OTP | Stubbed DB; no SMS provider |

**Not proven by these tests:** Real-provider credit/number verification, delivery latency, blocked recipients, SMS gateway outages, multiple API replicas sharing OTP state, backend/frontend OTP UX, network loss mid-flow and production session behavior.

### 3.2 School email adapter tests — 3 cases

All from [`test/email.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/email.test.js).

| # | Test behavior asserted | Evidence/limit |
| ---: | --- | --- |
| MAIL-01 | Missing Resend configuration produces `EMAIL_DELIVERY_NOT_CONFIGURED` | No real request |
| MAIL-02 | Configured adapter builds correct Resend POST recipient/body with 5-minute wording | `fetchImpl` is mocked |
| MAIL-03 | Non-OK provider response is mapped to `EMAIL_DELIVERY_FAILED` | Mocked failure |

**Not proven:** Resend account/sender actually ready, delivered/received email, reset JWT/cookie, full UI flow, or security of cookies across deployed domains.

### 3.3 School password maintenance utility tests — 3 cases

All from [`test/reset-school-password.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/reset-school-password.test.js).

| # | Test behavior asserted | Evidence/limit |
| ---: | --- | --- |
| RESET-01 | Script refuses `NODE_ENV=production` | Script guard, not frontend forgotten-password feature |
| RESET-02 | Script requires valid positive school ID and explicit `--confirm` | Validation |
| RESET-03 | Missing school ID returns without database UPDATE | Mock pool; no real DB |

**Subtle but important:** This file tests an **interactive maintenance script** (`scripts/reset-school-password.js`), which is distinct from the end-user **`/schools/password-reset/request`, `/verify`, `/complete` HTTP workflow**. Passing these three tests does **not** prove the user's forgot-password button works.

### 3.4 Database-dependent authorization tests — 28 cases

All from [`test/authorization.test.js`](https://github.com/amitt39/anemia-tracker-app/blob/edd63cc61ac5890bb7d9d915ab0a8f8b83783302/anemia-tracker-api/test/authorization.test.js); **all 28 are skipped without qualifying `TEST_DATABASE_URL`**.

| # | Test's intended assertion | Coverage limitation / nuance |
| ---: | --- | --- |
| AUTH-01 | Own school profile returns safe fields, no password hash | Read contract |
| AUTH-02 | School profile rejects unauthenticated request | One path, 401 |
| AUTH-03 | School profile rejects invalid and expired bearer tokens | Basic token validation |
| AUTH-04 | School profile rejects teacher/parent tokens | Role boundary |
| AUTH-05 | Nonexistent school token rejected as invalid/expired | **Test name says “404” but assertions correctly expect 401**; misleading title |
| AUTH-06 | Fixture school association is `active`, child link is `verified` | Fixture/schema relationship; no real migration execution |
| AUTH-07 | School student enrollment with phone creates immediately verified/active link; child list requires OTP verification | Insert and read behavior; test deletes its temporary rows |
| AUTH-08 | School invitation upsert works and duplicate invite keeps same parent | Does **not** validate transaction atomicity across pool connections |
| AUTH-09 | Parent school-invitation list requires a parent token | Tests valid access; title overstates negative-role assertions |
| AUTH-10 | Teacher creation with missing fields rejected | 400 |
| AUTH-11 | Duplicate teacher email within school rejected | 409 |
| AUTH-12 | School teacher list/detail excludes teacher in another school | Cross-school restriction |
| AUTH-13 | Teacher edit for foreign school teacher rejected | 404 |
| AUTH-14 | Classroom cannot be reassigned to teacher of another school | 400 |
| AUTH-15 | Classroom list/detail/students scoped to school | School isolation |
| AUTH-16 | Duplicate classroom rejected; inactive teacher cannot be assigned | Duplicate accepts **either 400 or 409** in assertion; weak exact contract check |
| AUTH-17 | Classroom with related students cannot be deleted | DB FK 409 |
| AUTH-18 | Assigned teacher sees eligible parent contact, not unrelated school/student | Does not require OTP-verified phone in source |
| AUTH-19 | Assigned teacher can see multiple verified contacts | Temporary association added and removed |
| AUTH-20 | Teacher student read requires assigned class and teacher role; bad class ID rejected | Does not test all shared course/dose read variants |
| AUTH-21 | Invalid Hb input/date rejected | No valid Hb post/read E2E |
| AUTH-22 | Same-school parent can link to another student | Persists fixture link until general teardown |
| AUTH-23 | Other-school parent ID cannot be linked | 404 |
| AUTH-24 | Nonexistent parent ID gives generic missing-parent result | 404 privacy behavior |
| AUTH-25 | Duplicate parent-student link conflicts | 409 |
| AUTH-26 | Teacher dose-marking yields **409**, leaves dose unchanged; foreign teacher gets 404 | Explicit test that **feature is unavailable** |
| AUTH-27 | Parent cannot mark someone else's dose taken | 404 |
| AUTH-28 | Eligible parent can mark scheduled dose taken and is attributed | No revoked-association scenario or one-way repeat check |

**Totals:** 12 OTP + 3 email + 3 maintenance reset + 28 DB-gated authorization = **46**. There is no separate frontend component/browser test suite checked in. Many backend APIs and production conditions are **not** covered by these named cases.

## 4. Safe execution and test-result reporting

### 4.1 Non-destructive source checks

From the backend package directory:

```bash
npm run check
```

This parses selected API/OTP/seed files but does not connect to PostgreSQL or prove behavior. It **passed in Module 08's documentation review**. The additional syntax-only parsing of nine test/maintenance files passed during Module 09. Neither result should be called an end-to-end test.

Frontend checks, after installing its dependencies in a dedicated development environment:

```bash
cd anemia-tracker
npm run lint
npx tsc --noEmit
npx expo export --platform web
```

Those frontend commands **were not executed** in this review because package dependencies were not installed here. Static export additionally needs manual deep-link verification for dynamic student/class/teacher routes; see Module 08.

### 4.2 Safe backend test preflight

Only run the DB-backed portion after explicitly choosing an **isolated, disposable PostgreSQL database** with the base schema and all migrations:

1. Verify `DATABASE_URL` is a known development target; confirm its host/database manually.
2. Verify `TEST_DATABASE_URL` is a **different actual database**, not merely a syntactically different connection string.
3. Use synthetic rows only; no real school/student phone numbers or Hb records.
4. Confirm expected post-migration columns, including `school_parents`, `teachers.is_active`, `students.parent_contact_unavailable`, grade/section and school reset session version.
5. Read the test's `createFixtures()` and `cleanupFixtures()` SQL before authorizing it to write. A process crash can leave data even if cleanup normally runs.
6. Ensure you can discard/recreate this test database after a run; do not depend solely on fixture cleanup.
7. Run `npm test` **inside `anemia-tracker-api/`** and inspect each case's pass/fail/**skip** status. A skipped authorization suite is not a pass.

The exact connection strings should live in private environment/configuration, **not** in screenshots, shell histories attached to issues or copied documentation commands. The only safe automatic test default is to avoid running the DB cases unless their target has been consciously verified.

### 4.3 Test run record template

For each future run, maintain a small QA record:

```text
Date/time:
Git commit:
Environment: local / isolated test / staging
Platform: web / Android / iOS / API
Synthetic dataset version:
Commands executed:
Tests passed / failed / skipped:
Critical flows manually verified:
Provider status: mocked / configured but unverified / real verified
Result screenshots or redacted logs:
Known issues created or updated:
Reviewer:
```

Do not log secrets, unredacted phone numbers, personal student data, JWT tokens or reset codes. Preserve a clear distinction between **expected** and **observed** outputs.

## 5. Test coverage gaps and interpretation

The existing suites are useful, but they cover selected helper and API authorization behaviors—not the complete user journey, not a deployed release and not the actual third-party providers.

| Area | Present evidence | Missing verification | Suggested next test |
| --- | --- | --- | --- |
| Parent OTP | Twelve helper/provider-mock checks, including expiry and attempts | Twilio account, live SMS delivery, device reception, resilience across server restarts | Development synthetic-phone test, then explicitly authorized staging SMS integration |
| School password recovery | School reset **CLI** tests and source-coded web/API recovery | HTTP request → real Resend email → browser reset cookie → login in the intended hosting topology | Staging link-expiry, cookie and sender verification |
| School Admin | DB tests cover some teacher/class/parent operations | Full UI form submissions, empty/error screens, report export | Browser/device happy-path plus denied/error-path tests |
| Teacher | Tests include invalid Hb and intentional teacher dose rejection | Successful Hb UI round trip; course create → multi-dose schedule; partial-save recovery | Isolated API+UI sequence with injected second-call failure |
| Parent onboarding | Tests cover verified enrollment and link safeguards | End-to-end invite → parent acceptance → child link creation → dual approval; decline/reinvite recovery | Synthetic two-account journey and state-table assertions |
| Student authorization | Selected cross-school and verified-link checks | Same-school **unassigned** teacher course access, revoked parent dose PATCH, inactive parent shared reads | Explicit negative assertions with unchanged database snapshots |
| Time-sensitive doses | Source-level local-date and scheduled-date rules | Future scheduled dose accepted, boundary/timezone drift, daylight saving | Fixed-clock tests in relevant zones |
| Reports | SQL/handler code and UI display | Export files, formula comparison on known fixtures, large datasets | Compare dashboard/report totals to hand-calculated fixtures; file download check if implemented |
| Frontend quality | No identified app component test/visual E2E suite | Navigation on Android/iOS, browser deep links, loading/error states, keyboard and accessibility | Add role-by-role Expo screen tests and Playwright/device smoke suite |
| Deployment/operations | Package scripts, README and Render backend blueprint | Clean provision, production env, hosted DB migrations, web/static build, iOS/Android release | Disposable staging deployment with rollback rehearsal |

**Coverage honesty:** The count of **46 named test cases is not 46 confirmed passes**. A default run may skip **28 database-dependent cases**, and all provider network requests in helper tests are mocked. The test guard compares two environment-variable strings; aliases or alternate connection strings might still point to the **same database**. A test with a weak assertion, permissive status range or mismatched description also needs review before it becomes a release gate.

## 6. Manual end-to-end acceptance walkthroughs

Use a **new disposable database, synthetic student names, private test phone numbers and accounts explicitly under your control**. Keep screenshots free of private data. Record every result as *pass / fail / blocked / not run* rather than filling in anticipated success.

### 6.1 Core three-role journey

| Step | Role/surface | Action | Expected evidence / checkpoint |
| --- | --- | --- | --- |
| 1 | School Admin | Register, log in, inspect dashboard | Role/session scope and baseline zero counts |
| 2 | School Admin | Create active teacher and classroom; assign teacher | Teacher appears in school list, class exists, no cross-school visibility |
| 3 | Teacher | Log in and open assigned class | Assigned-class roster only; no access to another school's class |
| 4 | School Admin | Enroll synthetic student with parent contact and separately one without | Student displayed correctly; no-contact branch retained |
| 5 | Teacher | Open student; submit valid Hb (e.g., synthetic 11.2 g/dL) | One stored test, timestamp, author and allowed numerical precision |
| 6 | Teacher | Start tablet course; add generated weekly doses | Course and expected dates persist; compare count against inclusive interval |
| 7 | Parent | Request and verify OTP in development mode | Test phone login works under chosen provider configuration, no leaked code |
| 8 | Parent | Select verified child; open Hb and doses | Correct child/school scope, recorded Hb and schedule |
| 9 | Parent | Mark eligible dose taken | One-way transition `scheduled` → `taken`, reporter and timestamp correct |
| 10 | School Admin | Inspect dashboard, reports, course overview and follow-up | Consistent aggregated values; distinguish stored vs computed missed status |
| 11 | All roles | Log out, refresh or restart; try stale token | Correct session restoration/rejection and no cross-role leakage |

**Important:** This is an *acceptance script*, not a claim that all steps currently succeed. Source review already identifies incomplete and intentionally unavailable paths in §7.

### 6.2 Separate invitation/onboarding journey

1. Create a **standalone** parent account via authorized phone verification, then invite it from the school.
2. On the parent screen, accept the school invitation; inspect `school_parents` status.
3. Attempt to initiate a pending student-parent link **using the current School Admin UI**. Record whether the action exists; source review found no initiation control, although the backend link endpoint exists.
4. If testing the API directly, create the link from an authorized school session; verify the parent sees pending child confirmation.
5. Parent accepts; School Admin confirms; verify `student_parents` becomes verified and only then unlocks the correct child.
6. Repeat with a parent declining the **child** link. Source currently retains `pending`; capture this as a known limitation, not success.
7. Repeat with a **school** invitation declined; check whether a subsequent invite can move it back to `pending` (source suggests it cannot).
8. Revoke school association and test *all* child, course, dose-read and dose-write endpoints. Do not stop at the dashboard becoming empty.

### 6.3 Negative and resilience journeys

- **Teacher scope:** inactive teacher; teacher assigned to a different class in the same school; teacher from a different school; malformed and expired JWT.
- **HB:** invalid/out-of-range, nonnumber, missing values, boundary precision, invalid dates, school/class mismatch.
- **Scheduling:** duplicate same-student/same-course attempt; zero generated doses; server error after course POST succeeds but before dose-batch POST; retry after uncertain network result.
- **Parent identity:** expired OTP, five failed attempts, cooldown, mock provider disabled for production, unverified phone, revoked school membership, same-school unlinked child.
- **Dose:** unauthorized parent, nonexistent ID, repeated take, pre-scheduled future date, teacher's documented 409 response, same-school revoked parent.
- **Reports:** reconcile counts after a test is added, flag changes, course starts, a dose becomes overdue and a parent marks one taken.

Record HTTP status, sanitized response and resulting DB state. For authorization failures assert **no mutation**, not just a 4xx response.

## 7. Central feature-status and known-limitations register

This section is intentionally candid. It should become a dedicated **“Feature Status & Known Limitations”** page in the documentation website. Its purpose is to explain what a reader can actually do in the app, not to frame an educational project as a finished commercial medical product.

**Legend:** `SOURCE` = verified from pinned repository; `AMIT` = developer-reported local observation; `CONFIG` = integration/configuration required; `VERIFY` = no runtime evidence; `RISK` = source-derived defect/security concern requiring a controlled test.

### 7.1 Authentication, providers and accounts

| ID | Feature | Evidence/status | Public-doc wording and consequence |
| --- | --- | --- | --- |
| F-01 | School registration and sign-in | `SOURCE`; `VERIFY` live | Implemented screen and API; fresh-database/hosted sign-in not independently verified in this review |
| F-02 | School **forgot password** | `SOURCE` recovery pages/handlers and Resend helper; `CONFIG` production email/cookies | **Not absent.** Recovery flow exists in code; successful production reset needs delivery configuration and an actual same-site/cross-site cookie test. Amit's earlier uncertainty remains unverified |
| F-03 | School authenticated password change | `SOURCE`; `VERIFY` live | Password update and school session invalidation coded; test before making a deployment guarantee |
| F-04 | Teacher sign-in | `SOURCE`; `VERIFY` live | Credential login supported; teacher accounts provisioned by School Admin |
| F-05 | Teacher forgotten-password UI | `SOURCE` script only | No self-service teacher reset page found; maintainer-only CLI utility supports a deliberate local reset, not production UI recovery |
| F-06 | Parent phone OTP in local development | `AMIT`; `SOURCE` mock/dev OTP flow | **Developer reports local OTP login works.** Existing automated tests mock provider calls; independent device observation was not performed here |
| F-07 | Production parent OTP SMS | `AMIT` says not paid/configured; `SOURCE` Twilio integration; `CONFIG` | **Live SMS is not currently established as operational.** Requires legitimate Twilio credentials, sender/service configuration, account/provider readiness and real delivery testing. A paid plan may depend on provider arrangement—do not imply every plan mandates a fixed fee |
| F-08 | Dev OTP visible in API response | `SOURCE` guarded non-production flag | Development testing aid only; must not be enabled or described as production login |
| F-09 | SMS/email resilience | `SOURCE`; `VERIFY` hosted | In-memory OTP throttling/history is process-local; no demonstrated durable queue, multi-instance OTP store or provider-status dashboard |

### 7.2 School Admin and Teacher screens

| ID | Feature | Evidence/status | Public-doc wording and consequence |
| --- | --- | --- | --- |
| F-10 | School reports on-screen | `SOURCE`; `VERIFY` values on live fixtures | Report page computes/displays summary metrics; reconcile with synthetic records before quoting figures |
| F-11 | **“Download Compliance Report (CSV/PDF)”** dashboard button | `SOURCE` confirmed misleading label | Button navigates to `/school/reports`; **does not create or download a CSV/PDF**. Export functionality **not implemented** in this revision |
| F-12 | “District sync stats” shortcut/text | `SOURCE` | Points to school reports; no district-system synchronization integration found. Document as navigation text, not real sync |
| F-13 | Teacher marks a dose as taken | `SOURCE` intentionally rejected | `POST /teacher/tablet-doses/:dose_id/take` returns **409** rather than recording. Backend schema's `reported_by` is parent-only; teacher is read-only for dose reporting |
| F-14 | Teacher course creation and weekly doses | `SOURCE` two independent HTTP writes; `RISK` | Course create and generated-dose save can partially succeed. No in-app recovery action for a course that exists without its dose schedule |
| F-15 | Student delete control | `SOURCE` API exists, admin UI not found | Delete endpoint is available to authenticated school role; no delete-student button in reviewed School Admin screens |
| F-16 | HB “automatic diagnosis” | `SOURCE` manual flag logic | Anemia/follow-up flag is entered/stored according to app rules; do **not** promise clinical classification, medical advice or treatment decisions |
| F-17 | Hb and schedule data constraints | `SOURCE`; `RISK` | Input validation, one-decimal storage/representation and date handling have caveats; verify on actual fixture data and devices |
| F-18 | Push notifications/reminders | `SOURCE` partial/device-token-related scaffolding only | Do not claim operational remote push reminders, scheduled jobs or notification delivery without an implemented, verified sender/scheduler |

### 7.3 Parent invitations, permissions and doses

| ID | Feature | Evidence/status | Public-doc wording and consequence |
| --- | --- | --- | --- |
| F-19 | Parent association via student enrollment | `SOURCE`; `VERIFY` live | One enrollment path creates auto-verified associations; distinguish clearly from multi-step invitation/confirmation flow |
| F-20 | School invites parent | `SOURCE` | School invitation exists; the UI can invite/revoke and confirm already-existing child links |
| F-21 | School starts a pending parent–child link | `SOURCE` API present; admin UI initiation absent | Full invite-to-child workflow cannot be completed through the reviewed School Admin UI alone; use an authorized API operation in technical demos or implement the missing action |
| F-22 | Parent **Decline** child-link button | `SOURCE` result mismatch | UI may report a decline, but backend sets/retains `pending`; do not describe it as a completed rejection transition |
| F-23 | Parent declines school invite, then school re-invites | `SOURCE` reinvite transition limitation | Existing `declined` association is not reset to `pending` by invite conflict handler; no complete in-app recovery path established |
| F-24 | Revoked parent's write access to dose | `RISK` | Dose-taking update checks verified child link/phone, but not active `school_parents` membership in the update query. **Potential continued dose-write access after revoke; high-priority security test/fix** |
| F-25 | Shared read endpoints for courses/doses | `RISK` | Some teacher and parent shared-read handlers omit an assignment or active-school-account check; verify negative access cases before calling privacy enforcement complete |
| F-26 | Parent records a dose early | `SOURCE` | Eligible scheduled dose can be marked `taken` even when its scheduled date is in the future; no date restriction in write handler |
| F-27 | “Missed” dose | `SOURCE` derived | Overdue+still-`scheduled` may display as missed, but `missed` is not necessarily a persisted terminal dose state; distinguish display from DB status |

### 7.4 Deployment and availability

| ID | Feature | Evidence/status | Public-doc wording and consequence |
| --- | --- | --- | --- |
| F-28 | Render deployment | `SOURCE` blueprint | `render.yaml` provisions the **API** service, not the entire backend+database+Expo frontend as an automatically hosted system |
| F-29 | Static Expo web hosting | `RISK` / `VERIFY` actual build | `web.output=static` with five `[id]` routes lacking static-param generation; direct deep links or export may fail until routing/hosting is reconciled |
| F-30 | Native production release | `SOURCE`; `VERIFY` | No complete `eas.json`/native identifiers in reviewed setup; do not claim an installable release has been published |
| F-31 | Production password reset cookies | `RISK` / `VERIFY` | Browser origin/domain and `SameSite=Strict` policy may block cross-site token/cookie exchange; verify exact hosted origins |
| F-32 | Live monitoring, recovery, backups | `SOURCE` minimal ops support; `VERIFY` hosting | Health/readiness and console logging exist; no verified backup/restore, alerting, observability or incident-response service deployment |

### 7.5 Status language for the future docs website

Use consistent badges alongside the relevant screenshots and workflows:

| Badge | Use | Example |
| --- | --- | --- |
| **Implemented — source reviewed** | Actual handlers/UI shown in committed code | “Teacher can submit an Hb test” |
| **Local — developer reported** | Amit tested it, without independent confirmation | “Parent OTP login worked locally for Amit” |
| **Requires setup** | Provider, hosting, env, domain, paid service, etc. | “Real SMS delivery needs provider configuration” |
| **Known limitation** | Definitive missing/blocked or mismatched behavior | “CSV/PDF export button does not download a file” |
| **Needs verification** | Code exists, behavior untested in realistic environment | “Production forgot-password email/cookie flow” |
| **Security review item** | Source suggests access/authorization flaw; isolated test needed | “Revoked parent dose write may remain accessible” |

Keep the **code-implemented versus deployed/verified** distinction in every role's page. Do not publish an “all features work” banner based solely on screens or green helper tests.

## 8. Prioritized issues and follow-up register

These are **investigation/fix priorities**, not evidence that live vulnerabilities were exploited. They consolidate Modules 01–08 findings under one QA tracking convention.

| Issue | Priority | Source-based observation | Concrete acceptance criterion |
| --- | --- | --- | --- |
| M9-01 | Critical review | Revoked parent may still take a child's dose | Revocation immediately blocks every dose write; unchanged DB state on denial |
| M9-02 | High | Teacher shared course read may allow same-school unassigned class | Assignment/active-teacher checks consistently deny unassigned records |
| M9-03 | High | Parent shared course/dose read may bypass active school status | Revoked/declined/inactive association denied across all reads |
| M9-04 | High | Parent child-link decline silently remains pending | Decline records a terminal/reject state or UI truthfully describes effect |
| M9-05 | High | School child-link initiation missing from UI | End-to-end invite → child link → approval works without raw API calls |
| M9-06 | High | Declined school invitation cannot be re-invited | Explicit accepted recovery rule implemented and tested |
| M9-07 | High | Course saved but dose schedule fails on second request | Atomic creation or visible safe recovery/resume, with duplicate prevention |
| M9-08 | High | School reset CLI may leave previous sessions valid | Session version incremented or documented intentional policy |
| M9-09 | High | Production SMS provider unconfigured/unverified | Authorized real-device delivery and negative test in staging; no OTP logs |
| M9-10 | High | Password-reset email/cookie production not verified | End-to-end reset at actual frontend/API domain arrangement |
| M9-11 | High | Dedicated DB suite skips without guarded target | CI visibly runs 28 relevant integration tests on isolated DB |
| M9-12 | Medium | CSV/PDF download label has no exporter | Real formatted download or relabel purely as “View reports” |
| M9-13 | Medium | District sync impression without integration | Remove wording or ship documented integration |
| M9-14 | Medium | Teacher mark-taken API returns 409 | UI/doc label matches read-only behavior or schema/flow supports teacher reporting |
| M9-15 | Medium | Future scheduled doses can be marked taken | Decide policy and assert date-boundary behavior in tests |
| M9-16 | Medium | Hb data precision/date behavior uncertain | Exact UI/DB precision and date constraints documented and regression-tested |
| M9-17 | Medium | Static web dynamic ID routes may not export/deep-link | Production build and five route refresh/deep-link checks pass |
| M9-18 | Medium | No frontend E2E/visual regression suite located | One test path per role including expected failures in CI |
| M9-19 | Medium | Missing comprehensive backup/restore and alerting proof | Documented tested restore, useful logs, alert recipients and ownership |
| M9-20 | Low | Some test names/acceptance assertions misleading | Update test name expecting 401; tighten duplicate conflict assertion |

**For public documentation:** List confirmed product limitations (F-IDs) clearly. Put sensitive authorization details in a **maintainer/security-review appendix** or issue tracker until fixed. Do not distribute real student data, credentials or an exploit walkthrough.

## 9. Troubleshooting by symptom

Use these steps in order. Each item identifies a likely component; none assumes a provider, deployment or database is already configured.

### 9.1 API fails at startup or `/ready` fails

1. Confirm the command runs from `anemia-tracker-api/` and that the backend dependencies and supported Node runtime are available.
2. Verify the **presence**, not the printed values, of required secrets/config (`DATABASE_URL`, JWT secret, and provider settings relevant to the path).
3. Check PostgreSQL host reachability, credentials, correct DB, and whether base schema plus migrations 001–005 were applied.
4. Distinguish the process's `/health` response from `/ready` database readiness. A responsive HTTP process does not guarantee a usable database.
5. Check sanitized server startup logs and any PostgreSQL error class. Do not paste connection strings, JWTs or student details into an issue.
6. Reproduce against the disposable database. A production connection failure is **not** authorization to reseed/reset production data.

### 9.2 Parent does not receive an OTP

| Check | What it tells you |
| --- | --- |
| Valid Indian mobile-format input? | Backend phone validator may reject a malformed number before attempting delivery |
| In local/mock mode or production Twilio mode? | Development conveniences are deliberately unavailable in production |
| `TWILIO_...` provider credentials and sender/service configured? | A missing or non-ready provider can prevent a live message; do not assume purchasing a plan alone completes integration |
| API returned 429, 503 or another error? | Could represent cooldown/rate limit, disabled mock provider, provider/config failure or service unavailability; inspect exact sanitized response |
| Five invalid attempts / expiry reached? | A previously issued OTP may no longer be usable; request a new code within allowed cooldown rules |
| Multiple server instances / restart? | Process-memory-backed throttling/history may differ by instance or reset on restart |
| Real device and provider delivery logs available? | Final proof of delivery requires an authorized actual SMS run, not the mocked helper test |

Do **not** switch production into dev-code-response mode to fix SMS. Record “production SMS not configured or unverified” until the external service is genuinely tested.

### 9.3 School Admin “Forgot password” email or link fails

1. Confirm the specific screen and backend forgot/reset endpoints are deployed at the same source revision.
2. Check that the Resend key/sender and permitted sending domain are configured; test delivery using a controlled address.
3. Review whether the reset challenge was generated, sent and still valid, without exposing the token.
4. Inspect the browser's cookie/origin behavior. `SameSite=Strict`, hosted frontend/API separation, HTTPS and redirection paths can make a source-coded flow fail in production.
5. Attempt one end-to-end reset on staging, then verify the **old** password fails, the new one succeeds and existing school sessions are invalidated when that path increments `session_version`.

Do not tell users the feature is universally absent. It is **implemented but operationally unverified** in the reviewed environment. Do not substitute the maintenance CLI for the self-service user flow.

### 9.4 Teacher cannot find students, classes or a health record

- Verify school created the teacher, left them **active**, and assigned the correct class.
- Check selected class and the student's actual `classroom_id`; teacher endpoints are assignment-scoped in important paths.
- Compare UI error, HTTP status and auth token validity. “Empty list” can be an error-handling artifact, not proof that records were deleted.
- Recheck whether user is attempting to **edit** a record from a read-only teacher history view.
- For an existing course that another teacher/class created, test assignment boundaries in isolation before treating shared records as broadly readable.

### 9.5 Course exists, but weekly doses are missing

This is a particularly important partial-failure mode:

1. The frontend saves a tablet course.
2. It calculates the weekly dose schedule.
3. It makes a **second request** to save scheduled doses.

If step 3 fails, step 1 may already have committed. A blind retry can hit a duplicate-course conflict and the current UI has no reliable recovery button. In a **non-production synthetic environment**, inspect the course and its doses through authorized API/database reads, preserve the server error and review the intended recovery or migration. Do not delete the record to conceal a failed test. Mark this as **known limitation F-14**.

### 9.6 Parent sees no child or gets stuck on approvals

| Situation | Investigation |
| --- | --- |
| OTP login succeeds but no child | Phone verified? Active school association? Student link `verified`? Correct parent/child IDs? |
| School invite accepted but child still absent | School association and child link are **separate** records; reviewed admin UI lacks initiation of the latter |
| Child-link “Decline” shown as success but item returns | Source currently leaves link `pending` for `accepted:false` |
| Declined school invitation can't be resent | Conflict update only resets `revoked`, not `declined` |
| Previously visible child disappears after revoke | Some read handlers require active association; still test shared reads and dose writes separately |
| Wrong child after switching | Check selected-child state, parallel requests, stale fetches and role-specific cache, using only synthetic records |

### 9.7 A teacher's “mark dose taken” request returns 409

This is the **coded behavior**, not proof of a broken database. The endpoint rejects teacher reporting because current dose attribution references parents. The parent-authorized report path is the implemented write path. The teacher UI should be presented as **view/track doses only**, not a working manual teacher dose recorder.

### 9.8 “Download Compliance Report (CSV/PDF)” opens a page

This is a **label/feature mismatch**: dashboard action routes to School Admin reports. No exporter/download is wired. It is not a browser popup-blocker or permission issue. Use **“View Reports”** in documentation; list CSV/PDF export as **not implemented**.

### 9.9 App works on the PC but not the phone

- `localhost` on a **physical phone** refers to the phone itself, not the development computer. Configure the API base URL reachable from that phone.
- Confirm phone and computer network connectivity, host/firewall rules and the actual API listening address.
- For Android emulators, WSL/Windows and real devices, base-host translation differs; follow Module 08's platform-specific instructions.
- Check HTTP-versus-HTTPS restrictions, CORS for web and phone network permissions. Never expose development JWT secrets or disable authorization just to make a connection work.
- Diagnose first with a non-sensitive endpoint (`/health`); then verify the role-scoped endpoint with a test account.

### 9.10 Web landing loads, but a URL such as `/teacher/students/123` fails on refresh

Check Expo Router output mode and server fallback/deep-link configuration. Five dynamic-ID routes lack `generateStaticParams` in the reviewed source. Static export can reject ungenerated paths or direct navigation after refresh. Confirm both **build success** and **deep-link behavior**; a development server navigating client-side is insufficient proof.

## 10. Operations and maintenance runbook

### 10.1 Before serving a new environment

- [ ] Identify the exact Git commit for frontend and backend.
- [ ] Choose hosting target and distinct application versus disposable test DB.
- [ ] Create a private secret-management strategy. `.env.example` is a template, **not a deployable credential file**.
- [ ] Provision PostgreSQL, run base schema then migrations **001 → 005**, verify with an authorized catalog check.
- [ ] Set role-token/signing, API URL and CORS values for intended origins.
- [ ] Configure Twilio and Resend **only if live OTP/email behavior is in deployment scope**; verify allowed sender accounts/domains and external policy.
- [ ] Run backend health/readiness, secure login and smoke queries with synthetic accounts.
- [ ] Verify password reset cookie behavior at deployed origins and parent OTP on a real authorized phone, when applicable.
- [ ] Verify scheduled doses, reports and parent revocation on isolated fixtures.
- [ ] Validate static web export/deep links or supported native release path before publishing URLs.
- [ ] Record backup/restore plan and ownership. **A backup strategy was not verified in the repo.**
- [ ] Attach the tested commit and feature-status caveats to release notes.

### 10.2 Database and migration safety

1. Inventory existing tables, columns and constraints; do not infer history from names alone.
2. Review each migration, application SQL dependency and reversibility before execution.
3. Test migrations on a **copy with synthetic data** before a real deployment. Existing SQL files are migration scripts, not proof of a migration orchestrator or automatic rollback.
4. Plan a consistent backup/restore and maintenance window. Keep actual secrets and student/health data out of logs and demo files.
5. Apply migrations once in the correct order; record timestamp, operator, git revision and DB target privately.
6. Validate essential foreign keys, read paths, enrollment, scheduled-dose generation and authentication afterward.
7. If a migration or backend release fails, pause writes, inspect state and use a tested, authorized recovery plan; **do not blindly rerun a partial migration or use demo seeding to repair production**.

The exact expected schema and migrations are documented in [Module 06](./06-database-and-migrations.md). Node scripts generally read `DATABASE_URL`; **verify its intended host and database before executing anything that mutates**.

### 10.3 Deployment/update checklist

| Phase | Operational check | Rollback consideration |
| --- | --- | --- |
| Prepare | Tag tested commit; document env differences and feature limitations | Preserve previous config and release artifact securely |
| Data | Validate migration applicability against disposable/staging clone | Some SQL changes might require restore or compensating migration, not simple code rollback |
| Deploy API | `npm start`, safe health and readiness probe, sanitized logs | Revert code only when DB contract remains compatible |
| Deploy frontend | API base URL, origin/cookies, web deep links or native package | Client/backend version mismatches may break data flows |
| Smoke | School login; teacher assigned students; synthetic Hb/course; parent code; report | Abort/rollback when scope/privacy tests fail |
| Monitor | Endpoint errors, DB availability, provider delivery and latency | Assign responsible owner and escalation path |

### 10.4 Incident and outage response

1. **Contain:** Decide whether this is service-down, authentication, provider-delivery, data-integrity or privacy/authorization risk.
2. **Reduce impact:** Pause affected operation or release; restrict access with documented controls. For privacy concerns, involve project owner and avoid exposing payloads.
3. **Collect evidence:** Correlation time, commit, endpoint status, role, redacted trace, affected operation and DB transaction outcome.
4. **Check consistency:** A timed-out course POST or schedule POST may have committed. Read authorized state before retrying.
5. **Recover:** Use verified credentials, migrations and backup/restore processes on the correct environment.
6. **Validate:** Rerun targeted tests including negative permissions; document uncertainty and untested integrations.
7. **Follow up:** Record regression test, feature-status update and revision to the docs chapter.

Never promise 24/7 availability, SLA, SMS delivery or recovery point/time objectives: none were demonstrated during this source review.

## 11. Maintenance scripts — file by file

All paths below are relative to `anemia-tracker-api/`. **Commands are examples and were not run against a database in this review.** They can modify records or expose aggregates; first check the script and the active database target.

| Script | Function | Safety restrictions | Key limitation |
| --- | --- | --- | --- |
| `scripts/schema-inventory.js` | Queries PostgreSQL catalogs for tables, columns, indexes, constraints, migration-looking table names | Requires non-production `NODE_ENV`, `--confirm-local`, `ANEMIA_INVENTORY_CONFIRM=LOCAL` and `DATABASE_URL`; catalog SELECTs | Lists **current schema**; does not establish applied-migration history |
| `scripts/diagnose-parent-phones.js` | Reads parent phone strings, counts total and values failing Indian mobile validator | SELECT-only against configured DB; outputs counts, not full numbers | Touches real phone data if pointed at production; use only authorized target |
| `scripts/reset-school-password.js` | Prompts hidden new password and updates school hash | Disabled in `NODE_ENV=production`; positive `--school-id`; `--confirm`; interactive terminal; ≥8-character input | Does **not** increment `schools.session_version`; previously issued school tokens may remain accepted |
| `scripts/reset-teacher-password.js` | Prompts hidden new password and updates active teacher's hash | Disabled in production; positive `--teacher-id`; `--confirm`; interactive terminal; active teacher only | No self-service teacher password recovery UI; no demonstrated forced logout for old teacher tokens |
| `scripts/seed-demo-data.js` | Inserts/updates school, teachers, classes, students and synthetic health-course data | Local opt-in guard per script; **mutating** | Reruns/upserts can replace known demo passwords and may not be safe for any valued database |

### 11.1 Read-only schema inventory (isolated local DB)

```bash
# First verify DATABASE_URL targets your intended disposable/local database.
# Run from anemia-tracker-api/ with NODE_ENV other than production.
ANEMIA_INVENTORY_CONFIRM=LOCAL node scripts/schema-inventory.js --confirm-local
```

It prints table/column/index/constraint definitions and a list of migration-like tables. Treat that as **inventory only**, not a proof the app has run successfully or that every migration was applied once.

### 11.2 Parent phone format diagnostic

```bash
# Select an explicitly authorized non-production DATABASE_URL first.
node scripts/diagnose-parent-phones.js
```

The script executes `SELECT phone_number FROM parents ORDER BY parent_id`, validates in JavaScript and reports aggregate counts. It has **no explicit production guard**. Do not run it in an unauthorized DB simply because it is logically read-only. Avoid sharing even aggregates if they could reveal sensitive participation patterns in a small school.

### 11.3 School reset (development maintenance only)

```bash
# First inspect the account and connection; operation requires an interactive TTY.
node scripts/reset-school-password.js --school-id 123 --confirm
```

Use an actual verified synthetic school ID in place of `123` in a disposable DB. The utility hashes with bcrypt (10 rounds) and updates `password_hash`. In contrast to **authenticated change** and **self-service forgot/reset** handlers, the CLI update does **not** increment `session_version`. Do not claim it invalidates existing sessions. The three checked-in school-reset tests cover guard/validation/not-found behavior, **not** this session-invalidation gap.

### 11.4 Teacher reset (development maintenance only)

```bash
node scripts/reset-teacher-password.js --teacher-id 123 --confirm
```

Only active teachers can be targeted. The script requires a hidden interactive password and checks minimum length; production execution is rejected. It changes the bcrypt hash but does not implement an emailed reset or a “Forgot password” teacher screen.

### 11.5 Demo seeding

```bash
# Only after inspecting the script, its guard and the disposable DB target.
npm run seed:demo
```

This is a **database write**, not a read-only setup probe. The package script sets `SEED_DEMO_DATA_CONFIRM=LOCAL`; review additional guards in `seed-demo-data.js` and the current DB URL. Use fresh local synthetic data; do not repurpose as a production migration, backup or repair utility. Module 06 contains the exact created/upserted entities, relationship caveats and rerun risks.

## 12. Observability, reliability and monitoring

### 12.1 What's in the source versus what's not established

| Concern | Source-backed statement | Missing production proof / recommendation |
| --- | --- | --- |
| Service status | Express exposes `/health` and database readiness at `/ready` | Monitor both, including deployment route availability; no hosted uptime results reviewed |
| Error diagnostics | Console/server error handling is present | Add structured, redacted request logs, request IDs and consistent severity |
| Authentication and limits | JWT role guards, active checks on many routes and OTP/rate limits are coded | Test role boundaries, token revocation, cooldown across instances and abusive load; no security assurance from syntax alone |
| Delivery | Twilio and Resend adapters exist | Track delivery failures, latency, configured sender, quotas and retries through permitted provider facilities |
| Database | PostgreSQL operations and multi-step flows exist | Track connection errors, pool utilization, slow queries, integrity violations and long-running migrations |
| Background jobs | Dose missed/upcoming is derived through UI/backend time checks | No verified recurring dose notification/dispatch scheduler; avoid implying one |
| Audit trail | Some records preserve `created_at`/reporter metadata | No comprehensive verified cross-role audit-event system or immutable activity ledger |
| Capacity | No exercised load benchmark established | Use synthetic traffic to set limits; never invent concurrent-user or response-time claims |
| Recovery | No checked runtime backup-restore rehearsal | Choose recovery/backup policy and test restore before storing valuable health records |

### 12.2 Minimal monitoring acceptance checklist

- [ ] Backend HTTP process and PostgreSQL readiness monitored independently.
- [ ] Request failures counted by endpoint family and status **without collecting health data or passwords**.
- [ ] OTP send/verify error rates tracked without saving the OTP value or complete phone number.
- [ ] School password-reset send/verify failure rates tracked without logging challenge tokens.
- [ ] School/course scheduled-dose save partial failures observable and actionable.
- [ ] Unexpected 401/403/409/429/500/503 rates distinguish authorization, expected conflicts, throttling, DB and provider outages.
- [ ] Parent revoke/access events become auditable without exposing students publicly.
- [ ] Backup restore tested on an isolated environment and documented with owner and recovery expectations.
- [ ] Alert recipient, escalation and incident response contact defined **by the maintainer**; none invented here.

## 13. Privacy, clinical boundaries and demo data

This application handles **children's identities, parent contact details and hemoglobin-related records**. Documentation should be especially careful even though the original project is educational.

1. Use **invented** student/teacher/school names, Hb results, dates, phone numbers and emails in docs. If OTP requires actual delivery, use an explicitly authorized test phone; avoid putting it in screenshots.
2. Never show live `.env` values, credentials, signed JWTs, password hashes, password-reset secrets, full SMS codes, database URLs or unredacted API logs.
3. Keep real role/access bugs in the private maintainer review record until fixed; a public limitation may simply say **“Access-control hardening is under review.”**
4. Frame Hb and dose screens as **record-keeping**, not independent diagnosis, medical advice or treatment. This chapter does not certify the app for clinical use.
5. Make screenshots synthetic and label them *demonstration data*; app reports should not imply patient outcomes or clinical effectiveness.
6. Document that parents see only authorized links by design, while noting open security-review items until regression tests are complete.
7. Do not use a commercial provider or a real school's data without appropriate authority. The absence of a paid production OTP setup is an honest scope boundary, not an invitation to bypass verification.

**Suggested site disclaimer:**

> Anemia Tracker is a learning/demo project for exploring school, teacher and parent workflows. Its functionality and third-party integrations are documented according to source inspection and available testing evidence. It is not presented as a production-ready clinical system or a substitute for professional care.

## 14. QA acceptance matrix for a future release

Each test uses synthetic data; record platform/commit, observed status and proof. A blank checkbox means **not yet independently executed**.

| ID | Scenario | Acceptance condition | Evidence |
| --- | --- | --- | --- |
| QA-01 | School Admin register/login | Correct role/session, invalid credentials refused | [ ] |
| QA-02 | School self-service reset | Live test-email token, reset link and session invalidation at deployed origins | [ ] |
| QA-03 | Teacher account provision/login | School-only creation, active teacher login, inactive blocked | [ ] |
| QA-04 | Classroom assignment | Correct roster visible to assigned teacher only | [ ] |
| QA-05 | Student enrollment | Parent-contact and unavailable-contact paths persist correct relationships | [ ] |
| QA-06 | Valid Hb submission | Exact allowed input, stored result, correct author, consistent UI round trip | [ ] |
| QA-07 | Invalid Hb submission | 4xx, no record created | [ ] |
| QA-08 | Course + weekly doses | Count, inclusive dates, course association, no duplicates | [ ] |
| QA-09 | Partial schedule failure | Recoverable course or consistent atomic rollback | [ ] |
| QA-10 | Parent development OTP | Reported local path reproduced on test device, no production OTP disclosure | [ ] |
| QA-11 | Production OTP | Authorized Twilio delivery verified, failure cases handled | [ ] |
| QA-12 | School invitation → child link | Complete UI-driven dual approval or honest documented blocker | [ ] |
| QA-13 | Child decline | Terminal desired state, no misleading success | [ ] |
| QA-14 | School invite decline/reinvite | Explicit working recovery policy | [ ] |
| QA-15 | Parent authorized dose take | Changes one scheduled dose only; idempotent/conflict retry handled | [ ] |
| QA-16 | Future dose take | Confirm intended policy and enforce with boundary tests | [ ] |
| QA-17 | Revoked parent's read/write | Every child, course, dose endpoint denied and no state changed | [ ] |
| QA-18 | Same-school unassigned teacher | Shared health/course reads and writes correctly denied | [ ] |
| QA-19 | Cross-school separation | Each role blocked from other school and student data | [ ] |
| QA-20 | Teacher dose take | Documented 409 and no mutation until feature policy changes | [ ] |
| QA-21 | Reports | Counts/totals match synthetic hand-calculated fixtures | [ ] |
| QA-22 | CSV/PDF button | Relabeled as view or actual file export; no false promise | [ ] |
| QA-23 | Browser/web deep links | Static build and direct refresh for all five dynamic ID routes | [ ] |
| QA-24 | Mobile/API connectivity | Physical-phone LAN/staging URL, secure auth and role navigation | [ ] |
| QA-25 | Session and reset utility | Old token handling verified after CLI and UI resets | [ ] |
| QA-26 | Backup and restore | Successful full restore on disposable environment | [ ] |

For release readiness, **QA-17 through QA-19 are security gates**, while QA-02, QA-10/11 and QA-23 are deployment-specific gates. If a feature is intentionally out of scope (such as paid SMS production), its release record should be **“unsupported in this release”**, not “passed.”

## 15. Recommended testing roadmap for a full-stack learning project

| Stage | Focus | Suggested deliverable | What Amit learns |
| --- | --- | --- | --- |
| 1 — Documentation baseline | Publish source-backed roles, screens, feature-status labels | Vite/React documentation sections using existing `.md` chapters | React components, props, routes, content-driven layout |
| 2 — Repeatable backend safety | Dedicated `TEST_DATABASE_URL`; reliable fixtures; strict test setup | CI job that visibly runs/skips all 46 named tests and fails on unexpected skips | Integration testing, DB isolation, GitHub Actions |
| 3 — Access-control regressions | Parent revoke, same-school teacher boundaries, invite declines | Negative API test suite, unchanged-state assertions | Authentication vs authorization, security boundaries |
| 4 — Workflow atomicity | Course+schedule two-write gap | Transactional backend operation or guided retry UI | ACID transactions, idempotency, distributed failures |
| 5 — UI acceptance | Admin, Teacher, Parent critical journeys | React/Expo screen tests; E2E test that uses synthetic fixtures | Testing Library, navigation, error states, E2E tools |
| 6 — Provider integration | Optional authorized SMS/email staging | Provider tests with explicit status labels and fallback/manual test protocol | Third-party API integrations, environment design |
| 7 — Deployment QA | Web dynamic paths, CORS/cookies, native networking | One reproducible staging release report | Hosting, browser security, observability and release discipline |
| 8 — Operational maturity | Logs, backups, alerts, migration/restore | Maintainer playbook and tested recovery exercise | Reliability engineering and production ownership |

**Learning-project recommendation:** Do not defer publishing docs until every item is fixed. Keep documentation accurate about current limitations, then update the relevant chapter when you implement a feature and obtain a real test result. This turns the docs website into a living engineering record rather than a marketing checklist.

## 16. Where this content belongs in the React documentation website

Do **not** build the docs website as part of this module. Amit has already created a Vite starter and wants to build the React application as a learning exercise after source documentation is prepared.

| Website page | Source material | Essential UI/content |
| --- | --- | --- |
| `/getting-started` | Modules 01, 08 | App purpose, role map, installation prerequisites, evidence-status legend |
| `/school-admin` | Module 02, F-10–F-12, F-15 | Screen-by-screen task walkthroughs, screenshots (synthetic), **no-export** caveat |
| `/teacher` | Module 03, F-13–F-18 | Assigned-class workflow, Hb + course creation, read-only dose reporting |
| `/parent` | Module 04, F-06–F-09, F-19–F-27 | OTP demo/prod distinction, two onboarding paths, dose updates and approvals |
| `/workflows` | Module 05, §6 here | Three-role flow, partial-failure branches, expected status transitions |
| `/database` | Module 06, §10/§11 here | Schema, migrations, safe setup and utility cautions |
| `/api` | Module 07 | All 69 routes, guards, body/response samples and security caveats |
| `/deployment` | Module 08, §10 here | Setup, environment variables, web/mobile limits, provider readiness |
| `/testing` | §§1–6, 14–15 here | Named tests, how to run safely, QA matrix, skipped-case warnings |
| `/troubleshooting` | §§9–12 here | Symptom-based help and operations/safety runbook |
| `/known-limitations` | §§7–8 here | Central feature table with **source / local / config / unverified** badges |

Use small reusable React pieces—`StatusBadge`, `FeatureStatusTable`, `CodeExample`, `RoleStep`, `TroubleshootingCard`, `SectionNavigation`—to practice props, component composition and conditional rendering. A screenshot should appear **only after a local/device check**, labeled with source revision and synthetic data. Separate:

- **Reader/user guide:** What buttons do today, role permissions, known nonworking behavior and usable workflows.
- **Developer reference:** Implementation details, APIs, schema, run commands, tests and source refs.
- **Maintainer/security appendix:** Suspected access defects, test plans and remediation, avoiding unnecessary public exploit detail.

For each feature status, keep optional fields `implementedInSource`, `testedLocally`, `requiresProvider`, `productionVerified`, `knownLimitation`, `lastVerifiedCommit`, and `notes`. Do **not** collapse them into one misleading `isWorking` boolean.

### 16.1 Revalidation when Amit changes the app

```text
Change proposed (screen/API/script):
Source commit before -> after:
Documentation module(s) affected:
Feature-status ID(s) affected:
Evidence: source-only / test named / test passed / live verified:
New screenshot required?:
Access-control regression required?:
Provider or deployment dependency changed?:
Approved public-doc wording:
```

A feature becomes **production verified** only after the actual integrated deployment path is exercised, not when its React page compiles.

## 17. Source file and evidence map

Paths are relative to repository root unless otherwise indicated. Every test module below was read completely; shared handlers and selected screens were cross-checked here, with full route/schema inspection already available in the preceding chapters.

| File(s) | Review depth | What they established |
| --- | --- | --- |
| `anemia-tracker-api/test/otp.test.js` | **All 363 lines, 12 cases** | OTP validation, mock and Twilio mocked request, cooldown, attempts, expiration and production refusal |
| `anemia-tracker-api/test/email.test.js` | **All 31 lines, 3 cases** | Resend config missing and mocked provider successes/failures |
| `anemia-tracker-api/test/reset-school-password.test.js` | **All 38 lines, 3 cases** | School-maintenance utility guards and no-update condition |
| `anemia-tracker-api/test/authorization.test.js` | **All 840 lines, 28 cases** | Test DB guard, fixture writes/cleanup, school/teacher/parent permission assertions and shortcomings |
| `anemia-tracker-api/scripts/reset-school-password.js` | Full | Local guarded hash update; missing school session-version increment |
| `anemia-tracker-api/scripts/reset-teacher-password.js` | Full | Local guarded active-teacher hash update, hidden password prompt |
| `anemia-tracker-api/scripts/diagnose-parent-phones.js` | Full | Select-only phone validation counts; no explicit production restriction |
| `anemia-tracker-api/scripts/schema-inventory.js` | Full (also Module 06/08) | Local-opt-in, read-only catalog report |
| `anemia-tracker-api/scripts/seed-demo-data.js` | Full earlier, key guards cross-checked | Synthetic DB write/setup and rerun risks |
| `anemia-tracker-api/package.json`, `otp.js`, `email.js` | Full in earlier modules; tests cross-checked here | Test script, dependency/runtime command, provider boundaries |
| `anemia-tracker-api/index.js` | All routes fully covered in Module 07; targeted reinspection here | Role guards, school recovery, teacher 409, parent link/revoke, dose write and reports |
| `anemia-tracker/app/school/dashboard.jsx`, `reports.jsx`, `parents.jsx` | Targeted full-feature paths | CSV/PDF button merely navigates, report screen, incomplete child-link initiation |
| `anemia-tracker/app/school/forgot-password.jsx`, `reset-password.jsx` | Full earlier and rechecked | School recovery UI exists and depends on backend/email/cookies |
| `anemia-tracker/app/parent/dashboard.jsx`, `anemia-tracker/app/teacher/...` | Relevant action paths, plus Modules 03–05 | Child decline, role dose actions, scheduling and read flows |
| `anemia-tracker/app/...`, `app.json`, `render.yaml` | Setup/source evidence in Module 08 | Hosted API vs Expo web/native and dynamic-route caveats |
| `anemia-documentation/01-...` through `08-...` | Prior module findings consolidated | Authentication, roles, workflows, DB, API, architecture known limitations |

**Observed non-behavioral checks:** The Module 08 backend `npm run check` syntax task passed on the pinned revision. This module additionally syntax-parsed nine JS test/maintenance files **without running their main functions, DB queries or external service calls**. No `npm test`, frontend lint, TypeScript compilation, Expo web export, actual SMS/email, live database, app walkthrough or cloud deployment was executed as part of this source-based chapter.

## 18. Completion, open questions and next handoff

### Completed for Module 09

- [x] Identified and documented all **46 named tests** across four backend test files (12 OTP + 3 email + 3 school reset CLI + 28 DB-gated authorization).
- [x] Explained the **28-test skip condition** and isolated test database write risks.
- [x] Recorded source-only syntax checks separately from unperformed runtime testing.
- [x] Mapped test gaps, a three-role walkthrough, invitation branch and negative test paths.
- [x] Created a central **32-entry feature-status register**, explicitly covering Amit's parent OTP production limitation **and other incomplete/inoperative features**.
- [x] Added prioritized security/workflow issue register **M9-01–M9-20** with acceptance criteria.
- [x] Documented symptom-based troubleshooting, operational runbook, scripts, monitoring and privacy considerations.
- [x] Provided **26 release/QA scenarios** and a React documentation website content map.
- [x] Preserved the distinction between implemented code, developer-reported local behavior, configuration dependencies, confirmed source gaps and runtime uncertainty.

### Still to verify outside this documentation analysis

- [ ] Run all helper tests in a prepared backend environment; document actual pass/fail.
- [ ] Run 28 authorization tests against a separately verified disposable DB and tighten weak assertions.
- [ ] Perform synthetic School Admin → Teacher → Parent walkthrough and capture redacted screenshots.
- [ ] Validate real/staging OTP and email recovery only if configured and authorized.
- [ ] Investigate high-priority parent/teacher authorization and approval-state findings.
- [ ] Validate frontend lint/types/build, dynamic web URLs, Android/iOS navigation and full hosting setup.
- [ ] Test DB backup/restore and define operational ownership.
- [ ] Recheck status table after any source change and obtain proof before upgrading a status to “working in production.”

**End of planned source-documentation phase:** Modules **01 through 09** now each have their own substantial Markdown chapter. This means the **nine planned topic areas are source-documented**, not that every tracked file has been individually analyzed line by line or that any complete deployed end-to-end flow has been verified. The next phase—**only when Amit asks**—is to plan/build the Vite + React documentation website using these chapters, with current feature-status caveats preserved in the public content.

