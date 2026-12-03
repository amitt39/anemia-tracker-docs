# Parent Portal

The Parent Portal lets registered parents and guardians view their children's health records and report scheduled tablets. Parents can access only children and schools for which the required school association, child link, and phone verification checks are complete.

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
2. Enter the registered Indian mobile number. A `+91` prefix is accepted.
3. Choose **Send OTP**.
4. Wait for the code-entry screen.

The OTP expires after **five minutes**. Wait at least **60 seconds** before requesting another code; there is no separate **Resend OTP** button or countdown. A code is limited to five incorrect attempts. Use the latest code and enter exactly six digits.

### Known Limitations
>
> - Real SMS delivery is **not currently configured**, so parents will not receive OTPs on their mobile phones.
> - OTP authentication currently works only through the configured local development mechanism. This is for local testing and does not provide real SMS-based login.
>
### Verify the OTP

1. Enter the six-digit code in **One-time password**.
2. Choose **Verify OTP**.
3. After successful verification, the dashboard opens.

If the code is incorrect, expired, unavailable, or the number is not eligible, sign-in does not complete. To change the number, return to the phone-entry step and request a new code after the cooldown.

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
> - Use **Retry records** or an inline retry action when a section fails to load. A displayed zero may be incomplete when that section has a loading error.
>
## School Invitations

School invitations give a parent access to a school association.

1. Open **School invitations** on the dashboard.
2. Review the school name and invitation date.
3. Choose **Accept** to join the school or **Decline** to reject the invitation.

### Important Notes
>
> - Accepting an invitation creates a school association, but a separate child link and verification may still be required.
>
### Known Limitations
>
> - School invitations appear in the application only; SMS invitation notifications are not supported.
> - A declined school invitation may not reappear if the school sends another invitation.
>
## Child Linking & Verification

There are two ways a child can become available in the Parent Portal.

### Automatic linking during enrollment

When a School Admin enrolls a student with your registered phone number, the application can create the school association and child link during enrollment.

This path does not use a separate parent confirmation button; invitation-based linking follows the steps below.

### Invitation-based linking

1. Accept the school's invitation, if one is pending.
2. Open **Child link requests** when the school has created a pending request.
3. Review the student, school, classroom, roll number, and relationship.
4. Choose **Confirm**.
5. Wait for the School Admin to complete school verification.
6. Refresh the dashboard and select the child when the link becomes verified.

### Important Notes
>
> - Automatic linking can occur when a School Admin enrolls a student with your registered phone number, but phone OTP verification is still required before the child appears.
> - Invitation-based linking requires the school invitation to be accepted, the child link to be confirmed, and school verification to be completed.
>
### Known Limitations
>
> - The School Admin interface cannot currently create the pending child-link request needed for some invitation-based links. See the [Application Workflow](./05-cross-role-end-to-end-workflows.md) and [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md) pages for context.
> - Declined child-link requests can reappear; declining does not reliably remove them permanently.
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

