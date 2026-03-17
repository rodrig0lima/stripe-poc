import { Link } from "react-router-dom";
import { ROUTES } from "../routes";
import "./Home.css";

const categories = [...new Set(ROUTES.map((r) => r.category))];

export default function Home() {
  return (
    <div className="home">
      <div className="home-hero">
        <h1 className="home-title">Stripe Embedded Components POC</h1>
        <p className="home-subtitle">
          Explore Stripe's Connect embedded components. Each route renders a different component
          inside a <code>ConnectComponentsProvider</code>.
        </p>
        <a
          href="https://docs.stripe.com/connect/get-started-connect-embedded-components"
          target="_blank"
          rel="noopener noreferrer"
          className="home-docs-link"
        >
          Stripe Docs →
        </a>
      </div>

      {categories.map((cat) => (
        <section key={cat} className="home-section">
          <h2 className="home-category">{cat}</h2>
          <div className="home-grid">
            {ROUTES.filter((r) => r.category === cat).map((route) => (
              <Link key={route.path} to={route.path} className="component-card">
                <span className="component-card-label">{route.label}</span>
                <span className="component-card-desc">{route.description}</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
