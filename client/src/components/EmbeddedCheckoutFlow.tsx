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
  line_items?: { data: Array<{ id: string; description: string | null; quantity: number | null; amount_total: number }> };
  total_details: {
    amount_discount: number;
    breakdown?: { discounts: Array<{ amount: number; discount: { coupon: CouponSummary; promotion_code: string | null } }> };
  } | null;
}

interface CouponSummary {
  id: string;
  name: string | null;
  percent_off: number | null;
  amount_off: number | null;
  currency: string | null;
  duration: "once" | "repeating" | "forever";
  duration_in_months: number | null;
}

interface PromotionCodeSummary {
  id: string;
  code: string;
  coupon: CouponSummary;
}

interface PriceSummary {
  id: string;
  productId: string;
  productName: string;
  unit_amount: number;
  currency: string;
  type: "one_time" | "recurring";
  interval: "day" | "week" | "month" | "year" | null;
}

interface OptionalItemEntry {
  id: string;
  price: string;
  quantity: number;
  adjustable: boolean;
  minimum: number;
  maximum: number;
}

function describePrice(p: PriceSummary): string {
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency.toUpperCase() })
    .format(p.unit_amount / 100);
  return p.interval ? `${amount} / ${p.interval}` : amount;
}

interface NewCouponForm {
  name: string;
  id: string;
  type: "percent" | "amount";
  value: string;
  duration: "once" | "repeating" | "forever";
  durationInMonths: string;
}

const DEFAULT_NEW_COUPON: NewCouponForm = {
  name: "",
  id: "",
  type: "percent",
  value: "20",
  duration: "once",
  durationInMonths: "3",
};

