# Features & User Roles

Anemia Tracker organizes school health work around three roles: School Admin, Teacher and Parent. The features below summarize the current application behavior without replacing the detailed role guides and workflow pages.

## Core Features

- **School and classroom management:** School Admins create classrooms, define grade and section details, and assign a primary teacher. Classrooms can remain unassigned while a school is being set up.
- **Teacher and student management:** School Admins create, update, activate or deactivate teacher accounts, then enroll students and maintain their classroom records. Teachers work with the classrooms and students currently assigned to them.
- **Parent–child linking and verification:** A student can be enrolled with a parent phone number, which creates the school association and verified child link used by the current enrollment path. A separate invitation and approval path is available in the backend, but parts of that flow are not fully exposed in the current user interface.
- **Hb screening and tablet scheduling:** Teachers record hemoglobin (Hb) results for assigned students and can use an existing result to create a tablet course and schedule its doses.
- **Dose reporting and monitoring:** Parents can report scheduled doses as taken for their linked children. Teachers review dose status for assigned students, and School Admins monitor school-wide records and follow-up.

### Known Limitations
>
> - **Hb testing:** Automatic diagnosis and interpretation of Hb results are not supported.
> - **Tablet scheduling:** A scheduling failure may leave a course without scheduled doses.
> - **Dose reporting:** Teachers cannot mark tablet doses as taken.
> - **Report export:** CSV and PDF downloads are not currently supported.
>
## User Roles

### [School Admin](./02-school-admin-portal.md)

The School Admin sets up and oversees a school's Anemia Tracker workspace.

**Key Responsibilities**

- Manage teacher accounts and classroom assignments.
- Enroll students and maintain student records.
- Manage parent associations and child-link verification.
- Monitor school-wide health records, follow-up activity and reports.

### [Teacher](./03-teacher-portal.md)

The Teacher carries out screening and supplementation work for assigned classrooms and students.

**Key Responsibilities**

- Access assigned classrooms and student records.
- Record Hb test results.
- Create tablet courses and dose schedules.
- Monitor student health records, follow-up flags and dose status.

### [Parent](./04-parent-portal.md)

The Parent uses phone OTP to view verified children's health information and report tablet consumption.

**Key Responsibilities**

- Authenticate using phone OTP.
- Access health records for verified children.
- View Hb results and tablet schedules.
- Report tablet consumption.

## How the Roles Work Together

See the [cross-role workflow guide](./05-cross-role-end-to-end-workflows.md) for detailed steps and alternate paths.

```role-workflow
```

This project is intended for learning and portfolio use. Some production-dependent functionality and workflows still require additional setup or verification. See [Testing & Troubleshooting](./09-testing-troubleshooting-and-maintenance.md) for verification context.
