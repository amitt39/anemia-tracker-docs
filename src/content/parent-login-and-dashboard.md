# Login & Dashboard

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

## Signing Out

Choose **Sign Out** from the Parent Portal dashboard to end the current session and return to Parent Login. If the session expires, sign in again with a new OTP.
