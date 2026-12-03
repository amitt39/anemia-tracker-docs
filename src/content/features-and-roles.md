# Features & User Roles

Anemia Tracker organizes school health work around three roles: School Admin, Teacher and Parent. The features below summarize the current application behavior without replacing the detailed role guides and workflow pages.

## Core Features

- **School and classroom management:** School Admins create classrooms, define grade and section details, and assign a primary teacher. Classrooms can remain unassigned while a school is being set up.
- **Teacher and student management:** School Admins create, update, activate or deactivate teacher accounts, then enroll students and maintain their classroom records. Teachers work with the classrooms and students currently assigned to them.
- **Parent–child linking and verification:** A student can be enrolled with a parent phone number, which creates the school association and verified child link used by the current enrollment path. A separate invitation and approval path is available in the backend, but parts of that flow are not fully exposed in the current user interface.
- **Hemoglobin (Hb) testing and record keeping:** Teachers record an Hb value and test date for assigned students, and can review the student's Hb history. The application stores measurements; it does not diagnose anemia or automatically interpret a result.
- **Tablet course creation and dose scheduling:** Teachers create a tablet course linked to an Hb test and add scheduled dose dates for the course. Course creation and dose scheduling are separate saves, so a scheduling failure can leave a course needing follow-up.
- **Tablet consumption tracking:** Parents report a scheduled dose as taken from the verified child's dose schedule. School Admins and Teachers can monitor dose status, while teacher-side dose marking is not available in the current implementation.
- **Student health monitoring and follow-up:** School Admins can flag or unflag students and review follow-up information. Teachers can see follow-up flags for their assigned students, and the school report queue also highlights overdue scheduled doses.
- **Reports and compliance monitoring:** School Admins can review school-wide Hb, course, dose and adherence metrics, classroom summaries and a follow-up queue. The dashboard's “Download Compliance Report” action currently opens the reports page; it does not generate a CSV or PDF file.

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

This project is intended for learning and portfolio use. Some production-dependent functionality and workflows still require additional setup or verification. See the [Known Limitations](/known-limitations) page for details.
