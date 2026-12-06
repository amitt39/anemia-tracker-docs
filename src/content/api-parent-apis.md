# Parent APIs

### Parent Management & Verification

| # | Method and path | Purpose | Auth | Parameters/body | Success response | Relevant errors |
| ---: | --- | --- | --- | --- | --- | --- |
| 42 | `GET /parents/me/students` | List parent-linked students | Parent | None | `200 { students: [...] }` with school/class labels | Visible only for verified link + active school association + verified phone |
| 43 | `GET /parents/me/pending-student-links` | List pending child links | Parent | None | `200 { student_links: [...] }` | Pending links, limited to active school associations |
| 46 | `POST /school/parents/invitations` | Invite parent to school | School | `phone_number` | `201 { invitation, parent }` | 400 malformed; invites/reuses globally identified parent; existing `declined` is not reset |
| 47 | `GET /school/parents` | List school parent associations | School | None | `200 { parents: [...] }` with association status/timestamps | Parent and association status/timestamps, current school only |
| 48 | `PATCH /school/parents/:parent_id/revoke` | Revoke school parent association | School | Path `parent_id`; JSON body required, `{}` accepted | `200 { association }` | 404 association missing; sets `revoked` and timestamp |
| 49 | `GET /parents/me/school-invitations` | List parent school invitations | Parent | None | `200 { invitations: [...] }` for pending invitations | Only status `pending` |
| 50 | `PATCH /parents/me/school-invitations/:school_id` | Accept or decline school invitation | Parent | Path `school_id`. `status` of `active` or `declined`. | `200 { association }`. Acceptance sets `accepted_at`. | 400 unsupported status; 404 no pending invitation |
| 51 | `POST /parents` | Create legacy parent record | School | `phone_number` string, maximum 20 characters | `201 { parent }` | 400 missing/long; 409 duplicate phone; **does not establish school membership** |
| 52 | `GET /parents` | List school parents | School | None | `200 { parents: [...] }` | Only parents having `school_parents` row for school; status columns differ from `/school/parents` |
| 53 | `POST /students/:student_id/parents` | Link parent to student | School | Path `student_id`. Positive `parent_id`, optional nullable `relationship`. | `201 { student_parent }` with `status: "pending"` | 400 malformed; 404 student or parent without active school association; 409 duplicate link |
| 54 | `GET /students/:student_id/parents` | List student parent links | School | Path `student_id` | `200 { parents: [...] }` with link/association states | 404 foreign student; requires joined association row |
| 55 | `PATCH /parents/me/students/:student_id/accept` | Accept or decline child link | Parent | Path `student_id`. `accepted` boolean. | `200 { student_parent }`. Decline clears `parent_accepted_at` and leaves `status: "pending"`. | 400 wrong type; 404 no pending eligible link |
| 56 | `PATCH /students/:student_id/parents/:parent_id` | Verify or reset child link | School | Path `student_id` and `parent_id`. `status` of `verified` or `pending`. | `200 { student_parent }`. Sets or clears `school_confirmed_at`. | 400 invalid status or link data; 404 missing eligible link; 409 verification before parent acceptance |

Invitations and revocation update `school_parents.status`. Enrollment with parent contact separately sets the association to active.

```mermaid
stateDiagram-v2
    [*] --> Pending: School invitation
    Pending --> Active: Parent accepts
    Pending --> Declined: Parent declines
    Pending --> Revoked: School revokes
    Declined --> Revoked: School revokes
    Active --> Revoked: School revokes
    Revoked --> Pending: School re-invites
```

Alternate invitation flow:

    POST /school/parents/invitations
    { "phone_number": "+919876543210" }

    PATCH /parents/me/school-invitations/101
    { "status": "active" }

    POST /students/301/parents
    { "parent_id": 410, "relationship": "Mother" }

`POST /parents` is a legacy school-protected global insert. It does not establish `school_parents` membership, so it is not the complete invitation/onboarding flow.
