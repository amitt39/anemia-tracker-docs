import { lazy, Suspense, useLayoutEffect, useRef } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import introductionMarkdown from "./content/introduction.md?raw";
import { docsRegistry } from "./data/docsRegistry.js";
import { navigationGroups } from "./data/navigation.js";
import DocsLayout from "./layouts/DocsLayout.jsx";
import DocumentationPage from "./pages/DocumentationPage.jsx";
import PlaceholderPage from "./pages/PlaceholderPage.jsx";
import { getLegacySectionRedirect } from "./utils/legacyDocumentationLinks.js";

const navigationItems = navigationGroups.flatMap((group) => group.items);
const placeholderItems = navigationItems.filter(
  (item) => item.path !== "/" && !docsRegistry[item.path],
);
const documentationPages = Object.fromEntries(
  Object.entries(docsRegistry).map(([path, loadContent]) => [
    path,
    lazy(async () => {
      const content = await loadContent();

      return {
        default: function RouteDocumentationPage() {
          const location = useLocation();
          const legacyTarget = getLegacySectionRedirect(
            location.pathname,
            location.hash,
          );

          return legacyTarget ? (
            <Navigate replace to={legacyTarget} />
          ) : (
            <LoadedDocumentationPage content={content} />
          );
        },
      };
    }),
  ]),
);

function DocumentationLoading() {
  return (
    <div
      aria-live="polite"
      className="min-h-48 text-sm leading-7 text-[#514348]"
      role="status"
    >
      Loading documentation…
    </div>
  );
}

function LoadedDocumentationPage({ content }) {
  const location = useLocation();
  const initialHash = useRef(location.hash);

  useLayoutEffect(() => {
    if (!initialHash.current) {
      return undefined;
    }

    let targetId = initialHash.current.slice(1);
    try {
      targetId = decodeURIComponent(targetId);
    } catch {
      // Keep the raw fragment if it is malformed percent-encoding.
    }

    const frameId = window.requestAnimationFrame(() => {
      document.getElementById(targetId)?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, []);

  return <DocumentationPage content={content} />;
}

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

        {Object.entries(documentationPages).map(([path, Page]) => (
          <Route
            key={path}
            path={path}
            element={
              <Suspense fallback={<DocumentationLoading />}>
                <Page />
              </Suspense>
            }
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
