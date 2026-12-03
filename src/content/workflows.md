# Application Workflow

These workflows show how School Admins, Teachers, and Parents hand work off through Anemia Tracker. They summarize the current implementation; the role guides contain the detailed screen instructions and [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md) records incomplete or configuration-dependent behavior.

## School Setup & Student Enrollment

```mermaid
flowchart LR
    admin["School Admin"] --> school["Set up school"]
    admin --> teacher["Create teacher"]
    admin --> classroom["Create classroom"]
    admin --> assign["Assign teacher to classroom"]
    school --> assign
    teacher --> assign
    classroom --> assign
    assign --> student["Enroll students"]
    student --> access["Teacher access enabled"]
```

### Important Notes
>
> - The School Admin creates the school structure, teacher accounts, classrooms, assignments, and student records.
> - Students must be enrolled in a classroom with an assigned teacher before the Teacher can access their records.
> - A parent phone number is optional during enrollment; when supplied, it can create the parent association and child link used by the parent workflow.
>
See the [School Admin Portal guide](./02-school-admin-portal.md) for the complete setup process.

## Parent Onboarding & Verification

```mermaid
flowchart TD
    admin["School Admin"] --> enroll["Enroll student with parent phone"]
    enroll --> automatic["Automatic child link"]
    automatic --> otp["Parent verifies phone OTP"]
    otp --> records["Parent accesses child records"]

    admin --> invite["Send school invitation"]
    invite --> accept["Parent accepts invitation"]
    accept --> request["Child-link request"]
    request --> confirm["Parent confirms child link"]
    confirm --> verify["School Admin verifies link"]
    verify --> records
```

There are two access paths: automatic linking during student enrollment, and invitation-based linking through parent confirmation and school verification. The invitation path is shown as the intended handoff, but it is not fully exposed through the current School Admin interface.

### Known Limitations
>
> - Real SMS OTP delivery is not currently available. Local development OTP authentication is intended for testing only.
> - The School Admin interface cannot currently create the pending child-link request required by the invitation-based path.
>
See the [Parent Portal guide](./04-parent-portal.md) for access checks and parent-facing actions.

## Hb Testing & Tablet Supplementation

```mermaid
flowchart LR
    teacher["Teacher"] --> hb["Record Hb result"]
    teacher --> course["Create tablet course"]
    hb --> reference["Select reference Hb test"]
    reference --> course
    course --> schedule["Generate weekly dose schedule"]
    schedule --> parent["Parent views schedule"]
    schedule --> admin["School Admin monitors records"]
```

The Teacher records an Hb result first, then separately starts a tablet course using an existing result for the same student. Creating the course starts weekly dose generation; an Hb result does not create a course automatically.

### Important Notes
>
> - Course creation is teacher-initiated and requires a reference Hb test for the same student.
> - Weekly dose dates are generated from the course start date through its end date.
>
### Known Limitations
>
> - Course creation can succeed even when dose scheduling fails, leaving the course without scheduled doses.
> - Hb results do not provide automatic anemia diagnosis, interpretation, or treatment recommendations.
>
See the [Teacher Portal guide](./03-teacher-portal.md) for the detailed screening and scheduling workflow.

## Dose Tracking & Monitoring

```mermaid
flowchart LR
    parent["Parent"] --> report["Report scheduled dose"]
    report --> record["Dose record updated"]
    record --> admin["School Admin monitors dose records"]
    record --> teacher["Teacher monitors assigned doses"]
    record --> overdue["Overdue dose"]
    overdue --> followup["School Admin follow-up queue"]
    admin --> flagged["Manually flag student"]
    flagged --> followup
    flagged --> teacherCount["Teacher dashboard flagged-student count"]
```

### Important Notes
>
> - Parents report consumption, and the resulting dose record appears in the School Admin and Teacher monitoring views.
> - A reported dose records the parent's statement; it does not independently verify ingestion.
> - The School Admin follow-up queue can include overdue doses and manually flagged students. The Teacher dashboard's flagged-student count reflects assigned students manually flagged by a School Admin; overdue doses are not included unless the student is also flagged.
>
### Known Limitations
>
> - Future-dated doses can be reported as taken.
> - Reported doses cannot be undone or corrected through the portal.
> - No comment field is available when reporting a dose.
>
See the [School Admin](./02-school-admin-portal.md), [Teacher](./03-teacher-portal.md), and [Parent](./04-parent-portal.md) guides for role-specific responsibilities.
