import { useState } from "react";
import "./ExpressDashboardManager.css";

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string) ?? "http://localhost:3001";
const ACCOUNT_ID = import.meta.env.VITE_STRIPE_ACCOUNT_ID as string;

export default function ExpressDashboardManager() {
  const [loading, setLoading] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate() {
    setLoading(true);
    setError(null);
    setUrl(null);

    try {
      const res = await fetch(`${SERVER_URL}/admin/express-dashboard-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: ACCOUNT_ID }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setUrl(data.url as string);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate link");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="edm-panel">
      <h2 className="edm-title">Express Dashboard</h2>
      <p className="edm-desc">
        Generate a time-limited login link that opens the Stripe Express Dashboard for the connected
        account. The link expires after a few minutes and can only be used once.
      </p>

      <div className="edm-account">
        <span className="edm-account-label">Account</span>
        <code className="edm-account-id">{ACCOUNT_ID || "—"}</code>
      </div>

      {!ACCOUNT_ID && (
        <div className="edm-error">
          Set <code>VITE_STRIPE_ACCOUNT_ID</code> in <code>client/.env</code> to use this panel.
        </div>
      )}

      {error && <div className="edm-error">{error}</div>}

      {url && (
        <div className="edm-result">
          <p className="edm-result-label">Dashboard link ready</p>
          <div className="edm-url-row">
            <input className="edm-url-input" readOnly value={url} />
            <a className="edm-btn edm-btn--open" href={url} target="_blank" rel="noreferrer">
              Open
            </a>
          </div>
          <p className="edm-result-hint">This link expires in a few minutes and can only be used once.</p>
        </div>
      )}

      <button
        className="edm-btn edm-btn--primary"
        onClick={handleGenerate}
        disabled={loading || !ACCOUNT_ID}
      >
        {loading ? "Generating…" : url ? "Regenerate Link" : "Generate Dashboard Link"}
      </button>
    </div>
  );
}
