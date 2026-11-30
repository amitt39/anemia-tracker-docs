import { NavLink } from "react-router";
import { navigationGroups } from "../data/navigation.js";

export default function Sidebar() {
  return (
    <nav
      aria-label="Documentation navigation"
      className="relative z-10 h-full overflow-y-auto px-5 py-8"
    >
      <div className="space-y-8">
        {navigationGroups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#514348]/75">
              {group.title}
            </h2>

            <ul className="space-y-1">
              {group.items.map((item) => (
                <li key={item.path}>
                  <NavLink
                    end={item.path === "/"}
                    to={item.path}
                    className={({ isActive }) =>
                      isActive
                        ? "relative flex min-h-10 items-center rounded-[8px] bg-[#ffd9e1] px-3 pl-4 text-sm font-semibold text-[#59253e] before:absolute before:left-0 before:top-2.5 before:h-5 before:w-[3px] before:rounded-r-[2px] before:bg-[#59253e]"
                        : "flex min-h-10 items-center rounded-[8px] px-3 text-sm text-[#514348] transition-colors duration-200 hover:bg-[#f6f3ee] hover:text-[#59253e]"
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
