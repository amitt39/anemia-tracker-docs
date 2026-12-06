# Application Workflow

These workflows show how School Admins, Teachers, and Parents hand work off through Anemia Tracker. The role guides describe the portal controls, and [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md) covers configuration and verification.

## School Setup & Student Enrollment

```mermaid
flowchart LR
    admin["School Admin"] --> school["Set up school"]
    school --> teacher["Create teacher"]
    school --> classroom["Create classroom"]
    teacher --> assign["Assign teacher to classroom"]
    classroom --> assign
    classroom --> student["Enroll students with parent phone and relationship, or mark contact unavailable"]
    assign --> access["Teacher access enabled"]
    student --> access
```

### Important Notes
>
> - Once the classroom exists, the School Admin can enroll students. The Teacher gains access to those records when assigned to the classroom, whether the assignment is made before or after enrollment.
> - Enter a valid parent or guardian mobile number and relationship, or select **Parent contact unavailable**. Enter a description if the relationship is **Other**. Enrollment with contact marked unavailable creates only the student record.
>
See the [School Admin Portal guide](./02-school-admin-portal.md) for the complete setup process.

## Parent Onboarding & Verification

```mermaid
flowchart TD
    admin["School Admin"] --> enroll["Enroll student with parent phone and relationship"]
    enroll --> automatic["Active school association and verified child link"]
    automatic --> otp["Parent verifies phone OTP"]
    otp --> records["Parent accesses child records with active account and school association, verified phone and verified child link"]

    admin --> invite["Send pending in-app school invitation"]
    invite --> accept["Parent signs in by phone and accepts, activating the school association"]
    accept --> request["Create pending child link through the API only"]
    request --> confirm["Parent confirms existing pending link"]
    confirm --> verify["School Admin confirms link to verify it"]
    verify --> records
```

Enrollment with valid parent details creates an active school association and a verified child link. To view the child's records, the parent needs an active account, a verified phone, an active association with the school, and a verified link to that child.

Accepting a school invitation in the Parent Portal activates the school association only. A separate pending child link must exist before the parent can choose **Confirm** and the School Admin can choose **Confirm student link**. These controls act on an existing request.

### Known Limitations
>
> - Real SMS OTP delivery is currently unavailable. Local development supports OTP sign-in for testing.
> - The API can create a pending child link for a parent with an active school association. The School Admin Portal lacks a control to create that link, so the invitation path is incomplete in the portals. The confirmation sequence remains unverified end to end.
>
See the [Parent Portal guide](./04-parent-portal.md) for access checks and parent-facing actions.

## Hb Testing & Tablet Supplementation

```mermaid
flowchart LR
    teacher["Teacher"] --> hb["Record Hb result"]
    hb --> reference["Select reference Hb test for the same student"]
    reference --> course["Save tablet course through the API"]
    course --> schedule["Generate weekly dose schedule in the app and submit it in a separate API request"]
    course --> admin["School Admin monitors the saved course and any doses"]
    schedule --> parent["Batch saved: Parent with verified access views schedule"]
    schedule --> failure["Scheduling fails: course remains without doses"]
```

The Teacher records an Hb result and can later use it to start a tablet course for the same student. Submitting the course form sends a request to save the course. After that succeeds, the app generates weekly dates from the start date through the end date and sends a second request to save the dose batch.

### Important Notes
>
> The School Admin can see the saved course even if it has no doses. Parents who meet the child-record access checks can see the schedule once the dose batch is saved.
>
### Known Limitations
>
> - The app shows a scheduling warning if the dose request fails. If the dose batch fails to save, the course remains without scheduled doses.
> - Interpretation of Hb results and treatment decisions are outside the app's workflow.
>
See the [Teacher Portal guide](./03-teacher-portal.md) for the detailed screening and scheduling workflow.

## Dose Tracking & Monitoring

```mermaid
flowchart LR
    scheduled["Scheduled dose"] --> report["Parent reports dose as taken"]
    report --> record["Dose record updated to taken"]
    record --> admin["School Admin monitors dose records"]
    record --> teacher["Teacher monitors assigned doses"]
    scheduled --> overdue["Past date and still scheduled: counted as overdue"]
    overdue --> followup["School Admin follow-up queue"]
    flagged["School Admin manually flags student"] --> followup
    flagged --> teacherCount["Teacher dashboard flagged-student count"]
```

### Important Notes
>
> - A parent's report changes the stored dose status from `scheduled` to `taken`. The monitoring views reflect the parent's statement of consumption.
> - School reports count a dose as missed when its date has passed and its stored status is still `scheduled`. The follow-up queue includes students with a missed dose, a manual flag, or both.
> - A School Admin can flag a student independently of their dose history. The Teacher dashboard's flagged-student count uses those manual flags for assigned students.
>
### Known Limitations
>
> - Future-dated doses can be reported as taken.
> - Reported doses cannot be undone or corrected through the portal.
> - No comment field is available when reporting a dose.
>
See the [School Admin](./02-school-admin-portal.md), [Teacher](./03-teacher-portal.md), and [Parent](./04-parent-portal.md) guides for role-specific responsibilities.
