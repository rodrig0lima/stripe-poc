import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { loadStripe } from "@stripe/stripe-js";
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import "./EmbeddedCheckoutFlow.css";

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string);
const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string) ?? "http://localhost:3001";
const ACCOUNT_ID = import.meta.env.VITE_STRIPE_ACCOUNT_ID as string;

interface SessionCustomField {
  key: string;
  label: { custom: string | null; type: string };
  type: "text" | "numeric" | "dropdown";
  text?: { value: string | null };
  numeric?: { value: string | null };
  dropdown?: { value: string | null };
}

interface SessionData {
  id: string;
  status: string | null;
  amount_total: number | null;
  currency: string | null;
  customer_details: { email: string | null; name: string | null } | null;
  custom_fields: SessionCustomField[];
}

interface BrandingConfig {
  displayName: string;
  fontFamily: string;
  borderStyle: "pill" | "rounded" | "rectangular" | "";
  backgroundColor: string;
  buttonColor: string;
  iconUrl: string;
  logoUrl: string;
}

interface CustomFieldEntry {
  id: string;
  key: string;
  label: string;
  type: "text" | "numeric" | "dropdown";
  dropdownOptions: string;
}

interface InvoiceCustomField {
  id: string;
  name: string;
  value: string;
}

interface InvoiceMetadataEntry {
  id: string;
  key: string;
  value: string;
}

interface InvoiceConfig {
  enabled: boolean;
  description: string;
  footer: string;
  customFields: InvoiceCustomField[];
  accountTaxIds: string;
  issuerType: "" | "self" | "account";
  issuerAccount: string;
  metadata: InvoiceMetadataEntry[];
  amountTaxDisplay: "" | "exclude_tax" | "include_inclusive_tax";
  renderingTemplate: string;
}

interface CheckoutConfig {
  // Product
  productName: string;
  amount: string;
  currency: string;
  mode: "payment" | "subscription";
  billingInterval: "day" | "week" | "month" | "year";
  // Customer
  billingAddressCollection: "auto" | "required";
  phoneNumberCollection: boolean;
  taxIdCollection: boolean;
  // Payment Methods
  paymentMethodTypes: string[];
  savedPaymentMethods: "off" | "enabled" | "disabled";
  adaptivePricing: boolean;
  // Promotions
  allowPromotionCodes: boolean;
  couponId: string;
  // Charge type
  onBehalfOf: boolean;
  // Settlement
  delayDays: number | "";
  // Custom Fields
  customFields: CustomFieldEntry[];
  // Invoice Creation
  invoice: InvoiceConfig;
  // Custom Text
  customTextSubmit: string;
  customTextAfterSubmit: string;
  // Appearance
  branding: BrandingConfig;
}

const FONT_FAMILIES = [
  { value: "default", label: "Default" },
  { value: "inter", label: "Inter" },
  { value: "lato", label: "Lato" },
  { value: "open_sans", label: "Open Sans" },
  { value: "roboto", label: "Roboto" },
  { value: "montserrat", label: "Montserrat" },
  { value: "lora", label: "Lora" },
  { value: "pt_sans", label: "PT Sans" },
  { value: "raleway", label: "Raleway" },
  { value: "pt_serif", label: "PT Serif" },
  { value: "noto_sans", label: "Noto Sans" },
  { value: "bitter", label: "Bitter" },
  { value: "pridi", label: "Pridi" },
  { value: "zen_maru_gothic", label: "Zen Maru Gothic" },
  { value: "noto_serif", label: "Noto Serif" },
  { value: "inconsolata", label: "Inconsolata" },
  { value: "ubuntu_mono", label: "Ubuntu Mono" },
  { value: "source_sans_pro", label: "Source Sans Pro" },
  { value: "titillium_web", label: "Titillium Web" },
  { value: "be_vietnam_pro", label: "Be Vietnam Pro" },
  { value: "chakra_petch", label: "Chakra Petch" },
  { value: "hahmlet", label: "Hahmlet" },
  { value: "m_plus_1_code", label: "M PLUS 1 Code" },
  { value: "noto_sans_jp", label: "Noto Sans JP" },
  { value: "nunito", label: "Nunito" },
];

const BORDER_STYLES: { value: BrandingConfig["borderStyle"]; label: string; radius: string }[] = [
  { value: "", label: "Default", radius: "6px" },
  { value: "pill", label: "Pill", radius: "999px" },
  { value: "rounded", label: "Rounded", radius: "8px" },
  { value: "rectangular", label: "Rectangular", radius: "0px" },
];

