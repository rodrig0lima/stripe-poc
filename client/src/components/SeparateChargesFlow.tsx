import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import "./SeparateChargesFlow.css";

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string);
const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string) ?? "http://localhost:3001";
const ACCOUNT_ID = import.meta.env.VITE_STRIPE_ACCOUNT_ID as string;


interface FlowConfig {
  description: string;
  amount: string;
  currency: string;
  transferAmount: string;
}

interface TransferResult {
  transfer: { id: string; amount: number; currency: string; destination: string | Stripe.Account | null };
  charge: { id: string };
  paymentIntent: { id: string; amount: number; currency: string; status: string; description: string | null };
}

// Stripe.Account is not available on the client — use a loose type
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Stripe = any;

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currency.toUpperCase(),
  }).format(amount / 100);
}

// ─── Payment form (must be a child of <Elements>) ─────────────────────────────

interface PaymentFormProps {
  config: FlowConfig;
  paymentIntentId: string;
  transferGroup: string;
  onBack: () => void;
}

function PaymentForm({ config, paymentIntentId, transferGroup, onBack }: PaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;

    setLoading(true);
    setError(null);

    // Encode transfer config in the return_url — Stripe preserves custom params
    // when appending payment_intent, payment_intent_client_secret, redirect_status.
    const returnUrl = new URL(`${window.location.origin}/separate-charges-transfers`);
    returnUrl.searchParams.set("transfer_amount", config.transferAmount);
    returnUrl.searchParams.set("transfer_group", transferGroup);

    const { error: stripeError } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: returnUrl.toString() },
    });

    // Only reached if confirmPayment fails (redirect didn't happen)
    if (stripeError) {
      setError(stripeError.message ?? "Payment failed. Please try again.");
    }
    setLoading(false);
  }

  const amountNum = parseFloat(config.amount);
  const displayAmount = isNaN(amountNum)
    ? config.amount
    : formatCurrency(Math.round(amountNum * 100), config.currency);

  return (
    <div className="scf-payment-container">
      <button className="scf-back-btn" onClick={onBack}>
        ← Back to Configuration
      </button>

      <div className="scf-payment-card">
        <div className="scf-payment-header">
          <div className="scf-payment-header-text">
            <h3 className="scf-payment-title">Complete Payment</h3>
            {config.description && (
              <p className="scf-payment-description">{config.description}</p>
            )}
          </div>
          <span className="scf-payment-amount">{displayAmount}</span>
        </div>

        <form onSubmit={handleSubmit} className="scf-payment-form">
          <PaymentElement />
          {error && <div className="scf-payment-error">{error}</div>}
          <button
            type="submit"
            disabled={loading || !stripe || !elements}
            className="scf-btn scf-btn-primary scf-pay-btn"
          >
            {loading ? "Processing…" : `Pay ${displayAmount}`}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Main flow component ──────────────────────────────────────────────────────

type Step = "config" | "payment" | "transferring" | "success" | "failed";

export default function SeparateChargesFlow() {
  const [searchParams] = useSearchParams();
  const paymentIntentParam = searchParams.get("payment_intent");
  const redirectStatus = searchParams.get("redirect_status");
  const transferAmountParam = searchParams.get("transfer_amount");
  const transferGroupParam = searchParams.get("transfer_group");

  const [step, setStep] = useState<Step>(() =>
    paymentIntentParam ? "transferring" : "config"
  );

  const [config, setConfig] = useState<FlowConfig>({
    description: "Test Payment",
    amount: "50.00",
    currency: "usd",
    transferAmount: "50.00",
  });

  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
  const [transferGroup] = useState(() => `tg_${crypto.randomUUID().slice(0, 8)}`);
  const [result, setResult] = useState<TransferResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [configLoading, setConfigLoading] = useState(false);

  // Guards against React StrictMode's double-invocation of effects
  const transferInitiated = useRef(false);

  // After Stripe redirects back — complete the transfer
  useEffect(() => {
    if (step !== "transferring" || !paymentIntentParam) return;
    if (transferInitiated.current) return;
    transferInitiated.current = true;

    if (redirectStatus && redirectStatus !== "succeeded") {
      setError(`Payment ${redirectStatus}. No transfer was created.`);
      setStep("failed");
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }

    window.history.replaceState({}, "", window.location.pathname);

    const transferAmount = parseFloat(transferAmountParam ?? "");

    if (!transferAmountParam || isNaN(transferAmount) || transferAmount <= 0) {
      setError("Transfer amount missing from redirect. Please try again.");
      setStep("failed");
      return;
    }

    fetch(`${SERVER_URL}/complete-separate-transfer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentIntentId: paymentIntentParam,
        transferAmount,
        destination: ACCOUNT_ID,
        transferGroup: transferGroupParam ?? "",
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setResult(data as TransferResult);
        setStep("success");
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Transfer failed");
        setStep("failed");
      });
  }, [step, paymentIntentParam, redirectStatus, transferAmountParam, transferGroupParam]);

  function setField<K extends keyof FlowConfig>(key: K, value: FlowConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  async function handleCreatePaymentIntent(e: React.FormEvent) {
    e.preventDefault();
    setConfigLoading(true);
    setError(null);

    try {
      const res = await fetch(`${SERVER_URL}/create-payment-intent-separate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(config.amount),
          currency: config.currency,
          description: config.description,
          transferGroup,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setClientSecret(data.clientSecret);
      setPaymentIntentId(data.paymentIntentId);
      setStep("payment");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create payment intent");
    } finally {
      setConfigLoading(false);
    }
  }

  // ── Config step ────────────────────────────────────────────────────────────
  if (step === "config") {
    return (
      <div className="scf-config">
        <div className="scf-config-card">
          <h2 className="scf-config-title">Configure Payment</h2>

          <div className="scf-account-info">
            <div className="scf-account-col">
              <span className="scf-account-label">Transfer Destination</span>
              <code className="scf-account-id">
                {ACCOUNT_ID || "Not configured — set VITE_STRIPE_ACCOUNT_ID"}
              </code>
            </div>
            <div className="scf-account-col">
              <span className="scf-account-label">Transfer Group</span>
              <code className="scf-account-id">{transferGroup}</code>
            </div>
          </div>

          {error && <div className="scf-error">{error}</div>}

          <form onSubmit={handleCreatePaymentIntent} className="scf-form">
            <div className="scf-field">
              <label htmlFor="description">Description</label>
              <input
                id="description"
                type="text"
                value={config.description}
                onChange={(e) => setField("description", e.target.value)}
                placeholder="e.g. Order #1234"
              />
            </div>

            <div className="scf-field-row">
              <div className="scf-field">
                <label htmlFor="amount">Charge Amount</label>
                <input
                  id="amount"
                  type="number"
                  min="0.50"
                  step="0.01"
                  value={config.amount}
                  onChange={(e) => setField("amount", e.target.value)}
                  required
                />
              </div>
              <div className="scf-field">
                <label htmlFor="currency">Currency</label>
                <select
                  id="currency"
                  value={config.currency}
                  onChange={(e) => setField("currency", e.target.value)}
                >
                  <option value="usd">USD</option>
                  <option value="eur">EUR</option>
                  <option value="gbp">GBP</option>
                  <option value="cad">CAD</option>
                  <option value="aud">AUD</option>
                  <option value="brl">BRL</option>
                </select>
              </div>
            </div>

            <div className="scf-field scf-field-half">
              <label htmlFor="transferAmount">
                Transfer Amount
                <span className="scf-field-hint-inline">≤ charge amount</span>
              </label>
              <input
                id="transferAmount"
                type="number"
                min="0.01"
                step="0.01"
                max={config.amount}
                value={config.transferAmount}
                onChange={(e) => setField("transferAmount", e.target.value)}
                required
              />
            </div>

            <div className="scf-flow-diagram">
              <div className="scf-flow-node">Platform</div>
              <div className="scf-flow-arrow">
                <span className="scf-flow-arrow-label">charge</span>
                <svg width="40" height="16" viewBox="0 0 40 16" fill="none">
                  <path d="M0 8h36M30 2l6 6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="scf-flow-node scf-flow-node--stripe">Stripe</div>
              <div className="scf-flow-arrow">
                <span className="scf-flow-arrow-label">transfer</span>
                <svg width="40" height="16" viewBox="0 0 40 16" fill="none">
                  <path d="M0 8h36M30 2l6 6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="scf-flow-node">Connected Account</div>
            </div>

            <button
              type="submit"
              disabled={configLoading}
              className="scf-btn scf-btn-primary scf-submit"
            >
              {configLoading ? "Creating Payment Intent…" : "Create Payment Intent →"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // ── Payment step ───────────────────────────────────────────────────────────
  if (step === "payment" && clientSecret && paymentIntentId) {
    return (
      <Elements stripe={stripePromise} options={{ clientSecret, appearance: { theme: "stripe" } }}>
        <PaymentForm
          config={config}
          paymentIntentId={paymentIntentId}
          transferGroup={transferGroup}
          onBack={() => {
            setStep("config");
            setClientSecret(null);
            setPaymentIntentId(null);
          }}
        />
      </Elements>
    );
  }

  // ── Transferring step ──────────────────────────────────────────────────────
  if (step === "transferring") {
    return (
      <div className="scf-status">
        <div className="scf-spinner" />
        <p className="scf-status-text">Payment received — creating transfer…</p>
      </div>
    );
  }

  // ── Failed step ────────────────────────────────────────────────────────────
  if (step === "failed") {
    return (
      <div className="scf-status scf-status--failed">
        <div className="scf-status-icon scf-status-icon--failed">✕</div>
        <h2 className="scf-status-title">Something went wrong</h2>
        <p className="scf-status-message">{error}</p>
        <button className="scf-btn scf-btn-primary" onClick={() => { setStep("config"); setError(null); }}>
          Start Over
        </button>
      </div>
    );
  }

  // ── Success step ───────────────────────────────────────────────────────────
  if (step === "success" && result) {
    const { paymentIntent: pi, transfer, charge } = result;
    const destId = typeof transfer.destination === "string"
      ? transfer.destination
      : ACCOUNT_ID;

    return (
      <div className="scf-success">
        <div className="scf-success-icon">✓</div>
        <h2 className="scf-success-title">Payment &amp; Transfer Complete</h2>

        <div className="scf-result-grid">
          <div className="scf-result-card">
            <p className="scf-result-card-title">Payment</p>
            <div className="scf-result-row">
              <span>Amount charged</span>
              <strong>{formatCurrency(pi.amount, pi.currency)}</strong>
            </div>
            {pi.description && (
              <div className="scf-result-row">
                <span>Description</span>
                <span>{pi.description}</span>
              </div>
            )}
            <div className="scf-result-row">
              <span>PaymentIntent</span>
              <code>{pi.id}</code>
            </div>
            <div className="scf-result-row">
              <span>Charge</span>
              <code>{charge.id}</code>
            </div>
          </div>

          <div className="scf-result-card">
            <p className="scf-result-card-title">Transfer</p>
            <div className="scf-result-row">
              <span>Amount transferred</span>
              <strong>{formatCurrency(transfer.amount, transfer.currency)}</strong>
            </div>
            <div className="scf-result-row">
              <span>Destination</span>
              <code>{destId}</code>
            </div>
            <div className="scf-result-row">
              <span>Transfer ID</span>
              <code>{transfer.id}</code>
            </div>
          </div>
        </div>

        <button
          className="scf-btn scf-btn-secondary"
          onClick={() => { setStep("config"); setResult(null); setError(null); }}
        >
          New Payment
        </button>
      </div>
    );
  }

  return null;
}
