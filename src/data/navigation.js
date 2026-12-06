export const navigationGroups = [
  {
    title: "Getting Started",
    items: [
      { label: "Introduction", path: "/" },
      { label: "Features & User Roles", path: "/features-and-roles" },
      { label: "Try the Application", path: "/try-the-application" },
      {
        label: "Installation & Local Setup",
        path: "/installation",
        children: [
          { label: "Windows Setup", path: "/installation/windows" },
          { label: "Linux & WSL Setup", path: "/installation/linux" },
        ],
      },
    ],
  },
  {
    title: "User Guide",
    items: [
      {
        label: "School Admin Portal",
        path: "/school-admin",
        children: [
          { label: "Account & School Profile", path: "/school-admin/account-and-school-profile" },
          { label: "Teacher Management", path: "/school-admin/teacher-management" },
          { label: "Classroom Management", path: "/school-admin/classroom-management" },
          { label: "Student Management", path: "/school-admin/student-management" },
          { label: "Parent Management", path: "/school-admin/parent-management" },
          { label: "Tablet Monitoring & Health Reports", path: "/school-admin/tablet-monitoring-and-health-reports" },
        ],
      },
      {
        label: "Teacher Portal",
        path: "/teacher",
        children: [
          { label: "Account & Dashboard", path: "/teacher/account-and-dashboard" },
          { label: "Classrooms & Students", path: "/teacher/classrooms-and-students" },
          { label: "Hb Testing", path: "/teacher/hb-testing" },
          { label: "Tablet Courses & Dose Monitoring", path: "/teacher/tablet-courses-and-dose-monitoring" },
        ],
      },
      {
        label: "Parent Portal",
        path: "/parent",
        children: [
          { label: "Login & Dashboard", path: "/parent/login-and-dashboard" },
          { label: "School Invitations & Child Linking", path: "/parent/school-invitations-and-child-linking" },
          { label: "Health Records", path: "/parent/health-records" },
          { label: "Tablet Dose Reporting", path: "/parent/tablet-dose-reporting" },
        ],
      },
    ],
  },
  {
    title: "Application Workflows",
    items: [{ label: "Application Workflow", path: "/workflows" }],
  },
  {
    title: "Technical Documentation",
    items: [
      { label: "System Architecture", path: "/architecture" },
      { label: "Authentication & Authorization", path: "/authentication" },
      {
        label: "Database & Migrations",
        path: "/database",
        children: [
          { label: "Database Schema", path: "/database/schema" },
          { label: "Entity Relationships", path: "/database/relationships" },
          { label: "Migrations", path: "/database/migrations" },
        ],
      },
      {
        label: "Backend API Reference",
        path: "/api",
        children: [
          { label: "Authentication APIs", path: "/api/authentication" },
          { label: "School Management APIs", path: "/api/school-management" },
          { label: "Teacher APIs", path: "/api/teacher" },
          { label: "Parent APIs", path: "/api/parent" },
          { label: "Hb & Supplementation APIs", path: "/api/hb-supplementation" },
          { label: "Reporting APIs", path: "/api/reporting" },
        ],
      },
    ],
  },
  {
    title: "Project Information",
    items: [
      { label: "Deployment", path: "/deployment" },
      { label: "Testing & Troubleshooting", path: "/testing" },
    ],
  },
];