const PAYMENT_METHODS = [
  { value: "card", label: "Card" },
  { value: "link", label: "Link" },
  { value: "us_bank_account", label: "US Bank Account" },
  { value: "sepa_debit", label: "SEPA Debit" },
  { value: "klarna", label: "Klarna" },
  { value: "afterpay_clearpay", label: "Afterpay" },
  { value: "affirm", label: "Affirm" },
  { value: "cashapp", label: "Cash App Pay" },
];

const DEFAULT_CONFIG: CheckoutConfig = {
  productName: "Test Product",
  amount: "20.00",
  currency: "usd",
  mode: "payment",
  billingInterval: "month",
  billingAddressCollection: "auto",
  phoneNumberCollection: false,
  taxIdCollection: false,
  paymentMethodTypes: [],
  savedPaymentMethods: "off",
  adaptivePricing: false,
  allowPromotionCodes: false,
  couponId: "",
  onBehalfOf: false,
  delayDays: "",
  customFields: [],
  invoice: {
    enabled: false,
    description: "",
    footer: "",
    customFields: [],
    accountTaxIds: "",
    issuerType: "",
    issuerAccount: "",
    metadata: [],
    amountTaxDisplay: "",
    renderingTemplate: "",
  },
  customTextSubmit: "",
  customTextAfterSubmit: "",
  branding: {
    displayName: "",
    fontFamily: "default",
    borderStyle: "",
    backgroundColor: "",
    buttonColor: "",
    iconUrl: "",
    logoUrl: "",
  },
};

