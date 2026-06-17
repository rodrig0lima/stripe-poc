import { useState, useEffect } from "react";
import "./PayoutScheduleManager.css";

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string) ?? "http://localhost:3001";
const ACCOUNT_ID = import.meta.env.VITE_STRIPE_ACCOUNT_ID as string;

type Interval = "manual" | "daily" | "weekly" | "monthly";

const WEEKDAYS = [
  { value: "monday", label: "Monday" },
  { value: "tuesday", label: "Tuesday" },
  { value: "wednesday", label: "Wednesday" },
  { value: "thursday", label: "Thursday" },
  { value: "friday", label: "Friday" },
  { value: "saturday", label: "Saturday" },
  { value: "sunday", label: "Sunday" },
];

interface Schedule {
  interval: Interval;
  delay_days: number;
  weekly_anchor?: string;
  monthly_anchor?: number;
}

interface ScheduleState {
  interval: Interval;
  delay_days: number | "";
  weekly_anchor: string;
  monthly_anchor: number | "";
  debit_negative_balances: boolean;
}

interface PayoutResult {
  id: string;
  amount: number;
  currency: string;
  status: string;
  arrival_date: number;
  description: string | null;
  method: string;
}

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

function formatDate(unix: number) {
  return new Date(unix * 1000).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function StatusBadge({ status }: { status: string }) {
  const cls =
    status === "paid"
      ? "psm-badge psm-badge--paid"
      : status === "pending"
      ? "psm-badge psm-badge--pending"
      : status === "in_transit"
      ? "psm-badge psm-badge--transit"
      : status === "failed" || status === "canceled"
      ? "psm-badge psm-badge--failed"
      : "psm-badge psm-badge--pending";
  return <span className={cls}>{status.replace(/_/g, " ")}</span>;
}

const DEFAULT_STATE: ScheduleState = {
  interval: "daily",
  delay_days: 2,
  weekly_anchor: "friday",
  monthly_anchor: 1,
  debit_negative_balances: false,
};

export default function PayoutScheduleManager() {
  // ── Schedule panel ───────────────────────────────────────────────────────
  const [form, setForm] = useState<ScheduleState>(DEFAULT_STATE);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedSchedule, setSavedSchedule] = useState<Schedule | null>(null);

  useEffect(() => {
    if (!ACCOUNT_ID) {
      setLoadError("VITE_STRIPE_ACCOUNT_ID is not configured.");
      setLoadingSchedule(false);
      return;
    }
    fetch(`${SERVER_URL}/admin/payout-schedule?account=${ACCOUNT_ID}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        const s: Schedule | null = data.schedule;
        if (s) {
          setForm({
            interval: s.interval,
            delay_days: s.delay_days ?? "",
            weekly_anchor: s.weekly_anchor ?? "friday",
            monthly_anchor: s.monthly_anchor ?? 1,
            debit_negative_balances: data.debit_negative_balances ?? false,
          });
        }
      })
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Failed to load schedule"))
      .finally(() => setLoadingSchedule(false));
  }, []);

  function setField<K extends keyof ScheduleState>(key: K, value: ScheduleState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSavedSchedule(null);

    try {
      const body: Record<string, unknown> = {
        account: ACCOUNT_ID,
        interval: form.interval,
        debit_negative_balances: form.debit_negative_balances,
      };
      if (form.interval !== "manual" && form.delay_days !== "") {
        body.delay_days = form.delay_days;
      }
      if (form.interval === "weekly") body.weekly_anchor = form.weekly_anchor;
      if (form.interval === "monthly" && form.monthly_anchor !== "") {
        body.monthly_anchor = form.monthly_anchor;
      }

      const res = await fetch(`${SERVER_URL}/admin/payout-schedule`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setSavedSchedule(data.schedule as Schedule);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to update schedule");
    } finally {
      setSaving(false);
    }
  }

  // ── Manual payout panel ──────────────────────────────────────────────────
  const [payoutAmount, setPayoutAmount] = useState("100.00");
  const [payoutCurrency, setPayoutCurrency] = useState("usd");
  const [payoutDescription, setPayoutDescription] = useState("");
  const [paying, setPaying] = useState(false);
  const [payoutResult, setPayoutResult] = useState<PayoutResult | null>(null);
  const [payoutError, setPayoutError] = useState<string | null>(null);

  async function handleManualPayout(e: React.FormEvent) {
    e.preventDefault();
    setPaying(true);
    setPayoutError(null);
    setPayoutResult(null);

    try {
      const res = await fetch(`${SERVER_URL}/admin/manual-payout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: ACCOUNT_ID,
          amount: parseFloat(payoutAmount),
          currency: payoutCurrency,
          description: payoutDescription || undefined,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setPayoutResult(data.payout as PayoutResult);
    } catch (err) {
      setPayoutError(err instanceof Error ? err.message : "Payout failed");
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="psm-grid">
      {/* ── Panel 1: Schedule ─────────────────────────────────────────────── */}
      <div className="psm-panel">
        <h2 className="psm-panel-title">Payout Schedule</h2>
        <p className="psm-panel-desc">
          Configure when automatic payouts are sent to the connected account's bank.
          Changes take effect on the next scheduled payout.
        </p>

        {!ACCOUNT_ID && (
          <div className="psm-error">
            Set <code>VITE_STRIPE_ACCOUNT_ID</code> in <code>client/.env</code> to use this panel.
          </div>
        )}

        {loadingSchedule && <div className="psm-loading">Loading current schedule…</div>}
        {loadError && <div className="psm-error">{loadError}</div>}

        {!loadingSchedule && !loadError && ACCOUNT_ID && (
          <form onSubmit={handleSave} className="psm-form">
            {/* Interval */}
            <div className="psm-field">
              <label className="psm-label">Interval</label>
              <div className="psm-interval-group">
                {(["manual", "daily", "weekly", "monthly"] as Interval[]).map((iv) => (
                  <label
                    key={iv}
                    className={`psm-interval-btn${form.interval === iv ? " psm-interval-btn--active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="interval"
                      value={iv}
                      checked={form.interval === iv}
                      onChange={() => setField("interval", iv)}
                    />
                    <span className="psm-interval-label">{iv.charAt(0).toUpperCase() + iv.slice(1)}</span>
                    <span className="psm-interval-hint">
                      {iv === "manual" && "Payouts triggered via API only"}
                      {iv === "daily" && "Every business day"}
                      {iv === "weekly" && "Once a week on anchor day"}
                      {iv === "monthly" && "Once a month on anchor date"}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Delay days — hidden for manual */}
            {form.interval !== "manual" && (
              <div className="psm-field psm-field--half">
                <label htmlFor="delay_days" className="psm-label">
                  Delay Days
                  <span className="psm-label-hint">days after charge before funds available</span>
                </label>
                <input
                  id="delay_days"
                  type="number"
                  min="0"
                  max="90"
                  step="1"
                  value={form.delay_days}
                  onChange={(e) =>
                    setField("delay_days", e.target.value === "" ? "" : parseInt(e.target.value, 10))
                  }
                  placeholder="Account default"
                  className="psm-input"
                />
              </div>
            )}

            {/* Weekly anchor */}
            {form.interval === "weekly" && (
              <div className="psm-field psm-field--half">
                <label htmlFor="weekly_anchor" className="psm-label">Payout Day</label>
                <select
                  id="weekly_anchor"
                  value={form.weekly_anchor}
                  onChange={(e) => setField("weekly_anchor", e.target.value)}
                  className="psm-select"
                >
                  {WEEKDAYS.map((d) => (
                    <option key={d.value} value={d.value}>{d.label}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Monthly anchor */}
            {form.interval === "monthly" && (
              <div className="psm-field psm-field--half">
                <label htmlFor="monthly_anchor" className="psm-label">
                  Payout Date
                  <span className="psm-label-hint">day of month (1–31); 29–31 falls on last day of short months</span>
                </label>
                <input
                  id="monthly_anchor"
                  type="number"
                  min="1"
                  max="31"
                  step="1"
                  value={form.monthly_anchor}
                  onChange={(e) =>
                    setField("monthly_anchor", e.target.value === "" ? "" : parseInt(e.target.value, 10))
                  }
                  className="psm-input"
                />
              </div>
            )}

            {/* Debit negative balances */}
            <div className="psm-field">
              <label className="psm-toggle-label">
                <div className="psm-toggle-wrap">
                  <input
                    type="checkbox"
                    checked={form.debit_negative_balances}
                    onChange={(e) => setField("debit_negative_balances", e.target.checked)}
                  />
                  <span className="psm-toggle-track" />
                </div>
                <div className="psm-toggle-text">
                  <span className="psm-toggle-title">Debit Negative Balances</span>
                  <span className="psm-toggle-hint">
                    Allow Stripe to debit the connected account's bank account when the balance goes negative.
                  </span>
                </div>
              </label>
            </div>

            {saveError && <div className="psm-error">{saveError}</div>}

            {savedSchedule && (
              <div className="psm-result">
                <p className="psm-result-title">Schedule Updated</p>
                <div className="psm-result-row">
                  <span>Interval</span>
                  <strong>{savedSchedule.interval}</strong>
                </div>
                {savedSchedule.interval !== "manual" && (
                  <div className="psm-result-row">
                    <span>Delay Days</span>
                    <strong>{savedSchedule.delay_days}</strong>
                  </div>
                )}
                {savedSchedule.weekly_anchor && (
                  <div className="psm-result-row">
                    <span>Payout Day</span>
                    <strong className="psm-capitalize">{savedSchedule.weekly_anchor}</strong>
                  </div>
                )}
                {savedSchedule.monthly_anchor != null && (
                  <div className="psm-result-row">
                    <span>Payout Date</span>
                    <strong>Day {savedSchedule.monthly_anchor}</strong>
                  </div>
                )}
              </div>
            )}

            <button type="submit" disabled={saving} className="psm-btn psm-btn--primary">
              {saving ? "Saving…" : "Save Schedule"}
            </button>
          </form>
        )}
      </div>

      {/* ── Panel 2: Manual Payout ────────────────────────────────────────── */}
      <div className="psm-panel">
        <h2 className="psm-panel-title">Manual Payout</h2>
        <p className="psm-panel-desc">
          Trigger an on-demand payout from the connected account's Stripe balance to their bank.
          The account's payout interval must be set to <strong>Manual</strong>, or the payout will be rejected by Stripe.
        </p>

        {form.interval !== "manual" && !loadingSchedule && (
          <div className="psm-notice">
            Current interval is <strong>{form.interval}</strong>. Set it to{" "}
            <strong>Manual</strong> in the schedule panel before triggering a manual payout.
          </div>
        )}

        <form onSubmit={handleManualPayout} className="psm-form">
          <div className="psm-field-row">
            <div className="psm-field">
              <label htmlFor="payoutAmount" className="psm-label">Amount</label>
              <input
                id="payoutAmount"
                type="number"
                min="0.01"
                step="0.01"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                className="psm-input"
                required
              />
            </div>
            <div className="psm-field psm-field--narrow">
              <label htmlFor="payoutCurrency" className="psm-label">Currency</label>
              <select
                id="payoutCurrency"
                value={payoutCurrency}
                onChange={(e) => setPayoutCurrency(e.target.value)}
                className="psm-select"
              >
                <option value="usd">USD</option>
                <option value="eur">EUR</option>
                <option value="gbp">GBP</option>
                <option value="cad">CAD</option>
                <option value="aud">AUD</option>
              </select>
            </div>
          </div>

          <div className="psm-field">
            <label htmlFor="payoutDescription" className="psm-label">Description (optional)</label>
            <input
              id="payoutDescription"
              type="text"
              value={payoutDescription}
              onChange={(e) => setPayoutDescription(e.target.value)}
              placeholder="e.g. Weekly settlement"
              className="psm-input"
            />
          </div>

          {payoutError && <div className="psm-error">{payoutError}</div>}

          {payoutResult && (
            <div className="psm-result">
              <p className="psm-result-title">Payout Created</p>
              <div className="psm-result-row">
                <span>ID</span>
                <code>{payoutResult.id}</code>
              </div>
              <div className="psm-result-row">
                <span>Amount</span>
                <strong>{formatCurrency(payoutResult.amount, payoutResult.currency)}</strong>
              </div>
              <div className="psm-result-row">
                <span>Status</span>
                <StatusBadge status={payoutResult.status} />
              </div>
              <div className="psm-result-row">
                <span>Method</span>
                <span className="psm-capitalize">{payoutResult.method}</span>
              </div>
              <div className="psm-result-row">
                <span>Est. Arrival</span>
                <span>{formatDate(payoutResult.arrival_date)}</span>
              </div>
              {payoutResult.description && (
                <div className="psm-result-row">
                  <span>Description</span>
                  <span>{payoutResult.description}</span>
                </div>
              )}
            </div>
          )}

          <button type="submit" disabled={paying} className="psm-btn psm-btn--primary">
            {paying ? "Creating Payout…" : "Create Payout"}
          </button>
        </form>
      </div>
    </div>
  );
}
