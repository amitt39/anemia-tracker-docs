const markdownRouteByFilename = Object.freeze({
  "01-authentication-and-role-selection.md": "/authentication",
  "installation.md": "/installation",
  "installation-linux.md": "/installation/linux",
  "installation-windows.md": "/installation/windows",
  "02-school-admin-portal.md": "/school-admin",
  "03-teacher-portal.md": "/teacher",
  "04-parent-portal.md": "/parent",
  "05-cross-role-end-to-end-workflows.md": "/workflows/school-setup",
  "06-database-and-migrations.md": "/database",
  "07-full-backend-api-reference.md": "/api",
  "08-architecture-local-setup-and-deployment.md": "/architecture",
  "09-testing-troubleshooting-and-maintenance.md": "/testing",
});

function isNonDocumentUrl(href) {
  return /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href);
}

export function resolveMarkdownLink(href) {
  if (!href || href.startsWith("#") || isNonDocumentUrl(href)) {
    return null;
  }

  try {
    const url = new URL(href, "https://anemia-tracker-docs.local/");
    const filename = decodeURIComponent(
      url.pathname.slice(url.pathname.lastIndexOf("/") + 1),
    );
    const route = markdownRouteByFilename[filename];

    if (!route) {
      return null;
    }

    return `${route}${url.search}${url.hash}`;
  } catch {
    return null;
  }
}

export { markdownRouteByFilename };
