import { useState } from "react";
import { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ROUTES, SECTIONS } from "../routes";
import "./Layout.css";

interface LayoutProps {
  children: ReactNode;
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation();
  const current = ROUTES.find((r) => r.path === location.pathname);

  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(SECTIONS)
  );

  function toggleSection(section: string) {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      next.has(section) ? next.delete(section) : next.add(section);
      return next;
    });
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <span className="sidebar-logo">⚡</span>
          <span className="sidebar-title">Stripe POC</span>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/" className={({ isActive }) => `nav-home ${isActive ? "active" : ""}`}>
            Home
          </NavLink>

          {SECTIONS.map((section) => {
            const sectionRoutes = ROUTES.filter((r) => r.section === section);
            const categories = [...new Set(sectionRoutes.map((r) => r.category))];
            const isExpanded = expandedSections.has(section);
            const isAdmin = section === "Admin Actions";

            return (
              <div key={section} className={`nav-section ${isAdmin ? "nav-section--admin" : ""}`}>
                {isAdmin && <div className="nav-admin-separator" />}
                <button
                  className={`nav-section-header ${isExpanded ? "expanded" : ""} ${isAdmin ? "nav-section-header--admin" : ""}`}
                  onClick={() => toggleSection(section)}
                >
                  <span>{section}</span>
                  <svg
                    className="nav-section-chevron"
                    width="12"
                    height="12"
                    viewBox="0 0 12 12"
                    fill="none"
                  >
                    <path d="M2 4l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>

                {isExpanded && (
                  <div className="nav-section-body">
                    {categories.length === 0 ? (
                      <span className="nav-empty">No items yet</span>
                    ) : (
                      categories.map((cat) => (
                        <div key={cat} className="nav-category">
                          <span className="nav-category-label">{cat}</span>
                          {sectionRoutes
                            .filter((r) => r.category === cat)
                            .map((route) => (
                              <NavLink
                                key={route.path}
                                to={route.path}
                                className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
                              >
                                {route.label}
                              </NavLink>
                            ))}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <main className="main-content">
        {current && (
          <div className="page-header">
            <h1 className="page-title">{current.label}</h1>
            <p className="page-description">{current.description}</p>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