function describeCoupon(c: CouponSummary): string {
  const off = c.percent_off != null
    ? `${c.percent_off}% off`
    : `${((c.amount_off ?? 0) / 100).toFixed(2)} ${(c.currency ?? "").toUpperCase()} off`;
  const dur = c.duration === "repeating" ? `for ${c.duration_in_months} months` : c.duration;
  return `${off} · ${dur}`;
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

interface ConsentCollectionConfig {
  promotions: "" | "auto" | "none";
  termsOfService: "" | "none" | "required";
  paymentMethodReuseAgreement: "" | "auto" | "hidden";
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
  // Consent Collection
  consentCollection: ConsentCollectionConfig;
  // Payment Methods
  paymentMethodTypes: string[];
  savedPaymentMethods: "off" | "enabled" | "disabled";
  adaptivePricing: boolean;
  // Promotions
  // "customer_codes" = customer types a code; "preapplied" = discount applied when the session is created
  discountMode: "none" | "customer_codes" | "preapplied";
  discountSource: "coupon" | "promotion_code";
  couponId: string;
  promotionCodeId: string;
  // Recommended products (optional_items)
  optionalItems: OptionalItemEntry[];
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
  consentCollection: {
    promotions: "",
    termsOfService: "",
    paymentMethodReuseAgreement: "",
  },
  paymentMethodTypes: [],
  savedPaymentMethods: "off",
  adaptivePricing: false,
  discountMode: "none",
  discountSource: "coupon",
  couponId: "",
  promotionCodeId: "",
  optionalItems: [],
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
  const [coupons, setCoupons] = useState<CouponSummary[]>([]);
  const [promotionCodes, setPromotionCodes] = useState<PromotionCodeSummary[]>([]);
  const [discountsLoaded, setDiscountsLoaded] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);
  const [newCoupon, setNewCoupon] = useState<NewCouponForm>(DEFAULT_NEW_COUPON);
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [prices, setPrices] = useState<PriceSummary[]>([]);
  const [pricesLoaded, setPricesLoaded] = useState(false);
  const [pricesError, setPricesError] = useState<string | null>(null);
  const [newProduct, setNewProduct] = useState({ name: "", amount: "", recurring: false });
  const [creatingProduct, setCreatingProduct] = useState(false);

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

  // Load coupons / promotion codes lazily the first time "pre-applied discount" is selected
  useEffect(() => {
    if (config.discountMode !== "preapplied" || discountsLoaded) return;
    setDiscountsLoaded(true);
    loadDiscounts();
  }, [config.discountMode, discountsLoaded]);

  async function loadDiscounts() {
    setDiscountError(null);
    try {
      const [couponRes, promoRes] = await Promise.all([
        fetch(`${SERVER_URL}/coupons`).then((r) => r.json()),
        fetch(`${SERVER_URL}/promotion-codes`).then((r) => r.json()),
      ]);
      if (couponRes.error) throw new Error(couponRes.error);
      if (promoRes.error) throw new Error(promoRes.error);
      setCoupons(couponRes.coupons);
      setPromotionCodes(promoRes.promotionCodes);
    } catch (err) {
      setDiscountError(err instanceof Error ? err.message : "Failed to load coupons");
    }
  }

  async function handleCreateCoupon() {
    setCreatingCoupon(true);
    setDiscountError(null);
    try {
      const value = parseFloat(newCoupon.value);
      const res = await fetch(`${SERVER_URL}/coupons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newCoupon.id || undefined,
          name: newCoupon.name || undefined,
          ...(newCoupon.type === "percent"
            ? { percentOff: value }
            : { amountOff: value, currency: config.currency }),
          duration: newCoupon.duration,
          ...(newCoupon.duration === "repeating"
            ? { durationInMonths: parseInt(newCoupon.durationInMonths, 10) }
            : {}),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const created = data.coupon as CouponSummary;
      setCoupons((prev) => [created, ...prev]);
      setConfig((prev) => ({ ...prev, discountSource: "coupon", couponId: created.id }));
      setNewCoupon(DEFAULT_NEW_COUPON);
    } catch (err) {
      setDiscountError(err instanceof Error ? err.message : "Failed to create coupon");
    } finally {
      setCreatingCoupon(false);
    }
  }

  // Load prices lazily the first time the Recommended Products section is opened
  useEffect(() => {
    if (!openSections.has("recommended") || pricesLoaded) return;
    setPricesLoaded(true);
    loadPrices();
  }, [openSections, pricesLoaded]);

  async function loadPrices() {
    setPricesError(null);
    try {
      const data = await fetch(`${SERVER_URL}/prices`).then((r) => r.json());
      if (data.error) throw new Error(data.error);
      setPrices(data.prices);
    } catch (err) {
      setPricesError(err instanceof Error ? err.message : "Failed to load prices");
    }
  }

  // optional_items must match the session currency; recurring prices are only allowed in
  // subscription mode and must share the line item's billing interval.
  function isPriceEligible(p: PriceSummary): boolean {
    if (p.currency !== config.currency) return false;
    if (p.type === "one_time") return true;
    return config.mode === "subscription" && p.interval === config.billingInterval;
  }

  const eligiblePrices = prices.filter(isPriceEligible);

  function addOptionalItem(price = "") {
    setConfig((prev) => prev.optionalItems.length >= 10 ? prev : {
      ...prev,
      optionalItems: [
        ...prev.optionalItems,
        { id: crypto.randomUUID(), price, quantity: 1, adjustable: false, minimum: 0, maximum: 5 },
      ],
    });
  }

  function removeOptionalItem(id: string) {
    set("optionalItems", config.optionalItems.filter((i) => i.id !== id));
  }

  function updateOptionalItem(id: string, updates: Partial<OptionalItemEntry>) {
    set("optionalItems", config.optionalItems.map((i) => (i.id === id ? { ...i, ...updates } : i)));
  }

  async function handleCreateProduct() {
    setCreatingProduct(true);
    setPricesError(null);
    try {
      const res = await fetch(`${SERVER_URL}/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newProduct.name,
          amount: parseFloat(newProduct.amount),
          currency: config.currency,
          ...(config.mode === "subscription" && newProduct.recurring ? { interval: config.billingInterval } : {}),
        }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      const created = data.price as PriceSummary;
      setPrices((prev) => [created, ...prev]);
      addOptionalItem(created.id);
      setNewProduct({ name: "", amount: "", recurring: false });
    } catch (err) {
      setPricesError(err instanceof Error ? err.message : "Failed to create product");
    } finally {
      setCreatingProduct(false);
    }
  }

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

  function updateConsentCollection<K extends keyof ConsentCollectionConfig>(key: K, value: ConsentCollectionConfig[K]) {
    setConfig((prev) => ({ ...prev, consentCollection: { ...prev.consentCollection, [key]: value } }));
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
            {(sessionData.total_details?.amount_discount ?? 0) > 0 && sessionData.currency && (
              <div className="ecf-success-row">
                <span className="ecf-success-row-label">Discount</span>
                <span className="ecf-success-row-value">
                  −{new Intl.NumberFormat("en-US", { style: "currency", currency: sessionData.currency.toUpperCase() })
                    .format(sessionData.total_details!.amount_discount / 100)}
                  {sessionData.total_details?.breakdown?.discounts.map((d) => (
                    <code key={d.discount.coupon.id} style={{ marginLeft: 8 }}>
                      {d.discount.coupon.name ?? d.discount.coupon.id}
                    </code>
                  ))}
                </span>
              </div>
            )}
            {sessionData.customer_details?.email && (
              <div className="ecf-success-row">
                <span className="ecf-success-row-label">Customer</span>
                <span className="ecf-success-row-value">{sessionData.customer_details.email}</span>
              </div>
            )}

            {(sessionData.line_items?.data.length ?? 0) > 1 && sessionData.currency && (
              <>
                <div className="ecf-success-divider" />
                <p className="ecf-success-section-title">Items</p>
                {sessionData.line_items!.data.map((li) => (
                  <div key={li.id} className="ecf-success-row">
                    <span className="ecf-success-row-label">
                      {li.description ?? "Item"}{li.quantity && li.quantity > 1 ? ` × ${li.quantity}` : ""}
                    </span>
                    <span className="ecf-success-row-value">
                      {new Intl.NumberFormat("en-US", { style: "currency", currency: sessionData.currency!.toUpperCase() })
                        .format(li.amount_total / 100)}
                    </span>
                  </div>
                ))}
              </>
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
          allowPromotionCodes: config.discountMode === "customer_codes",
          couponId:
            config.discountMode === "preapplied" && config.discountSource === "coupon" ? config.couponId : "",
          promotionCodeId:
            config.discountMode === "preapplied" && config.discountSource === "promotion_code"
              ? config.promotionCodeId
              : undefined,
          optionalItems: config.optionalItems
            .filter((i) => {
              const price = prices.find((p) => p.id === i.price);
              return price && isPriceEligible(price);
            })
            .map((i) => ({
              price: i.price,
              quantity: i.quantity,
              adjustableQuantity: i.adjustable
                ? { enabled: true, minimum: i.minimum, maximum: i.maximum }
                : undefined,
            })),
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
          consentCollection: config.consentCollection,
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

          {/* ── Consent Collection ───────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("consent")}>
              <span>Consent Collection</span>
              <svg className={`ecf-chevron ${isOpen("consent") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("consent") && (
              <div className="ecf-section-body">
                <div className="ecf-field-row">
                  <div className="ecf-field">
                    <label htmlFor="consentPromotions">Promotions</label>
                    <select
                      id="consentPromotions"
                      value={config.consentCollection.promotions}
                      onChange={(e) => updateConsentCollection("promotions", e.target.value as ConsentCollectionConfig["promotions"])}
                    >
                      <option value="">Default</option>
                      <option value="auto">Auto (show if applicable)</option>
                      <option value="none">None (never show)</option>
                    </select>
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="consentTerms">Terms of Service</label>
                    <select
                      id="consentTerms"
                      value={config.consentCollection.termsOfService}
                      onChange={(e) => updateConsentCollection("termsOfService", e.target.value as ConsentCollectionConfig["termsOfService"])}
                    >
                      <option value="">Default</option>
                      <option value="none">None</option>
                      <option value="required">Required</option>
                    </select>
                  </div>
                  <div className="ecf-field">
                    <label htmlFor="consentPmReuse">Payment Method Reuse Agreement</label>
                    <select
                      id="consentPmReuse"
                      value={config.consentCollection.paymentMethodReuseAgreement}
                      onChange={(e) => updateConsentCollection("paymentMethodReuseAgreement", e.target.value as ConsentCollectionConfig["paymentMethodReuseAgreement"])}
                    >
                      <option value="">Default</option>
                      <option value="auto">Auto (show if applicable)</option>
                      <option value="hidden">Hidden</option>
                    </select>
                  </div>
                </div>
                <span className="ecf-field-hint">Leave any field at Default to inherit Stripe&apos;s behavior.</span>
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
                <div className="ecf-field">
                  <label>Discount Mode</label>
                  <div className="ecf-border-picker">
                    {([
                      ["none", "None"],
                      ["customer_codes", "Customer enters code"],
                      ["preapplied", "Pre-applied discount"],
                    ] as const).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={`ecf-border-btn${config.discountMode === value ? " active" : ""}`}
                        onClick={() => set("discountMode", value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <span className="ecf-field-hint">
                    {config.discountMode === "none" && "No discount."}
                    {config.discountMode === "customer_codes" && "Sets allow_promotion_codes — Checkout shows a promo code input."}
                    {config.discountMode === "preapplied" && "Sets discounts[] — the discount is already applied when Checkout loads. Mutually exclusive with allow_promotion_codes."}
                  </span>
                </div>

                {config.discountMode === "preapplied" && (
                  <>
                    <div className="ecf-field" style={{ marginTop: 14 }}>
                      <label>Apply</label>
                      <div className="ecf-border-picker">
                        <button
                          type="button"
                          className={`ecf-border-btn${config.discountSource === "coupon" ? " active" : ""}`}
                          onClick={() => set("discountSource", "coupon")}
                        >
                          Coupon
                        </button>
                        <button
                          type="button"
                          className={`ecf-border-btn${config.discountSource === "promotion_code" ? " active" : ""}`}
                          onClick={() => set("discountSource", "promotion_code")}
                        >
                          Promotion code
                        </button>
                      </div>
                    </div>

                    {discountError && <div className="ecf-error" style={{ marginTop: 14 }}>{discountError}</div>}

                    {config.discountSource === "coupon" ? (
                      <>
                        <div className="ecf-field" style={{ marginTop: 14 }}>
                          <label htmlFor="couponSelect">Existing Coupon</label>
                          <select
                            id="couponSelect"
                            value={coupons.some((c) => c.id === config.couponId) ? config.couponId : ""}
                            onChange={(e) => set("couponId", e.target.value)}
                          >
                            <option value="">Select a coupon…</option>
                            {coupons.map((c) => {
                              const currencyMismatch = c.amount_off != null && c.currency !== config.currency;
                              return (
                                <option key={c.id} value={c.id} disabled={currencyMismatch}>
                                  {c.name ? `${c.name} (${c.id})` : c.id} — {describeCoupon(c)}
                                  {currencyMismatch ? " — currency mismatch" : ""}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div className="ecf-field-row" style={{ marginTop: 10, alignItems: "flex-end" }}>
                          <div className="ecf-field">
                            <label htmlFor="couponId">Coupon ID</label>
                            <input
                              id="couponId"
                              type="text"
                              value={config.couponId}
                              onChange={(e) => set("couponId", e.target.value)}
                              placeholder="e.g. SUMMER20"
                            />
                          </div>
                          <button type="button" className="ecf-add-btn" onClick={loadDiscounts}>
                            Refresh list
                          </button>
                        </div>

                        <div className="ecf-custom-field-card" style={{ marginTop: 14 }}>
                          <div className="ecf-custom-field-header">
                            <span className="ecf-custom-field-title">Create a new coupon</span>
                          </div>
                          <div className="ecf-field-row">
                            <div className="ecf-field">
                              <label htmlFor="newCouponName">Name</label>
                              <input
                                id="newCouponName"
                                type="text"
                                value={newCoupon.name}
                                onChange={(e) => setNewCoupon({ ...newCoupon, name: e.target.value })}
                                placeholder="e.g. Launch discount"
                              />
                            </div>
                            <div className="ecf-field">
                              <label htmlFor="newCouponId">ID (optional)</label>
                              <input
                                id="newCouponId"
                                type="text"
                                value={newCoupon.id}
                                onChange={(e) => setNewCoupon({ ...newCoupon, id: e.target.value })}
                                placeholder="Auto-generated"
                              />
                            </div>
                          </div>
                          <div className="ecf-field-row">
                            <div className="ecf-field">
                              <label htmlFor="newCouponType">Type</label>
                              <select
                                id="newCouponType"
                                value={newCoupon.type}
                                onChange={(e) => setNewCoupon({ ...newCoupon, type: e.target.value as NewCouponForm["type"] })}
                              >
                                <option value="percent">Percent off</option>
                                <option value="amount">Amount off ({config.currency.toUpperCase()})</option>
                              </select>
                            </div>
                            <div className="ecf-field">
                              <label htmlFor="newCouponValue">{newCoupon.type === "percent" ? "Percent" : "Amount"}</label>
                              <input
                                id="newCouponValue"
                                type="number"
                                min="0"
                                max={newCoupon.type === "percent" ? "100" : undefined}
                                step={newCoupon.type === "percent" ? "1" : "0.01"}
                                value={newCoupon.value}
                                onChange={(e) => setNewCoupon({ ...newCoupon, value: e.target.value })}
                              />
                            </div>
                            <div className="ecf-field">
                              <label htmlFor="newCouponDuration">Duration</label>
                              <select
                                id="newCouponDuration"
                                value={newCoupon.duration}
                                onChange={(e) => setNewCoupon({ ...newCoupon, duration: e.target.value as NewCouponForm["duration"] })}
                              >
                                <option value="once">Once</option>
                                <option value="repeating">Repeating</option>
                                <option value="forever">Forever</option>
                              </select>
                            </div>
                            {newCoupon.duration === "repeating" && (
                              <div className="ecf-field">
                                <label htmlFor="newCouponMonths">Months</label>
                                <input
                                  id="newCouponMonths"
                                  type="number"
                                  min="1"
                                  value={newCoupon.durationInMonths}
                                  onChange={(e) => setNewCoupon({ ...newCoupon, durationInMonths: e.target.value })}
                                />
                              </div>
                            )}
                          </div>
                          {config.mode === "payment" && newCoupon.duration !== "once" && (
                            <span className="ecf-field-hint">Duration only matters for subscriptions — one-time payments apply the coupon once.</span>
                          )}
                          <button
                            type="button"
                            className="ecf-add-btn"
                            onClick={handleCreateCoupon}
                            disabled={creatingCoupon || !newCoupon.value}
                          >
                            {creatingCoupon ? "Creating…" : "Create & apply coupon"}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="ecf-field" style={{ marginTop: 14 }}>
                        <label htmlFor="promotionCodeId">Promotion Code</label>
                        <select
                          id="promotionCodeId"
                          value={config.promotionCodeId}
                          onChange={(e) => set("promotionCodeId", e.target.value)}
                        >
                          <option value="">Select a promotion code…</option>
                          {promotionCodes.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} ({p.id}) — {describeCoupon(p.coupon)}
                            </option>
                          ))}
                        </select>
                        <span className="ecf-field-hint">
                          Passed as discounts[].promotion_code — the customer sees the code already applied.
                        </span>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* ── Recommended Products ──────────────────────── */}
          <div className="ecf-section">
            <button type="button" className="ecf-section-toggle" onClick={() => toggleSection("recommended")}>
              <span>Recommended Products</span>
              <svg className={`ecf-chevron ${isOpen("recommended") ? "open" : ""}`} width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M3 5l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {isOpen("recommended") && (
              <div className="ecf-section-body">
                <span className="ecf-field-hint">
                  Sets optional_items — customers can add these to their order from Checkout. Uses existing Price IDs;{" "}
                  {config.mode === "payment"
                    ? "payment mode only accepts one-time prices."
                    : `subscription mode accepts one-time prices and recurring prices billed every ${config.billingInterval}.`}{" "}
                  Prices must be in {config.currency.toUpperCase()}.
                </span>

                {pricesError && <div className="ecf-error" style={{ marginTop: 10 }}>{pricesError}</div>}

                {config.optionalItems.map((item) => {
                  const selected = prices.find((p) => p.id === item.price);
                  const ineligible = selected && !isPriceEligible(selected);
                  return (
                    <div key={item.id} className="ecf-custom-field-card">
                      <div className="ecf-custom-field-header">
                        <span className="ecf-custom-field-title">Recommended Product</span>
                        <button type="button" className="ecf-remove-btn" onClick={() => removeOptionalItem(item.id)}>
                          Remove
                        </button>
                      </div>
                      <div className="ecf-field">
                        <label>Price</label>
                        <select value={item.price} onChange={(e) => updateOptionalItem(item.id, { price: e.target.value })}>
                          <option value="">Select a price…</option>
                          {eligiblePrices.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.productName} — {describePrice(p)}
                            </option>
                          ))}
                          {ineligible && (
                            <option value={selected.id}>{selected.productName} — {describePrice(selected)}</option>
                          )}
                        </select>
                        {ineligible && (
                          <span className="ecf-field-hint">
                            Not compatible with the current currency / mode / interval — it won&apos;t be sent.
                          </span>
                        )}
                      </div>
                      <div className="ecf-field-row" style={{ marginTop: 10 }}>
                        <div className="ecf-field ecf-field-narrow">
                          <label>Quantity</label>
                          <input
                            type="number"
                            min="1"
                            value={item.quantity}
                            onChange={(e) => updateOptionalItem(item.id, { quantity: parseInt(e.target.value, 10) || 1 })}
                          />
                        </div>
                        <label className="ecf-toggle-label" style={{ alignSelf: "flex-end" }}>
                          <span className="ecf-toggle-text">Adjustable quantity</span>
                          <div className="ecf-toggle-wrap">
                            <input
                              type="checkbox"
                              checked={item.adjustable}
                              onChange={(e) => updateOptionalItem(item.id, { adjustable: e.target.checked })}
                            />
                            <span className="ecf-toggle-track" />
                          </div>
                        </label>
                        {item.adjustable && (
                          <>
                            <div className="ecf-field ecf-field-narrow">
                              <label>Min</label>
                              <input
                                type="number"
                                min="0"
                                value={item.minimum}
                                onChange={(e) => updateOptionalItem(item.id, { minimum: parseInt(e.target.value, 10) || 0 })}
                              />
                            </div>
                            <div className="ecf-field ecf-field-narrow">
                              <label>Max</label>
                              <input
                                type="number"
                                min="1"
                                max="999"
                                value={item.maximum}
                                onChange={(e) => updateOptionalItem(item.id, { maximum: parseInt(e.target.value, 10) || 1 })}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {config.optionalItems.length < 10 ? (
                  <button type="button" className="ecf-add-btn" onClick={addOptionalItem}>
                    + Add Recommended Product
                  </button>
                ) : (
                  <span className="ecf-field-hint">Maximum of 10 recommended products reached.</span>
                )}

                <div className="ecf-custom-field-card" style={{ marginTop: 6 }}>
                  <div className="ecf-custom-field-header">
                    <span className="ecf-custom-field-title">Create a new product</span>
                  </div>
                  <div className="ecf-field-row">
                    <div className="ecf-field">
                      <label htmlFor="newProductName">Name</label>
                      <input
                        id="newProductName"
                        type="text"
                        value={newProduct.name}
                        onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                        placeholder="e.g. Extended warranty"
                      />
                    </div>
                    <div className="ecf-field ecf-field-narrow">
                      <label htmlFor="newProductAmount">Amount ({config.currency.toUpperCase()})</label>
                      <input
                        id="newProductAmount"
                        type="number"
                        min="0.5"
                        step="0.01"
                        value={newProduct.amount}
                        onChange={(e) => setNewProduct({ ...newProduct, amount: e.target.value })}
                      />
                    </div>
                  </div>
                  {config.mode === "subscription" && (
                    <label className="ecf-toggle-label">
                      <span className="ecf-toggle-text">Recurring (every {config.billingInterval})</span>
                      <div className="ecf-toggle-wrap">
                        <input
                          type="checkbox"
                          checked={newProduct.recurring}
                          onChange={(e) => setNewProduct({ ...newProduct, recurring: e.target.checked })}
                        />
                        <span className="ecf-toggle-track" />
                      </div>
                    </label>
                  )}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      type="button"
                      className="ecf-add-btn"
                      onClick={handleCreateProduct}
                      disabled={creatingProduct || !newProduct.name || !newProduct.amount || config.optionalItems.length >= 10}
                    >
                      {creatingProduct ? "Creating…" : "Create & recommend"}
                    </button>
                    <button type="button" className="ecf-add-btn" onClick={loadPrices}>
                      Refresh prices
                    </button>
                  </div>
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
