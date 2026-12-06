# Account & School Profile

## Password Recovery

### Recover a forgotten password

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
