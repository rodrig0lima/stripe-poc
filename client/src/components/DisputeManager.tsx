import { useState } from "react";
import "./DisputeManager.css";

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string) ?? "http://localhost:3001";
const ACCOUNT_ID = import.meta.env.VITE_STRIPE_ACCOUNT_ID as string;

interface DisputeInfo {
  id: string;
  status: string;
  reason: string;
  amount: number;
  currency: string;
  charge?: string;
  created?: number;
}

interface CreatedDispute {
  charge: { id: string; amount: number; currency: string };
  dispute: DisputeInfo | null;
  onBehalfOf: string | null;
}

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "won"
      ? "dm-badge dm-badge--won"
      : status === "lost"
      ? "dm-badge dm-badge--lost"
      : status === "warning_closed" || status === "under_review"
      ? "dm-badge dm-badge--closed"
      : "dm-badge dm-badge--open";
  return <span className={cls}>{status.replace(/_/g, " ")}</span>;
}

export default function DisputeManager() {
  // ── Create test dispute ──────────────────────────────────────────────────
  const [createType, setCreateType] = useState<"fraud" | "inquiry">("fraud");
  const [obo, setObo] = useState(false);
  const [oboAccount, setOboAccount] = useState(ACCOUNT_ID ?? "");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedDispute | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  async function handleCreate() {
    setCreating(true);
    setCreateError(null);
    setCreated(null);
    try {
      const res = await fetch(`${SERVER_URL}/admin/create-test-dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: createType,
          ...(obo && oboAccount ? { onBehalfOf: oboAccount } : {}),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setCreated(data as CreatedDispute);
      // Auto-populate the manage panel with the new dispute ID
      if (data.dispute?.id) {
        setDisputeId(data.dispute.id);
        setLoaded(data.dispute as DisputeInfo);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create dispute");
    } finally {
      setCreating(false);
    }
  }

  // ── Manage dispute ───────────────────────────────────────────────────────
  const [disputeId, setDisputeId] = useState("");
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState<DisputeInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<DisputeInfo | null>(null);
  const [simError, setSimError] = useState<string | null>(null);

  async function handleLoad() {
    if (!disputeId.trim()) return;
    setLoading(true);
    setLoadError(null);
    setLoaded(null);
    setSimResult(null);
    setSimError(null);
    try {
      const res = await fetch(`${SERVER_URL}/admin/dispute/${disputeId.trim()}`);
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setLoaded(data.dispute as DisputeInfo);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Failed to load dispute");
    } finally {
      setLoading(false);
    }
  }

  async function handleSimulate(outcome: "win" | "lose" | "inquiry") {
    if (!disputeId.trim()) return;
    setSimulating(true);
    setSimError(null);
    setSimResult(null);
    try {
      const res = await fetch(`${SERVER_URL}/admin/simulate-dispute-outcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ disputeId: disputeId.trim(), outcome }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setSimResult(data.dispute as DisputeInfo);
      setLoaded(data.dispute as DisputeInfo);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimulating(false);
    }
  }

  const displayDispute = simResult ?? loaded;

  return (
    <div className="dm-grid">
      {/* ── Panel 1: Create ─────────────────────────────────────────────── */}
      <div className="dm-panel">
        <h2 className="dm-panel-title">Create Test Dispute</h2>
        <p className="dm-panel-desc">
          Charges a test card that immediately triggers a dispute. The dispute will appear in the
          Manage panel automatically.
        </p>

        <div className="dm-type-group">
          <label className={`dm-type-btn ${createType === "fraud" ? "dm-type-btn--active" : ""}`}>
            <input
              type="radio"
              name="disputeType"
              value="fraud"
              checked={createType === "fraud"}
              onChange={() => setCreateType("fraud")}
            />
            <div>
              <strong>Fraud Dispute</strong>
              <span>tok_createDispute — cardholder claims unauthorised charge</span>
            </div>
          </label>
          <label className={`dm-type-btn ${createType === "inquiry" ? "dm-type-btn--active" : ""}`}>
            <input
              type="radio"
              name="disputeType"
              value="inquiry"
              checked={createType === "inquiry"}
              onChange={() => setCreateType("inquiry")}
            />
            <div>
              <strong>Inquiry Dispute</strong>
              <span>tok_createDisputeInquiry — bank requests information</span>
            </div>
          </label>
        </div>

        <div className="dm-obo-row">
          <label className="dm-toggle-label">
            <div className="dm-toggle-wrap">
              <input
                type="checkbox"
                checked={obo}
                onChange={(e) => setObo(e.target.checked)}
              />
              <span className="dm-toggle-track" />
            </div>
            <span className="dm-toggle-text">On behalf of connected account</span>
          </label>
          {obo && (
            <input
              className="dm-input dm-input--account"
              type="text"
              placeholder="acct_..."
              value={oboAccount}
              onChange={(e) => setOboAccount(e.target.value)}
            />
          )}
        </div>

        <button
          className="dm-btn dm-btn--danger"
          onClick={handleCreate}
          disabled={creating || (obo && !oboAccount.trim())}
        >
          {creating ? "Creating…" : "Create Test Dispute"}
        </button>

        {createError && <div className="dm-error">{createError}</div>}

        {created && (
          <div className="dm-result">
            <p className="dm-result-title">Dispute Created</p>
            <div className="dm-result-row">
              <span>Charge</span>
              <code>{created.charge.id}</code>
            </div>
            <div className="dm-result-row">
              <span>Amount</span>
              <strong>{formatCurrency(created.charge.amount, created.charge.currency)}</strong>
            </div>
            {created.onBehalfOf && (
              <div className="dm-result-row">
                <span>On behalf of</span>
                <code>{created.onBehalfOf}</code>
              </div>
            )}
            {created.dispute ? (
              <>
                <div className="dm-result-row">
                  <span>Dispute ID</span>
                  <code>{created.dispute.id}</code>
                </div>
                <div className="dm-result-row">
                  <span>Status</span>
                  <StatusBadge status={created.dispute.status} />
                </div>
                <div className="dm-result-row">
                  <span>Reason</span>
                  <span>{created.dispute.reason.replace(/_/g, " ")}</span>
                </div>
              </>
            ) : (
              <p className="dm-result-note">Dispute not yet available — check Manage panel.</p>
            )}
          </div>
        )}
      </div>

      {/* ── Panel 2: Manage ─────────────────────────────────────────────── */}
      <div className="dm-panel">
        <h2 className="dm-panel-title">Manage Dispute</h2>
        <p className="dm-panel-desc">
          Load a dispute by ID to inspect its status, then simulate a win, loss, or inquiry
          resolution.
        </p>

        <div className="dm-load-row">
          <input
            className="dm-input"
            type="text"
            placeholder="dp_…"
            value={disputeId}
            onChange={(e) => setDisputeId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleLoad()}
          />
          <button
            className="dm-btn dm-btn--secondary"
            onClick={handleLoad}
            disabled={loading || !disputeId.trim()}
          >
            {loading ? "Loading…" : "Load"}
          </button>
        </div>

        {loadError && <div className="dm-error">{loadError}</div>}

        {displayDispute && (
          <div className="dm-result">
            <p className="dm-result-title">
              Dispute Details
              {simResult && <span className="dm-result-updated"> — updated</span>}
            </p>
            <div className="dm-result-row">
              <span>ID</span>
              <code>{displayDispute.id}</code>
            </div>
            <div className="dm-result-row">
              <span>Status</span>
              <StatusBadge status={displayDispute.status} />
            </div>
            <div className="dm-result-row">
              <span>Reason</span>
              <span>{displayDispute.reason.replace(/_/g, " ")}</span>
            </div>
            <div className="dm-result-row">
              <span>Amount</span>
              <strong>{formatCurrency(displayDispute.amount, displayDispute.currency)}</strong>
            </div>
            {displayDispute.charge && (
              <div className="dm-result-row">
                <span>Charge</span>
                <code>{displayDispute.charge}</code>
              </div>
            )}
          </div>
        )}

        <div className="dm-outcomes">
          <p className="dm-outcomes-title">Simulate Outcome</p>
          <div className="dm-outcomes-row">
            <button
              className="dm-btn dm-btn--win"
              onClick={() => handleSimulate("win")}
              disabled={simulating || !disputeId.trim()}
              title="Submits winning_evidence"
            >
              {simulating ? "…" : "Win"}
            </button>
            <button
              className="dm-btn dm-btn--lose"
              onClick={() => handleSimulate("lose")}
              disabled={simulating || !disputeId.trim()}
              title="Submits losing_evidence"
            >
              {simulating ? "…" : "Lose"}
            </button>
            <button
              className="dm-btn dm-btn--inquiry"
              onClick={() => handleSimulate("inquiry")}
              disabled={simulating || !disputeId.trim()}
              title="Closes the dispute (inquiry)"
            >
              {simulating ? "…" : "Close Inquiry"}
            </button>
          </div>
          <p className="dm-outcomes-hint">
            Win / Lose submits evidence; Close Inquiry resolves an inquiry-type dispute.
          </p>
        </div>

        {simError && <div className="dm-error">{simError}</div>}
      </div>
    </div>
  );
}
