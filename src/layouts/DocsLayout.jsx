import Navbar from "../components/Navbar.jsx";
import Sidebar from "../components/Sidebar.jsx";

export default function DocsLayout({ children }) {
  return (
    <div className="min-h-screen bg-[#fcf9f4] text-[#1c1c19]">
      <Navbar />

      <div className="flex min-h-[calc(100vh-68px)] w-full">
        <aside className="grain-surface hidden w-[260px] shrink-0 self-start border-r border-[#d5c2c7] bg-[#fcf9f4] lg:sticky lg:top-[68px] lg:block lg:h-[calc(100vh-68px)]">
          <Sidebar />
        </aside>

        <main className="min-w-0 flex-1 px-5 py-10 sm:px-8 sm:py-12 lg:px-12 xl:px-16">
          <div className="mx-auto w-full max-w-[1200px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
