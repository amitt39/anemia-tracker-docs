export const navigationGroups = [
  {
    title: "Getting Started",
    items: [
      { label: "Introduction", path: "/" },
      { label: "Features & User Roles", path: "/features-and-roles" },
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
      { label: "School Admin Portal", path: "/school-admin" },
      { label: "Teacher Portal", path: "/teacher" },
      { label: "Parent Portal", path: "/parent" },
    ],
  },
  {
    title: "Application Workflows",
    items: [
      { label: "Application Workflow", path: "/workflows" },
    ],
  },
  {
    title: "Technical Documentation",
    items: [
      {
        label: "System Architecture",
        path: "/architecture",
      },
      {
        label: "Authentication & Authorization",
        path: "/authentication",
      },
      { label: "Database & Migrations", path: "/database" },
      { label: "Backend API Reference", path: "/api" },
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
