# Parent Portal

The Parent Portal lets registered parents and guardians view their children's health records and report scheduled tablets. The dashboard lists children whose school association is active, child link is verified, and parent phone number has been verified.

## Getting Started

### Important Notes
>
> - A parent record must be created or invited by a school; the portal does not provide independent parent registration.
>
> - Use the Indian mobile number registered with the school. It must be a 10-digit number beginning with **6**, **7**, **8**, or **9**.
> - The school must have enrolled the child with that number or sent a school invitation.
>
> - A parent can be linked to children in more than one school. The dashboard lists verified children and shows records for one selected child at a time.
>
## Parent Login

Parent login uses a six-digit one-time password (OTP).

### Request an OTP

1. Choose the **Parent portal** role.
2. Enter the number in **Registered phone number**. A `+91` prefix is accepted.
3. Choose **Send OTP**.
4. Wait for the code-entry screen.

The OTP expires after **five minutes** and allows **five incorrect attempts**. To return to phone entry, choose **Use a different phone number**. If requesting another code for the same number, wait at least **60 seconds** before choosing **Send OTP** again.

### Known Limitations
>
> - Real SMS delivery is currently unavailable. The **OTP sent** banner confirms only that the app received a successful request response.
> - For local web testing with development OTP enabled, use a synthetic parent account. The development code appears in the local `/parents/login/request-otp` response only. Find the `otp` field in your browser’s Network tab and enter it on the login screen.
>
### Verify the OTP

1. Enter the six-digit code in **One-time password**.
2. Choose **Verify OTP**.
3. After successful verification, the dashboard opens.

An invalid or expired code may trigger **Your email or password is incorrect**. In the Parent Portal, check the phone number and latest six-digit code. Request a new code after the cooldown if needed.

## Dashboard

The dashboard shows access requests, linked children, and records for the selected child.

Summary cards include:

- **Recorded Hb tests** — returned Hb records for the selected child.
- **Tablet courses** — returned supplementation courses for the selected child.
- **Doses reported** — doses currently marked **Taken**.

To switch children:

1. Review the **Your children** list.
2. Select a child from the same or another school.
3. Review the selected child's records below the list.

### Important Notes
>
> - The first available child is selected automatically. If no verified child is available, the dashboard can still show pending school invitations or child-link requests.
> - Pull down to refresh access requests and records.
> - Use **Retry records** to reload the selected child's records when a section shows a loading error. A zero count alongside an error may be incomplete.
>
## School Invitations

A school invitation appears as pending when you sign in with the invited phone number.

1. Open **School invitations** on the dashboard.
2. Review the school name and invitation date.
3. Choose **Accept** to join the school or **Decline** to reject the invitation.

### Important Notes
>
> - **Accept** changes the pending school association to active. A separate verified child link is required before records appear.
>
### Known Limitations
>
> - School invitations appear in the application only; SMS invitation notifications are not supported.
> - Sending another invitation from the school leaves a declined invitation in the declined state.
>
## Child Linking & Verification

Enrollment can link a child automatically. The invitation path requires a separate child-link request.

### Automatic linking during enrollment

When a School Admin enrolls a student with your registered phone number, the school association becomes active and the child link starts as verified. Sign in and verify your phone with OTP to see the child on the dashboard.

### Invitation-based linking

1. Accept the school's invitation if it is pending.
2. If a separate request appears under **Child link requests**, review the student, school, classroom, roll number, and relationship.
3. Choose **Confirm** and wait for school verification.
4. Pull down to refresh and select the child once the verified link appears under **Your children**.

### Important Notes
>
> - If no child-link request appears after accepting an invitation, contact your school. The invitation controls school access, while child verification controls access to the child's records.
>
### Known Limitations
>
> - The School Admin interface cannot currently create the separate pending child-link request. See [Application Workflow](./05-cross-role-end-to-end-workflows.md) for the incomplete invitation path.
> - Choosing **Decline** leaves a child-link request pending, so it can reappear.
>

## Viewing Health Records

After a child link is verified, select the child to view their available records.

### Hb history

#### Important Notes
>
> - Hb history is read-only for parents and shows recorded values in `g/dL` with their test dates.
> - Parents cannot create, edit, or delete Hb records. Hb values are measurements, not diagnoses or treatment recommendations.
>
### Tablet courses

#### Important Notes
>
> - Tablet Courses is read-only for parents and shows course start and end dates. Teachers create courses and weekly schedules.
> - The Parent Portal does not provide prescriptions, dosage recommendations, or clinical interpretation.
>
> - If a section cannot load, use **Retry records** or pull down to refresh. If it loads successfully but is empty, the related test, course, or schedule may not have been recorded yet.
>
## Tablet Dose Tracking

The Dose schedule lists scheduled doses for the selected child. Status labels use the device's local calendar date:

- **Taken:** the parent has reported the dose.
- **Overdue:** the scheduled date has passed and the dose is still awaiting a report.
- **Due today:** the scheduled date is today and it is still awaiting a report.
- **Scheduled:** the scheduled date is later than today.

### Report a dose

1. Select the correct child.
2. Open the **Dose schedule**.
3. Find the intended dose.
4. Choose **Mark taken**.
5. Confirm that the row changes to **Taken** and shows the report date when available.

### Important Notes
>
> - A report records the parent's statement that the dose was taken; it does not independently verify ingestion.
>
### Known Limitations
>
> - Future-dated doses can be marked as taken.
> - Reported doses cannot be undone or corrected through the portal.
> - No comment field is available when reporting doses.
>
## Signing Out

Choose **Sign Out** from the Parent Portal dashboard to end the current session and return to Parent Login. If the session expires, sign in again with a new OTP.

