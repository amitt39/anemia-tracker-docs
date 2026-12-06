# Teacher Portal

The Teacher Portal helps teachers work with students in their assigned classrooms. Teachers can review rosters, record Hb results, create tablet courses and schedules, and monitor dose status. School Admins manage classrooms and student records; Parents report tablets as taken.

## Getting Started

Before using assigned-classroom features, a School Admin must:

- Create and activate your teacher account.
- Assign you as the primary teacher for at least one classroom.
- Enroll students in that classroom.
- Share your login credentials securely.

To sign in:

1. Open **Teacher Login** from the role-selection screen.
2. Enter your email address and password.
3. Choose **Sign in**.
4. If sign-in reports multiple active accounts for your email, enter the **School ID** and try again. Your administrator can find the ID in **School Profile**.

### Important Notes
>
> - An active teacher can sign in without a classroom assignment, but assigned classrooms and students will not appear until the School Admin completes the setup steps above.
> - For the complete handoff between school roles, see the [Application Workflow](./05-cross-role-end-to-end-workflows.md).
>
## Dashboard

The dashboard summarizes only the classrooms and students currently assigned to you.

It shows:

- **Assigned Classes** — your current classroom assignments.
- **Total Students** — students in those classrooms.
- **Flagged for Follow-up** — assigned students marked for follow-up by a School Admin.
- **Needs attention** — the same flagged-student count; it does not include students with overdue doses unless they are also flagged.
- **Assigned classrooms** — previews of up to three classes.

Use the dashboard to open **My Classrooms**, **Students**, **Hb Tests**, or **Tablet Doses**. Select a count card or classroom preview to open the related list or student profile. Pull down to refresh, or choose **Retry** when a list fails to load.

## My Classrooms

My Classrooms lists the sections assigned to you and their student counts.

1. Open **My Classrooms** from the dashboard.
2. Select a classroom to open its roster.
3. Search the roster by student name or roll number.
4. Select a student to open their profile.

### Important Notes
>
> - Classroom rosters are read-only for teachers. Changing sections, assigning primary teachers, enrolling or moving students, and deleting classrooms belong to the School Admin Portal.
>
## Student Management

The Students list combines students from your assigned classrooms.

### Find a student

1. Open **Students** from the dashboard, a classroom roster, or another records page.
2. Search by full or partial name, roll number, or class label.
3. Select a classroom filter when needed.
4. Enable **Show flagged** or **Flagged only** to show students marked for follow-up.
5. Select a student card to open the profile.

The result count reflects the current search and filters, not the total number of students assigned to you. Pull down to refresh the lists.

### Review a profile and parent contact

The student profile shows the student's class, roll number, follow-up flag, Hb history, tablet courses, dose schedules, and available parent contacts. Parent contact information appears only when the child link, school association, and parent account meet the portal's access checks. Treat displayed phone numbers as sensitive information.

### Important Notes
>
> - Teachers can view follow-up flags but cannot set or clear them.
> - Adding, editing, or deleting students, changing classrooms, and changing parent links are managed by a School Admin.
>
## Hb Testing

Teachers record Hb measurements from an assigned student's profile and can review earlier results.

### Record an Hb result

1. Open an assigned student from **My Classrooms** or **Students**.
2. Choose **Record Hb** or scroll to **Hemoglobin (Hb) History**.
3. Under **Record New Hb Test**, enter the Hb level in `g/dL`.
4. Enter the **Test Date** in `YYYY-MM-DD` format.
5. Choose **Save Hb Test**.
6. Confirm the success message and check that the result appears in the history.

### Review Hb tests

The **Hb Tests** page lists Hb records for students currently in your assigned classrooms. Search by student, classroom, or Hb value, then select a result to open the student profile.

### Important Notes
>
> - Hb values must be numeric and between **2.0 and 25.0 g/dL**, inclusive.
> - Test dates must be real calendar dates in `YYYY-MM-DD` format. Today's date is not required, so enter the actual test date.
> - Stored values are kept to one decimal place, and repeated measurements are allowed.
>
### Known Limitations
>
> - Automatic anemia diagnosis and interpretation of Hb results are not supported.
> - Automatic follow-up flagging from an Hb result is not supported.
> - Existing Hb records cannot be edited or deleted.
>
## Tablet Supplementation

Teachers create a tablet course from an assigned student's profile.

### Create a course and schedule

1. Open an assigned student profile.
2. Scroll to **Tablet Supplementation Courses** and choose **New Course**.
3. If no Hb test exists, record one before continuing.
4. Select a reference Hb test.
5. Enter a **Start Date** and **End Date** in `YYYY-MM-DD` format.
6. Make sure the end date is the same as or later than the start date.
7. Choose **Create Course & Schedule Doses**.
8. Reopen or refresh the student profile and verify both the course and dose dates.

### Important Notes
>
> - A course must reference an existing Hb test belonging to the same student.
> - A student cannot have two courses using the same reference Hb test.
> - Weekly dose dates are generated from the start date through the end date, including the start date when it falls within the range.
> - Follow the school's authorized health protocol when setting up a course; the portal does not choose a tablet type or dosage for you.
>
### Known Limitations
>
> - Course creation can succeed even when dose scheduling fails, leaving the course without scheduled doses. No retry-scheduling action is available; do not create a duplicate course as a workaround.
> - Automatic treatment recommendations are not supported.
> - Existing courses cannot be edited or deleted.
>
## Dose Monitoring

Dose Monitoring is read-only for teachers. It shows schedules created for students in their current classrooms.

### Review doses from a student profile

1. Open an assigned student's profile and scroll to **Tablet Supplementation Courses**.
2. Review each course card for its date range and taken-dose count. The dose rows appear directly in the card.
3. Check each scheduled date and its status, such as **Taken**, **Due today**, **Overdue**, or **Scheduled**.

### Use the Tablet Doses list

1. Open **Tablet Doses** from the dashboard.
2. Search by student name, class label, or dose status.
3. Filter by a classroom represented in the results.
4. Select a dose row to open the student's profile.

### Important Notes
>
> - Teachers can view dose status but cannot mark a dose as taken; parents report consumption through the Parent Portal.
> - **Overdue** means the scheduled date has passed while the dose is still awaiting a report. It does not confirm whether the tablet was or was not consumed.
>
### Known Limitations
>
> - Editing dose dates, deleting doses, bulk-scheduling doses, and exporting dose records are not supported.
>
## Signing Out

Choose **Sign Out** on the teacher dashboard to end the current Teacher Portal session and return to Teacher Login.
