# School Admin Portal

The School Admin Portal is the school-wide workspace for setting up teachers, classrooms, students, parent access, and health monitoring. School Admins manage records and review progress; Hb results are recorded by Teachers, and tablet consumption is reported by Parents.

## Getting Started

1. Register a school or sign in with an existing School Admin account.
2. Create teacher accounts and share their initial passwords securely.
3. Create classrooms and assign active teachers where appropriate.
4. Enroll students into their classrooms.
5. Set up parent access when a parent phone number is available.
6. Use Health Reports and Tablet Monitoring to review progress and follow-up needs.

If a session expires, sign in again. For the complete role handoff, see [Application Workflow](./05-cross-role-end-to-end-workflows.md).

To recover a school password, choose **Forgot password?** on **Admin Login**. Use **Send Reset Code**, then **Verify Code** and **Reset Password**. Sign in again with the new password.

Recovery uses Resend when configured. Live email delivery and the full reset flow remain unverified. See [Password Recovery](./01-authentication-and-role-selection.md#password-recovery) for local testing details.

## Dashboard

The dashboard provides a school-wide overview of student, teacher, and classroom counts, classroom screening progress, and shortcuts to the main admin areas.

Use these dashboard actions:

- **Student Directory:** find, enroll, and open student profiles.
- **Teacher Roster:** create and manage teacher accounts.
- **Classroom Directory:** create classes and assign teachers.
- **School Health Reports:** review screening, follow-up, and Hb records.
- **Enroll New Student:** open the student enrollment form.
- **School Profile:** open it from the profile/avatar control.

### Known Limitations
>
> CSV/PDF report export is not currently supported. The **Download Compliance Report** button only opens the Health Reports page.
>
## Teacher Management

Teacher Management shows all teachers in the school and whether each account is active.

### Add a teacher

1. Open **Teacher Roster** and choose **Add teacher**.
2. Enter the teacher's first name, last name, email, and an initial password in the **Temporary password** field.
3. Use a valid email address and a password of at least eight characters.
4. Choose **Create teacher account**.

### Important Notes
>
> - Teacher names can contain up to 50 characters.
> - Teacher email addresses must be unique within the school.
> - Share the initial password securely. The teacher uses it to sign in without a first-login password change prompt.
>
### Known Limitations
>
> - Automated teacher invitation emails are not supported.
> - The portals have no teacher password reset control. Maintainers can use the interactive [teacher password utility](./09-testing-troubleshooting-and-maintenance.md#maintenance) for active teacher accounts in non-production. Earlier teacher sessions can remain valid after this reset.
>
### Edit or change access

1. Open a teacher from the roster.
2. Edit the name or email and choose **Save account details**.
3. Choose **Deactivate teacher** or **Reactivate teacher** when access needs to change.
4. Confirm the action.

Teacher assignment is managed from classroom screens. Deactivating a teacher does not remove existing classroom assignments or historical Hb records.

## Classroom Management

The Classroom Directory lists classes, their primary teachers, and links to classroom details.

### Create or assign a classroom

1. Choose **Add class**.
2. Select a class level from **Class 1** through **Class 12**.
3. Enter a section name, such as `A` or `BLUE`.
4. Select an active teacher, or leave the classroom **Not assigned**.
5. Choose **Create classroom**.

Section names are normalized to uppercase, can contain up to 20 characters, and must begin with a letter or number. Duplicate grade-and-section combinations are not allowed within the school.

To change an assignment, select an active teacher or **Not assigned** from the classroom card. A classroom can remain unassigned while the school is being set up, but a Teacher cannot work with its students until an active teacher is assigned.

### Edit, add, or remove a section

- Open a classroom to edit its section or primary teacher, then choose **Save changes**.
- Choose **Add another section** to create another section for the same grade.
- Choose **Remove section** and confirm only when the classroom is no longer needed.

### Important Notes
>
> Classrooms containing students or related health records cannot be deleted. Deleting a classroom is permanent and does not archive it.
>
## Student Management

The Student Directory supports searching by name or roll number, filtering by classroom, enrolling students, and opening student profiles.

### Enroll a student

1. Choose **Add student**.
2. Select an existing classroom.
3. Enter a positive integer roll number, first name, and last name.
4. Either enter a valid Indian parent mobile number and relationship, or select **Parent contact unavailable**.
5. If the relationship is **Other**, enter a description of up to 30 characters.
6. Choose **Save student**.

Roll numbers must be unique within the selected classroom. Student names are required and can be up to 50 characters. Parent details must not be entered when **Parent contact unavailable** is selected.

### Edit and follow up

1. Open a student from the directory, classroom roster, or a report.
2. Choose **Edit profile** to update the name, roll number, or classroom.
3. Choose **Flag for follow-up** or **Remove flag** as appropriate.
4. Review the student's Hb history, tablet information, and parent links.

### Important Notes
>
> - School Admins can view Hb records and tablet schedules. Teachers record Hb results, and parents report tablet consumption.
> - An empty Hb, course, or dose section can also indicate a loading failure. Cross-check **Health Reports** or **Tablet Monitoring** before concluding there are no records.
>
### Known Limitations
>
> - Editing existing Hb records is not supported.
> - Deleting students through the School Admin Portal is not currently supported.
>
## Parent Management

Parent Management shows school associations and child links grouped by parent. Use search and classroom/status filters to find a parent or student.

### Parent access from enrollment

When a student is enrolled with a parent phone number, the school association becomes active and the child link is created as verified. The parent still needs to sign in with that number and complete phone OTP verification.

### Invite and confirm a parent

1. Open **Parent connections** and choose **Invite parent**.
2. Enter the parent's valid Indian mobile number and choose **Send invitation**.
3. The parent signs in and accepts the pending invitation to activate school access.
4. If a separate child-link request exists and the parent has accepted it, choose **Confirm student link**.

### Known Limitations
>
> - Parent invitations appear only within the application. SMS notifications are not supported.
> - Linking an invited parent to an existing student is not currently supported through the School Admin interface.
>
### Revoke access

1. Find the parent in **Parent connections**.
2. Choose **Revoke**.
3. Confirm the revocation.

Revocation hides the school's linked children from the parent's dashboard and preserves the account and link history. The dose-reporting path omits the school association check, so reporting access after revocation still needs verification. Enrolling a student with the same parent phone number can reactivate the school association.

## Health Reports

Health Reports provides three views:

- **Overview:** school metrics, classroom screening progress, supplementation totals, and recent Hb results.
- **Follow-up:** students who are flagged or have overdue scheduled doses.
- **Hb records:** school Hb readings with the student, classroom, test date, and value.

To review follow-up:

1. Open **Health Reports** and select **Follow-up**.
2. Search by student name or roll number, or filter by classroom.
3. Open a student to review their profile.
4. Flag or unflag the student when appropriate.

### Important Notes
>
> - Students with overdue doses remain in the follow-up list even after their follow-up flag is removed.
> - Adherence metrics are based on reported taken doses and overdue doses, not a clinical assessment.
>
### Known Limitations
>
> - Automatic anemia diagnosis and Hb-based follow-up flagging are not supported.
> - CSV and PDF report exports are not currently available.
>
## Tablet Monitoring

Tablet Monitoring is a read-only view of courses and dose schedules created through the Teacher and Parent workflows.

Use the filters for **All**, **Active**, **Completed**, or **Missed Doses**, then narrow results by classroom or student name/roll number.

1. Open a course to review its student, classroom, start and end dates, Hb baseline, and dose totals.
2. Choose **View dose schedule**.
3. Review each dose as **Taken**, **Overdue**, or **Scheduled**.
4. Choose **Student details** to open the student's profile, or **Hide schedule** to collapse the list.

### Important Notes
>
> Tablet Monitoring is read-only for School Admins. Teachers create courses and schedules, while parents report tablet consumption.
>
### Known Limitations
>
> - Editing doses, deleting tablet courses and exporting tablet data are not currently supported in this interface.
> - Date-based dose statuses may briefly differ between views around midnight.
>
## School Profile

Open **School Profile** from the dashboard profile/avatar control.

### Update school details

1. Edit the **School name** or **Admin email** under **School details**.
2. Choose **Save profile details**.

The school name is required and can be up to 100 characters. Use a valid email address; school email addresses cannot be duplicated.

### Change the password

1. Open **Password & security** and choose **Change password**.
2. Enter the current password, a new password of at least eight characters, and the confirmation.
3. Choose **Update password**.

A successful password change keeps this session signed in with a replacement token. Both password change and password recovery invalidate earlier School Admin sessions.

### Sign out

Choose **Sign out of School Admin** to clear the local school session and return to **Admin Login**.
