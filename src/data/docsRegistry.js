import authenticationMarkdown from "../content/01-authentication-and-role-selection.md?raw";
import featuresAndRolesMarkdown from "../content/features-and-roles.md?raw";
import installationLinuxMarkdown from "../content/installation-linux.md?raw";
import installationMarkdown from "../content/installation.md?raw";
import installationWindowsMarkdown from "../content/installation-windows.md?raw";
import schoolAdminMarkdown from "../content/02-school-admin-portal.md?raw";
import teacherMarkdown from "../content/03-teacher-portal.md?raw";
import parentMarkdown from "../content/04-parent-portal.md?raw";
import workflowsMarkdown from "../content/05-cross-role-end-to-end-workflows.md?raw";
import databaseMarkdown from "../content/06-database-and-migrations.md?raw";
import apiMarkdown from "../content/07-full-backend-api-reference.md?raw";
import architectureMarkdown from "../content/08-architecture-local-setup-and-deployment.md?raw";
import testingMarkdown from "../content/09-testing-troubleshooting-and-maintenance.md?raw";

export const docsRegistry = {
  "/features-and-roles": featuresAndRolesMarkdown,
  "/installation": installationMarkdown,
  "/installation/windows": installationWindowsMarkdown,
  "/installation/linux": installationLinuxMarkdown,
  "/authentication": authenticationMarkdown,
  "/school-admin": schoolAdminMarkdown,
  "/teacher": teacherMarkdown,
  "/parent": parentMarkdown,
  "/workflows/school-setup": workflowsMarkdown,
  "/database": databaseMarkdown,
  "/api": apiMarkdown,
  "/architecture": architectureMarkdown,
  "/testing": testingMarkdown,
};
