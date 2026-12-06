import { docsRegistry } from "../data/docsRegistry.js";

const markdownRouteByFilename = Object.freeze({
  "01-authentication-and-role-selection.md": "/authentication",
  "installation.md": "/installation",
  "installation-linux.md": "/installation/linux",
  "installation-windows.md": "/installation/windows",
  "02-school-admin-portal.md": "/school-admin",
  "school-admin-portal-guide.md": "/school-admin",
  "school-admin-account-and-school-profile.md": "/school-admin/account-and-school-profile",
  "school-admin-teacher-management.md": "/school-admin/teacher-management",
  "school-admin-classroom-management.md": "/school-admin/classroom-management",
  "school-admin-student-management.md": "/school-admin/student-management",
  "school-admin-parent-management.md": "/school-admin/parent-management",
  "school-admin-tablet-monitoring-and-health-reports.md": "/school-admin/tablet-monitoring-and-health-reports",
  "03-teacher-portal.md": "/teacher",
  "teacher-portal-guide.md": "/teacher",
  "teacher-account-and-dashboard.md": "/teacher/account-and-dashboard",
  "teacher-classrooms-and-students.md": "/teacher/classrooms-and-students",
  "teacher-hb-testing.md": "/teacher/hb-testing",
  "teacher-tablet-courses-and-dose-monitoring.md": "/teacher/tablet-courses-and-dose-monitoring",
  "04-parent-portal.md": "/parent",
  "parent-portal-guide.md": "/parent",
  "parent-login-and-dashboard.md": "/parent/login-and-dashboard",
  "parent-school-invitations-and-child-linking.md": "/parent/school-invitations-and-child-linking",
  "parent-health-records.md": "/parent/health-records",
  "parent-tablet-dose-reporting.md": "/parent/tablet-dose-reporting",
  "05-cross-role-end-to-end-workflows.md": "/workflows",
  "06-database-and-migrations.md": "/database",
  "database-schema.md": "/database/schema",
  "database-entity-relationships.md": "/database/relationships",
  "database-migrations.md": "/database/migrations",
  "07-full-backend-api-reference.md": "/api",
  "api-authentication-apis.md": "/api/authentication",
  "api-school-management-apis.md": "/api/school-management",
  "api-teacher-apis.md": "/api/teacher",
  "api-parent-apis.md": "/api/parent",
  "api-hb-and-supplementation-apis.md": "/api/hb-supplementation",
  "api-reporting-apis.md": "/api/reporting",
  "08-architecture-local-setup-and-deployment.md": "/architecture",
  "09-testing-troubleshooting-and-maintenance.md": "/testing",
});

const knownRoutes = new Set(["/", ...Object.keys(docsRegistry)]);

function isNonDocumentUrl(href) {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href);
}

export function resolveMarkdownLink(href) {
  if (!href || href.startsWith("#") || isNonDocumentUrl(href)) {
    return null;
  }

  try {
    const url = new URL(href, "https://anemia-tracker-docs.local/");
    const pathname = decodeURIComponent(url.pathname).replace(/\/$/, "") || "/";

    if (knownRoutes.has(pathname)) {
      return `${pathname}${url.search}${url.hash}`;
    }

    const filename = pathname.slice(pathname.lastIndexOf("/") + 1);
    const route = markdownRouteByFilename[filename];
    return route ? `${route}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
}

export { markdownRouteByFilename };
