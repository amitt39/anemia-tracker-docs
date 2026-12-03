import { Link, Navigate, Route, Routes } from "react-router";
import introductionMarkdown from "./content/introduction.md?raw";
import { docsRegistry } from "./data/docsRegistry.js";
import { navigationGroups } from "./data/navigation.js";
import DocsLayout from "./layouts/DocsLayout.jsx";
import DocumentationPage from "./pages/DocumentationPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";

const navigationItems = navigationGroups.flatMap((group) => group.items);
const placeholderItems = navigationItems.filter(
  (item) => item.path !== "/" && !docsRegistry[item.path],
);

function NotFoundPage() {
  return (
    <article>
      <h1 className="text-4xl font-semibold tracking-[-0.03em] text-[#59253e]">
        Page not found
      </h1>
      <p className="mt-4 text-base leading-7 text-[#514348]">
        The documentation page you requested does not exist.
      </p>
      <Link
        className="mt-6 inline-flex font-medium text-[#59253e] underline decoration-[#97425d] underline-offset-4 transition-colors hover:text-[#743b55]"
        to="/"
      >
        Return to Introduction
      </Link>
    </article>
  );
}

function App() {
  return (
    <DocsLayout>
      <Routes>
        <Route
          path="/"
          element={<DocumentationPage content={introductionMarkdown} />}
        />

        <Route
          path="/workflows/school-setup"
          element={<Navigate replace to="/workflows" />}
        />
        <Route
          path="/workflows/parent-onboarding"
          element={<Navigate replace to="/workflows" />}
        />
        <Route
          path="/workflows/hb-testing"
          element={<Navigate replace to="/workflows" />}
        />
        <Route
          path="/workflows/dose-tracking"
          element={<Navigate replace to="/workflows" />}
        />
        <Route
          path="/troubleshooting"
          element={<Navigate replace to="/testing" />}
        />
        <Route
          path="/known-limitations"
          element={<Navigate replace to="/testing" />}
        />

        {Object.entries(docsRegistry).map(([path, content]) => (
          <Route
            key={path}
            path={path}
            element={<DocumentationPage content={content} />}
          />
        ))}

        {placeholderItems.map((item) => (
          <Route
            key={item.path}
            path={item.path}
            element={<PlaceholderPage title={item.label} />}
          />
        ))}

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </DocsLayout>
  );
}

export default App;
