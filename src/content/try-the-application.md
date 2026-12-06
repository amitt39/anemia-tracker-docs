# Try the Application

Explore the Android preview with the shared demonstration environment. The hosted demo contains synthetic Gujarati sample records; the current totals can change as people use the application.

| Version | Platform | Release |
| --- | --- | --- |
| 1.0.0 | Android | Preview Release |

[Download APK](https://github.com/amitt39/anemia-tracker-app/releases/download/v1.0.0-preview/anemia-tracker-v1.0.0.apk)

## Installation

1. Download the APK to your Android device.
2. Open the downloaded file and review the Android installation prompt.
3. If Android asks, allow **Install unknown apps** for the browser or file manager you used to open the APK. Return to the installer and continue.
4. After installation, you can turn that permission off again in Android settings.

Android settings labels vary by device manufacturer and version. Only install this preview from the release link above.

## Demo Accounts

The following School Admin and Teacher accounts were manually tested with the deployed Android APK. Copy each email address or password using its adjacent button.

```demo-accounts
[
  {
    "role": "School Admin",
    "email": "admin.shree-kanya-ahmedabad@example.com",
    "password": "Demo@12345"
  },
  {
    "role": "Teacher",
    "email": "teacher.shree-kanya-ahmedabad.01@example.com",
    "password": "Demo@12345"
  }
]
```

Parents normally sign in with the phone number associated with a school record and a one-time SMS code. Real SMS delivery is unavailable, so parent sign-in and related workflows cannot currently be fully tested through the hosted APK.

> The demo accounts share a mutable environment. Actions such as editing school records, students, Hb tests, or dose reports may change what other visitors see. Use the sample data only; do not enter real personal or health information.

## Pre-seeded Demo Data

The Gujarati seed script originally created the following synthetic records. These are seed counts, not a live database snapshot; hosted totals may change as the shared environment is used.

```demo-stats
[
  { "label": "Schools", "value": "3" },
  { "label": "Teachers", "value": "12 (9 active, 3 inactive)" },
  { "label": "Classrooms", "value": "12" },
  { "label": "Students", "value": "120" },
  { "label": "Parent records", "value": "120" },
  { "label": "Hb tests", "value": "240" },
  { "label": "Tablet courses", "value": "24" },
  { "label": "Tablet doses", "value": "72" }
]
```

## Explore the Application

With the **School Admin** account, explore [school profile and account settings](/school-admin/account-and-school-profile), [teacher management](/school-admin/teacher-management), [classroom management](/school-admin/classroom-management), [student enrollment](/school-admin/student-management), and [tablet monitoring and health reports](/school-admin/tablet-monitoring-and-health-reports).

With the **Teacher** account, explore the [dashboard](/teacher/account-and-dashboard), [assigned classrooms and students](/teacher/classrooms-and-students), [Hb testing](/teacher/hb-testing), and [tablet courses and dose monitoring](/teacher/tablet-courses-and-dose-monitoring).

Parent flows are described in the [Parent Portal guide](/parent), including [login and dashboard behavior](/parent/login-and-dashboard), [school invitations and child linking](/parent/school-invitations-and-child-linking), [health records](/parent/health-records), and [tablet dose reporting](/parent/tablet-dose-reporting). SMS OTP delivery is unavailable, so these flows cannot be fully exercised in the hosted APK.

## Known Limitations

> - This APK is a preview build for demonstration.
> - Real parent SMS OTP delivery is unavailable.
> - School password recovery is implemented, but the end-to-end flow remains unverified.
> - The application depends on the backend and database being available.
> - Demo users share mutable records, so one visitor's changes can affect another's session.