export default function EmbeddedCheckoutFlow() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get("session_id");

  const [step, setStep] = useState<"config" | "checkout">("config");
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [config, setConfig] = useState<CheckoutConfig>(DEFAULT_CONFIG);
  const [openSections, setOpenSections] = useState<Set<string>>(new Set(["product"]));
  const [sessionData, setSessionData] = useState<SessionData | null>(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionFetchError, setSessionFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    setSessionLoading(true);
    fetch(`${SERVER_URL}/checkout-session/${sessionId}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) throw new Error(data.error);
        setSessionData(data.session as SessionData);
      })
      .catch((err) => setSessionFetchError(err instanceof Error ? err.message : "Failed to load session"))
      .finally(() => setSessionLoading(false));
  }, [sessionId]);

  function set<K extends keyof CheckoutConfig>(key: K, value: CheckoutConfig[K]) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function toggleSection(id: string) {
    setOpenSections((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function togglePaymentMethod(method: string) {
    const current = config.paymentMethodTypes;
    set(
      "paymentMethodTypes",
      current.includes(method) ? current.filter((m) => m !== method) : [...current, method]
    );
  }

  function addCustomField() {
    if (config.customFields.length >= 3) return;
    set("customFields", [
      ...config.customFields,
      { id: crypto.randomUUID(), key: "", label: "", type: "text", dropdownOptions: "" },
    ]);
  }

  function removeCustomField(id: string) {
    set("customFields", config.customFields.filter((f) => f.id !== id));
  }

  function updateBranding<K extends keyof BrandingConfig>(key: K, value: BrandingConfig[K]) {
    setConfig((prev) => ({ ...prev, branding: { ...prev.branding, [key]: value } }));
  }

  function updateInvoice<K extends keyof InvoiceConfig>(key: K, value: InvoiceConfig[K]) {
    setConfig((prev) => ({ ...prev, invoice: { ...prev.invoice, [key]: value } }));
  }

  function addInvoiceCustomField() {
    if (config.invoice.customFields.length >= 4) return;
    updateInvoice("customFields", [
      ...config.invoice.customFields,
      { id: crypto.randomUUID(), name: "", value: "" },
    ]);
  }

  function removeInvoiceCustomField(id: string) {
    updateInvoice("customFields", config.invoice.customFields.filter((f) => f.id !== id));
  }

  function updateInvoiceCustomField(id: string, updates: Partial<InvoiceCustomField>) {
    updateInvoice(
      "customFields",
      config.invoice.customFields.map((f) => (f.id === id ? { ...f, ...updates } : f))
    );
  }

  function addInvoiceMetadata() {
    updateInvoice("metadata", [
      ...config.invoice.metadata,
      { id: crypto.randomUUID(), key: "", value: "" },
    ]);
  }

  function removeInvoiceMetadata(id: string) {
    updateInvoice("metadata", config.invoice.metadata.filter((m) => m.id !== id));
  }

  function updateInvoiceMetadata(id: string, updates: Partial<InvoiceMetadataEntry>) {
    updateInvoice(
      "metadata",
      config.invoice.metadata.map((m) => (m.id === id ? { ...m, ...updates } : m))
    );
  }

  function updateCustomField(id: string, updates: Partial<CustomFieldEntry>) {
    set(
      "customFields",
      config.customFields.map((f) => (f.id === id ? { ...f, ...updates } : f))
    );
  }

  // Return URL landing — Stripe redirects here after payment with ?session_id=
  if (sessionId) {
    if (sessionLoading) {
      return <div className="ecf-success-loading">Loading session…</div>;
    }

    const customFields = sessionData?.custom_fields ?? [];
    const amountFormatted =
      sessionData?.amount_total != null && sessionData.currency
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: sessionData.currency.toUpperCase(),
          }).format(sessionData.amount_total / 100)
        : null;

    function getFieldValue(field: SessionCustomField): string {
      if (field.type === "text") return field.text?.value ?? "—";
      if (field.type === "numeric") return field.numeric?.value ?? "—";
      if (field.type === "dropdown") return field.dropdown?.value ?? "—";
      return "—";
    }

    return (
      <div className="ecf-success">
        <div className="ecf-success-icon">✓</div>
        <h2 className="ecf-success-title">Payment Successful</h2>

        {sessionFetchError && (
          <p className="ecf-success-fetch-error">{sessionFetchError}</p>
        )}

        {sessionData && (
          <div className="ecf-success-details">
            <div className="ecf-success-row">
              <span className="ecf-success-row-label">Session</span>
              <code className="ecf-success-row-value">{sessionData.id}</code>
            </div>
            {amountFormatted && (
              <div className="ecf-success-row">
                <span className="ecf-success-row-label">Amount charged</span>
                <span className="ecf-success-row-value ecf-success-amount">{amountFormatted}</span>
              </div>
            )}
            {sessionData.customer_details?.email && (
              <div className="ecf-success-row">
                <span className="ecf-success-row-label">Customer</span>
                <span className="ecf-success-row-value">{sessionData.customer_details.email}</span>
              </div>
            )}

            {customFields.length > 0 && (
              <>
                <div className="ecf-success-divider" />
                <p className="ecf-success-section-title">Custom Fields</p>
                {customFields.map((field) => (
                  <div key={field.key} className="ecf-success-row">
                    <span className="ecf-success-row-label">
                      {field.label.custom ?? field.key}
                    </span>
                    <span className="ecf-success-row-value">{getFieldValue(field)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        <button
          className="ecf-btn ecf-btn-primary"
          onClick={() => window.location.replace(window.location.pathname)}
        >
          Start New Checkout
        </button>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`${SERVER_URL}/create-checkout-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account: ACCOUNT_ID,
          onBehalfOf: config.onBehalfOf,
          ...(config.delayDays !== "" ? { delayDays: config.delayDays } : {}),
          productName: config.productName,
          amount: parseFloat(config.amount),
          currency: config.currency,
          mode: config.mode,
          billingInterval: config.billingInterval,
          billingAddressCollection: config.billingAddressCollection,
          phoneNumberCollection: config.phoneNumberCollection,
          taxIdCollection: config.taxIdCollection,
          paymentMethodTypes: config.paymentMethodTypes,
          savedPaymentMethods: config.savedPaymentMethods,
          adaptivePricing: config.adaptivePricing,
          allowPromotionCodes: config.allowPromotionCodes,
          couponId: config.couponId,
          customFields: config.customFields.map(({ key, label, type, dropdownOptions }) => ({
            key,
            label,
            type,
            dropdownOptions,
          })),
          invoiceCreation: config.invoice.enabled && config.mode !== "subscription" ? {
            enabled: true,
            description: config.invoice.description || undefined,
            footer: config.invoice.footer || undefined,
            customFields: config.invoice.customFields
              .filter((f) => f.name && f.value)
              .map(({ name, value }) => ({ name, value })),
            accountTaxIds: config.invoice.accountTaxIds
              ? config.invoice.accountTaxIds.split(",").map((s) => s.trim()).filter(Boolean)
              : undefined,
            issuerType: config.invoice.issuerType || undefined,
            issuerAccount: config.invoice.issuerAccount || undefined,
            metadata: config.invoice.metadata
              .filter((m) => m.key)
              .map(({ key, value }) => ({ key, value })),
            amountTaxDisplay: config.invoice.amountTaxDisplay || undefined,
            renderingTemplate: config.invoice.renderingTemplate || undefined,
          } : undefined,
          customTextSubmit: config.customTextSubmit,
          customTextAfterSubmit: config.customTextAfterSubmit,
          branding: config.branding,
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setClientSecret(data.clientSecret);
      setStep("checkout");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create checkout session");
    } finally {
      setLoading(false);
    }
  }

  if (step === "checkout" && clientSecret) {
    return (
      <div className="ecf-checkout-container">
        <button
          className="ecf-back-btn"
          onClick={() => {
            setStep("config");
            setClientSecret(null);
          }}
        >
          ← Back to Configuration
        </button>
        <EmbeddedCheckoutProvider stripe={stripePromise} options={{ clientSecret }}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </div>
    );
  }

  const isOpen = (id: string) => openSections.has(id);

  return (
    <div className="ecf-config">
      <div className="ecf-config-card">
        <h2 className="ecf-config-title">Configure Checkout</h2>

        <div className="ecf-account-info">
          <div className="ecf-account-info-row">
            <div className="ecf-account-info-left">
              <span className="ecf-account-label">Destination Account</span>
              <code className="ecf-account-id">
                {ACCOUNT_ID || "Not configured — set VITE_STRIPE_ACCOUNT_ID"}
              </code>
            </div>
            <div className="ecf-account-info-right">
              <div className={`ecf-delay-days-field${config.onBehalfOf ? " ecf-delay-days-disabled" : ""}`}>
                <label htmlFor="delayDays" className="ecf-account-label">
                  delay_days
                  {config.onBehalfOf && <span className="ecf-delay-days-hint"> — n/a with OBO</span>}
                </label>
                <input
                  id="delayDays"
                  type="number"
                  min="0"
                  max="60"
                  step="1"
                  value={config.onBehalfOf ? "" : config.delayDays}
                  onChange={(e) =>
                    set("delayDays", e.target.value === "" ? "" : parseInt(e.target.value, 10))
                  }
                  placeholder="Default"
                  className="ecf-delay-days-input"
                  disabled={config.onBehalfOf}
                />
              </div>
              <label className="ecf-toggle-label ecf-obo-toggle">
                <span className="ecf-toggle-text">
                  <span>on_behalf_of</span>
                  {config.onBehalfOf && <span className="ecf-obo-badge">active</span>}
                </span>
                <div className="ecf-toggle-wrap">
                  <input
                    type="checkbox"
                    checked={config.onBehalfOf}
                    onChange={(e) => set("onBehalfOf", e.target.checked)}
                  />
                  <span className="ecf-toggle-track" />
                </div>
              </label>
            </div>
          </div>
        </div>

        {error && <div className="ecf-error">{error}</div>}

        <form onSubmit={handleSubmit} className="ecf-form">

          {/* ── Product & Pricing ───────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("product")}>
              <span>Product &amp; Pricing</span>
              <svg className={`ecf-chevron ${isOpen("product") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("product") && (
              <div className="ecf-section-body">
                <div className="ecf-field">
                  <label htmlFor="productName">Product Name</label>
                  <input
                    id="productName"
                    type="text"
                    value={config.productName}
                    onChange={(e) => set("productName", e.target.value)}
                    placeholder="e.g. Test Product"
                    required
                  />
                </div>

                <div className="ecf-field-row">
                  <div className="ecf-field">
                    <label htmlFor="amount">Price</label>
                    <input
                      id="amount"
                      type="number"
                      min="0.50"
                      step="0.01"
                      value={config.amount}
                      onChange={(e) => set("amount", e.target.value)}
                      required
                    />
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="currency">Currency</label>
                    <select id="currency" value={config.currency} onChange={(e) => set("currency", e.target.value)}>
                      <option value="usd">USD</option>
                      <option value="eur">EUR</option>
                      <option value="gbp">GBP</option>
                      <option value="cad">CAD</option>
                      <option value="aud">AUD</option>
                      <option value="brl">BRL</option>
                    </select>
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="mode">Mode</label>
                    <select id="mode" value={config.mode} onChange={(e) => set("mode", e.target.value as CheckoutConfig["mode"])}>
                      <option value="payment">Payment</option>
                      <option value="subscription">Subscription</option>
                    </select>
                  </div>
                </div>

                {config.mode === "subscription" && (
                  <div className="ecf-field ecf-field-half">
                    <label htmlFor="billingInterval">Billing Interval</label>
                    <select id="billingInterval" value={config.billingInterval} onChange={(e) => set("billingInterval", e.target.value as CheckoutConfig["billingInterval"])}>
                      <option value="day">Daily</option>
                      <option value="week">Weekly</option>
                      <option value="month">Monthly</option>
                      <option value="year">Yearly</option>
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Customer Information ─────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("customer")}>
              <span>Customer Information</span>
              <svg className={`ecf-chevron ${isOpen("customer") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("customer") && (
              <div className="ecf-section-body">
                <div className="ecf-field ecf-field-half">
                  <label htmlFor="billingAddressCollection">Billing Address Collection</label>
                  <select
                    id="billingAddressCollection"
                    value={config.billingAddressCollection}
                    onChange={(e) => set("billingAddressCollection", e.target.value as CheckoutConfig["billingAddressCollection"])}
                  >
                    <option value="auto">Auto (only when required)</option>
                    <option value="required">Always required</option>
                  </select>
                </div>

                <div className="ecf-toggle-group">
                  <label className="ecf-toggle-label">
                    <span className="ecf-toggle-text">Phone Number Collection</span>
                    <div className="ecf-toggle-wrap">
                      <input
                        type="checkbox"
                        checked={config.phoneNumberCollection}
                        onChange={(e) => set("phoneNumberCollection", e.target.checked)}
                      />
                      <span className="ecf-toggle-track" />
                    </div>
                  </label>

                  <label className="ecf-toggle-label">
                    <span className="ecf-toggle-text">Tax ID Collection</span>
                    <div className="ecf-toggle-wrap">
                      <input
                        type="checkbox"
                        checked={config.taxIdCollection}
                        onChange={(e) => set("taxIdCollection", e.target.checked)}
                      />
                      <span className="ecf-toggle-track" />
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* ── Payment Methods ──────────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("methods")}>
              <span>Payment Methods</span>
              <svg className={`ecf-chevron ${isOpen("methods") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("methods") && (
              <div className="ecf-section-body">
                <div className="ecf-field-hint">
                  Select specific payment methods, or leave all unchecked to let Stripe auto-detect.
                </div>
                <div className="ecf-checkbox-grid">
                  {PAYMENT_METHODS.map((pm) => (
                    <label key={pm.value} className="ecf-checkbox-label">
                      <input
                        type="checkbox"
                        checked={config.paymentMethodTypes.includes(pm.value)}
                        onChange={() => togglePaymentMethod(pm.value)}
                      />
                      <span>{pm.label}</span>
                    </label>
                  ))}
                </div>

                <div className="ecf-field ecf-field-half" style={{ marginTop: 16 }}>
                  <label htmlFor="savedPaymentMethods">Saved Payment Methods</label>
                  <select
                    id="savedPaymentMethods"
                    value={config.savedPaymentMethods}
                    onChange={(e) => set("savedPaymentMethods", e.target.value as CheckoutConfig["savedPaymentMethods"])}
                  >
                    <option value="off">Off</option>
                    <option value="enabled">Enabled (checked by default)</option>
                    <option value="disabled">Disabled (unchecked by default)</option>
                  </select>
                </div>

                <div className="ecf-toggle-group" style={{ marginTop: 14 }}>
                  <label className="ecf-toggle-label">
                    <span className="ecf-toggle-text">Adaptive Pricing</span>
                    <div className="ecf-toggle-wrap">
                      <input
                        type="checkbox"
                        checked={config.adaptivePricing}
                        onChange={(e) => set("adaptivePricing", e.target.checked)}
                      />
                      <span className="ecf-toggle-track" />
                    </div>
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* ── Promotions & Discounts ───────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("promotions")}>
              <span>Promotions &amp; Discounts</span>
              <svg className={`ecf-chevron ${isOpen("promotions") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("promotions") && (
              <div className="ecf-section-body">
                <div className="ecf-toggle-group">
                  <label className="ecf-toggle-label">
                    <span className="ecf-toggle-text">Allow Customer Promotion Codes</span>
                    <div className="ecf-toggle-wrap">
                      <input
                        type="checkbox"
                        checked={config.allowPromotionCodes}
                        onChange={(e) => {
                          set("allowPromotionCodes", e.target.checked);
                          if (e.target.checked) set("couponId", "");
                        }}
                      />
                      <span className="ecf-toggle-track" />
                    </div>
                  </label>
                </div>

                <div className="ecf-field" style={{ marginTop: 14 }}>
                  <label htmlFor="couponId">Apply Coupon ID</label>
                  <input
                    id="couponId"
                    type="text"
                    value={config.couponId}
                    onChange={(e) => set("couponId", e.target.value)}
                    placeholder="e.g. SUMMER20"
                    disabled={config.allowPromotionCodes}
                  />
                  {config.allowPromotionCodes && (
                    <span className="ecf-field-hint">Disabled — mutually exclusive with customer promotion codes.</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── Custom Fields ─────────────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("customFields")}>
              <span>Custom Fields</span>
              <svg className={`ecf-chevron ${isOpen("customFields") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("customFields") && (
              <div className="ecf-section-body">
                {config.customFields.map((field) => (
                  <div key={field.id} className="ecf-custom-field-card">
                    <div className="ecf-custom-field-header">
                      <span className="ecf-custom-field-title">Custom Field</span>
                      <button
                        type="button"
                        className="ecf-remove-btn"
                        onClick={() => removeCustomField(field.id)}
                      >
                        Remove
                      </button>
                    </div>
                    <div className="ecf-field-row">
                      <div className="ecf-field">
                        <label>Key</label>
                        <input
                          type="text"
                          value={field.key}
                          onChange={(e) => updateCustomField(field.id, { key: e.target.value })}
                          placeholder="e.g. po_number"
                        />
                      </div>
                      <div className="ecf-field">
                        <label>Label</label>
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => updateCustomField(field.id, { label: e.target.value })}
                          placeholder="e.g. PO Number"
                        />
                      </div>
                      <div className="ecf-field ecf-field-narrow">
                        <label>Type</label>
                        <select
                          value={field.type}
                          onChange={(e) => updateCustomField(field.id, { type: e.target.value as CustomFieldEntry["type"] })}
                        >
                          <option value="text">Text</option>
                          <option value="numeric">Numeric</option>
                          <option value="dropdown">Dropdown</option>
                        </select>
                      </div>
                    </div>
                    {field.type === "dropdown" && (
                      <div className="ecf-field" style={{ marginTop: 10 }}>
                        <label>Options (comma-separated)</label>
                        <input
                          type="text"
                          value={field.dropdownOptions}
                          onChange={(e) => updateCustomField(field.id, { dropdownOptions: e.target.value })}
                          placeholder="e.g. Option A, Option B, Option C"
                        />
                      </div>
                    )}
                  </div>
                ))}
                {config.customFields.length < 3 && (
                  <button type="button" className="ecf-add-btn" onClick={addCustomField}>
                    + Add Custom Field
                  </button>
                )}
                {config.customFields.length === 3 && (
                  <span className="ecf-field-hint">Maximum of 3 custom fields reached.</span>
                )}
              </div>
            )}
          </div>

          {/* ── Invoice ──────────────────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("invoice")}>
              <span>Invoice</span>
              <svg className={`ecf-chevron ${isOpen("invoice") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("invoice") && (
              <div className="ecf-section-body">
                {config.mode === "subscription" ? (
                  <p className="ecf-field-hint">
                    Invoices are always generated for subscriptions. Use the Stripe Dashboard to configure invoice settings for subscription invoices.
                  </p>
                ) : (
                  <>
                    <div className="ecf-toggle-group">
                      <label className="ecf-toggle-label">
                        <span className="ecf-toggle-text">Enable Invoice Creation</span>
                        <div className="ecf-toggle-wrap">
                          <input
                            type="checkbox"
                            checked={config.invoice.enabled}
                            onChange={(e) => updateInvoice("enabled", e.target.checked)}
                          />
                          <span className="ecf-toggle-track" />
                        </div>
                      </label>
                    </div>

                    {config.invoice.enabled && (
                      <>
                        <div className="ecf-field">
                          <label htmlFor="invoiceDescription">Description</label>
                          <input
                            id="invoiceDescription"
                            type="text"
                            value={config.invoice.description}
                            onChange={(e) => updateInvoice("description", e.target.value)}
                            placeholder="e.g. Services rendered for Q2"
                          />
                        </div>

                        <div className="ecf-field">
                          <label htmlFor="invoiceFooter">Footer</label>
                          <input
                            id="invoiceFooter"
                            type="text"
                            value={config.invoice.footer}
                            onChange={(e) => updateInvoice("footer", e.target.value)}
                            placeholder="e.g. Thank you for your business"
                          />
                        </div>

                        <div className="ecf-field-row">
                          <div className="ecf-field ecf-field-half">
                            <label htmlFor="amountTaxDisplay">Tax Display</label>
                            <select
                              id="amountTaxDisplay"
                              value={config.invoice.amountTaxDisplay}
                              onChange={(e) => updateInvoice("amountTaxDisplay", e.target.value as InvoiceConfig["amountTaxDisplay"])}
                            >
                              <option value="">Default</option>
                              <option value="exclude_tax">Exclude tax</option>
                              <option value="include_inclusive_tax">Include inclusive tax</option>
                            </select>
                          </div>
                          <div className="ecf-field ecf-field-half">
                            <label htmlFor="renderingTemplate">Rendering Template ID</label>
                            <input
                              id="renderingTemplate"
                              type="text"
                              value={config.invoice.renderingTemplate}
                              onChange={(e) => updateInvoice("renderingTemplate", e.target.value)}
                              placeholder="e.g. invtmpl_..."
                            />
                          </div>
                        </div>

                        <div className="ecf-field">
                          <label htmlFor="accountTaxIds">Account Tax IDs</label>
                          <input
                            id="accountTaxIds"
                            type="text"
                            value={config.invoice.accountTaxIds}
                            onChange={(e) => updateInvoice("accountTaxIds", e.target.value)}
                            placeholder="Comma-separated tax ID strings"
                          />
                        </div>

                        <div className="ecf-field-row">
                          <div className="ecf-field ecf-field-half">
                            <label htmlFor="issuerType">Issuer</label>
                            <select
                              id="issuerType"
                              value={config.invoice.issuerType}
                              onChange={(e) => {
                                updateInvoice("issuerType", e.target.value as InvoiceConfig["issuerType"]);
                                if (e.target.value !== "account") updateInvoice("issuerAccount", "");
                              }}
                            >
                              <option value="">Default</option>
                              <option value="self">Self</option>
                              <option value="account">Connected account</option>
                            </select>
                          </div>
                          {config.invoice.issuerType === "account" && (
                            <div className="ecf-field ecf-field-half">
                              <label htmlFor="issuerAccount">Issuer Account ID</label>
                              <input
                                id="issuerAccount"
                                type="text"
                                value={config.invoice.issuerAccount}
                                onChange={(e) => updateInvoice("issuerAccount", e.target.value)}
                                placeholder="acct_..."
                              />
                            </div>
                          )}
                        </div>

                        <div className="ecf-field">
                          <label>Metadata</label>
                          {config.invoice.metadata.map((entry) => (
                            <div key={entry.id} className="ecf-custom-field-card" style={{ marginBottom: 8 }}>
                              <div className="ecf-field-row">
                                <div className="ecf-field">
                                  <label>Key</label>
                                  <input
                                    type="text"
                                    value={entry.key}
                                    onChange={(e) => updateInvoiceMetadata(entry.id, { key: e.target.value })}
                                    placeholder="e.g. order_id"
                                  />
                                </div>
                                <div className="ecf-field">
                                  <label>Value</label>
                                  <input
                                    type="text"
                                    value={entry.value}
                                    onChange={(e) => updateInvoiceMetadata(entry.id, { value: e.target.value })}
                                    placeholder="e.g. ord_12345"
                                  />
                                </div>
                                <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 2 }}>
                                  <button
                                    type="button"
                                    className="ecf-remove-btn"
                                    onClick={() => removeInvoiceMetadata(entry.id)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                          <button type="button" className="ecf-add-btn" onClick={addInvoiceMetadata}>
                            + Add Metadata
                          </button>
                        </div>

                        <div className="ecf-field">
                          <label>Invoice Custom Fields</label>
                          {config.invoice.customFields.map((field) => (
                            <div key={field.id} className="ecf-custom-field-card" style={{ marginBottom: 8 }}>
                              <div className="ecf-field-row">
                                <div className="ecf-field">
                                  <label>Name</label>
                                  <input
                                    type="text"
                                    value={field.name}
                                    onChange={(e) => updateInvoiceCustomField(field.id, { name: e.target.value })}
                                    placeholder="e.g. PO Number"
                                  />
                                </div>
                                <div className="ecf-field">
                                  <label>Value</label>
                                  <input
                                    type="text"
                                    value={field.value}
                                    onChange={(e) => updateInvoiceCustomField(field.id, { value: e.target.value })}
                                    placeholder="e.g. PO-12345"
                                  />
                                </div>
                                <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 2 }}>
                                  <button
                                    type="button"
                                    className="ecf-remove-btn"
                                    onClick={() => removeInvoiceCustomField(field.id)}
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                          {config.invoice.customFields.length < 4 && (
                            <button type="button" className="ecf-add-btn" onClick={addInvoiceCustomField}>
                              + Add Invoice Field
                            </button>
                          )}
                          {config.invoice.customFields.length === 4 && (
                            <span className="ecf-field-hint">Maximum of 4 invoice custom fields reached.</span>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* ── Appearance ───────────────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("appearance")}>
              <span>Appearance</span>
              <svg className={`ecf-chevron ${isOpen("appearance") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("appearance") && (
              <div className="ecf-section-body">
                {/* Display name + font */}
                <div className="ecf-field-row">
                  <div className="ecf-field">
                    <label htmlFor="displayName">Display Name</label>
                    <input
                      id="displayName"
                      type="text"
                      value={config.branding.displayName}
                      onChange={(e) => updateBranding("displayName", e.target.value)}
                      placeholder="Overrides business name"
                    />
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="fontFamily">Font Family</label>
                    <select
                      id="fontFamily"
                      value={config.branding.fontFamily}
                      onChange={(e) => updateBranding("fontFamily", e.target.value)}
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f.value} value={f.value}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Border style */}
                <div className="ecf-field">
                  <label>Border Style</label>
                  <div className="ecf-border-picker">
                    {BORDER_STYLES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        className={`ecf-border-btn ${config.branding.borderStyle === s.value ? "active" : ""}`}
                        onClick={() => updateBranding("borderStyle", s.value)}
                      >
                        <span className="ecf-border-preview" style={{ borderRadius: s.radius }} />
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Colors */}
                <div className="ecf-field-row">
                  <div className="ecf-field">
                    <label>Background Color</label>
                    <div className="ecf-color-row">
                      <input
                        type="color"
                        className="ecf-color-swatch"
                        value={config.branding.backgroundColor || "#ffffff"}
                        onChange={(e) => updateBranding("backgroundColor", e.target.value)}
                      />
                      <input
                        type="text"
                        className="ecf-color-text"
                        value={config.branding.backgroundColor}
                        onChange={(e) => updateBranding("backgroundColor", e.target.value)}
                        placeholder="#ffffff"
                        maxLength={7}
                      />
                    </div>
                  </div>
                  <div className="ecf-field">
                    <label>Button Color</label>
                    <div className="ecf-color-row">
                      <input
                        type="color"
                        className="ecf-color-swatch"
                        value={config.branding.buttonColor || "#625afa"}
                        onChange={(e) => updateBranding("buttonColor", e.target.value)}
                      />
                      <input
                        type="text"
                        className="ecf-color-text"
                        value={config.branding.buttonColor}
                        onChange={(e) => updateBranding("buttonColor", e.target.value)}
                        placeholder="#625afa"
                        maxLength={7}
                      />
                    </div>
                  </div>
                </div>

                {/* Icon + Logo URLs */}
                <div className="ecf-field-row">
                  <div className="ecf-field">
                    <label htmlFor="iconUrl">Icon URL</label>
                    <input
                      id="iconUrl"
                      type="url"
                      value={config.branding.iconUrl}
                      onChange={(e) => updateBranding("iconUrl", e.target.value)}
                      placeholder="https://…/icon.png"
                    />
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="logoUrl">Logo URL</label>
                    <input
                      id="logoUrl"
                      type="url"
                      value={config.branding.logoUrl}
                      onChange={(e) => updateBranding("logoUrl", e.target.value)}
                      placeholder="https://…/logo.png"
                    />
                  </div>
                </div>
                <span className="ecf-field-hint">Leave any field empty to inherit the Dashboard default.</span>
              </div>
            )}
          </div>

          {/* ── Custom Text ───────────────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("customText")}>
              <span>Custom Text</span>
              <svg className={`ecf-chevron ${isOpen("customText") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("customText") && (
              <div className="ecf-section-body">
                <div className="ecf-field">
                  <label htmlFor="customTextSubmit">Submit Button Message</label>
                  <input
                    id="customTextSubmit"
                    type="text"
                    value={config.customTextSubmit}
                    onChange={(e) => set("customTextSubmit", e.target.value)}
                    placeholder="e.g. Place your order"
                    maxLength={50}
                  />
                </div>
                <div className="ecf-field">
                  <label htmlFor="customTextAfterSubmit">After Submit Message</label>
                  <input
                    id="customTextAfterSubmit"
                    type="text"
                    value={config.customTextAfterSubmit}
                    onChange={(e) => set("customTextAfterSubmit", e.target.value)}
                    placeholder="e.g. Your order is being processed"
                    maxLength={200}
                  />
                </div>
              </div>
            )}
          </div>

          <button type="submit" disabled={loading} className="ecf-btn ecf-btn-primary ecf-submit">
            {loading ? "Creating Checkout…" : "Create Checkout →"}
          </button>
        </form>
      </div>
    </div>
  );
}
