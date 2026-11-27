import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import Stripe from "stripe";

const app = express();
const PORT = process.env.PORT ?? 3001;

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY as string);

app.use(cors({ origin: process.env.CLIENT_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json());

interface AccountSessionRequestBody {
  account: string;
}

/**
 * POST /account-session
 * Creates a Stripe AccountSession for the given connected account.
 * Enables all embedded components so each route on the frontend can use them.
 */
app.post(
  "/account-session",
  async (req: Request<object, object, AccountSessionRequestBody>, res: Response) => {
    const { account } = req.body;

    if (!account) {
      res.status(400).json({ error: "Missing required field: account" });
      return;
    }

    try {
      const accountSession = await stripe.accountSessions.create({
        account,
        components: {
          // Onboarding & Compliance
          account_onboarding: { enabled: true },
          account_management: { enabled: true },
          notification_banner: { enabled: true },

          // Payments
          payments: {
            enabled: true,
            features: {
              refund_management: true,
              dispute_management: true,
              capture_payments: true,
              destination_on_behalf_of_charge_management: true,
            },
          },
          payment_details: {
            enabled: true,
            features: {
              refund_management: true,
              dispute_management: true,
              capture_payments: true,
              destination_on_behalf_of_charge_management: true,
            },
          },
          // Payouts
          payouts: {
            enabled: true,
            features: { instant_payouts: true, standard_payouts: true, edit_payout_schedule: true },
          },
          payouts_list: { enabled: true },
          balances: {
            enabled: true,
            features: { instant_payouts: true, standard_payouts: true, edit_payout_schedule: true },
          },

          // Tax
          tax_registrations: { enabled: true },
          tax_settings: { enabled: true },

          // Reporting
          documents: { enabled: true },

          // Disputes
          // `disputes_list` is not yet in the Stripe Node SDK types (stripe@16),
          // so we cast to bypass the type check.
          // destination_on_behalf_of_charge_management=false → only non-OBO disputes.
          disputes_list: {
            enabled: true,
            features: {
              dispute_management: true,
              refund_management: true,
              capture_payments: true,
              destination_on_behalf_of_charge_management: true,
            },
          },

          // Note: `issuing_cards_list`, `payment_method_settings`, and `reporting_chart`
          // are not yet in the current Stripe Node SDK types (stripe@16). Enable once updated.
          payment_method_settings: { enabled: true },
          reporting_chart: { enabled: true },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
      }, {
        // payment_method_settings requires the embedded_connect_beta=v2 private preview.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        apiVersion: "2024-06-20;embedded_connect_beta=v2" as any,
      });

      res.json({ client_secret: accountSession.client_secret });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating account session:", message);
      res.status(500).json({ error: message });
    }
  }
);

interface CheckoutSessionBody {
  account: string;
  onBehalfOf: boolean;
  // Product
  productName: string;
  amount: number;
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
  promotionCodeId?: string;
  // Recommended products (optional_items) — must reference existing Price IDs
  optionalItems?: Array<{
    price: string;
    quantity: number;
    adjustableQuantity?: { enabled: boolean; minimum?: number; maximum?: number };
  }>;
  // Custom Fields
  customFields: Array<{
    key: string;
    label: string;
    type: "text" | "numeric" | "dropdown";
    dropdownOptions: string;
  }>;
  // Settlement
  delayDays?: number;
  // Invoice Creation (payment mode only)
  invoiceCreation?: {
    enabled: boolean;
    description?: string;
    footer?: string;
    customFields?: Array<{ name: string; value: string }>;
    accountTaxIds?: string[];
    issuerType?: "self" | "account" | "";
    issuerAccount?: string;
    metadata?: Array<{ key: string; value: string }>;
    amountTaxDisplay?: "exclude_tax" | "include_inclusive_tax" | "";
    renderingTemplate?: string;
  };
  // Consent Collection
  consentCollection?: {
    promotions?: "auto" | "none" | "";
    termsOfService?: "none" | "required" | "";
    paymentMethodReuseAgreement?: "auto" | "hidden" | "";
  };
  // Custom Text
  customTextSubmit: string;
  customTextAfterSubmit: string;
  // Appearance
  branding: {
    displayName: string;
    fontFamily: string;
    borderStyle: "pill" | "rounded" | "rectangular" | "";
    backgroundColor: string;
    buttonColor: string;
    iconUrl: string;
    logoUrl: string;
  };
}

/**
 * POST /create-checkout-session
 * Creates an embedded Stripe Checkout Session for destination charges.
 * Pass onBehalfOf=true to also set on_behalf_of (Destination Charges OBO).
 */
app.post(
  "/create-checkout-session",
  async (req: Request<object, object, CheckoutSessionBody>, res: Response) => {
    const {
      account, onBehalfOf,
      productName, amount, currency, mode, billingInterval,
      billingAddressCollection, phoneNumberCollection, taxIdCollection,
      paymentMethodTypes, savedPaymentMethods, adaptivePricing,
      allowPromotionCodes, couponId, promotionCodeId,
      optionalItems,
      delayDays,
      invoiceCreation,
      customFields, consentCollection, customTextSubmit, customTextAfterSubmit,
      branding,
    } = req.body;

    if (!account || !productName || !amount || !currency) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    try {
      const clientOrigin = process.env.CLIENT_ORIGIN ?? "http://localhost:5173";
      const returnPath = "embedded-checkout";

      const params: Stripe.Checkout.SessionCreateParams = {
        ui_mode: "embedded",
        mode: mode ?? "payment",
        line_items: [
          {
            price_data: {
              currency,
              product_data: { name: productName },
              unit_amount: Math.round(amount * 100),
              ...(mode === "subscription" ? { recurring: { interval: billingInterval ?? "month" } } : {}),
            },
            quantity: 1,
          },
        ],
        return_url: `${clientOrigin}/${returnPath}?session_id={CHECKOUT_SESSION_ID}`,
        billing_address_collection: billingAddressCollection ?? "auto",
        phone_number_collection: { enabled: !!phoneNumberCollection },
        tax_id_collection: { enabled: !!taxIdCollection },
      };

      // Transfer destination — on_behalf_of lives inside payment_intent_data / subscription_data,
      // not at the top level of checkout.sessions.create.
      // delay_days is not yet typed in the SDK; cast transfer_data to include it.
      const transferData = {
        destination: account,
        ...(delayDays != null ? { delay_days: delayDays } : {}),
      } as Stripe.Checkout.SessionCreateParams.PaymentIntentData.TransferData;

      if (mode === "subscription") {
        params.subscription_data = {
          transfer_data: transferData as Stripe.Checkout.SessionCreateParams.SubscriptionData.TransferData,
          ...(onBehalfOf ? { on_behalf_of: account } : {}),
        };
      } else {
        params.payment_intent_data = {
          transfer_data: transferData,
          ...(onBehalfOf ? { on_behalf_of: account } : {}),
        };
      }

      // Adaptive pricing
      if (adaptivePricing) {
        (params as Record<string, unknown>).adaptive_pricing = { enabled: true };
      }

      // Payment method types (empty array = Stripe auto-detects)
      if (paymentMethodTypes?.length > 0) {
        params.payment_method_types =
          paymentMethodTypes as Stripe.Checkout.SessionCreateParams.PaymentMethodType[];
      }

      // Saved payment methods
      if (savedPaymentMethods && savedPaymentMethods !== "off") {
        params.saved_payment_method_options = { payment_method_save: savedPaymentMethods };
      }

      // Promotions — allow_promotion_codes and discounts are mutually exclusive.
      // A pre-applied discount can be either a coupon or a promotion code (not both).
      if (allowPromotionCodes) {
        params.allow_promotion_codes = true;
      } else if (promotionCodeId) {
        params.discounts = [{ promotion_code: promotionCodeId }];
      } else if (couponId) {
        params.discounts = [{ coupon: couponId }];
      }

      // Recommended products — optional_items is not typed in stripe@16, so it's set via cast.
      // Stripe allows up to 10; payment mode only accepts one-time prices.
      const validOptionalItems = (optionalItems ?? []).filter((i) => i.price);
      if (validOptionalItems.length > 10) {
        res.status(400).json({ error: "At most 10 optional items are allowed" });
        return;
      }
      if (validOptionalItems.length > 0) {
        (params as Record<string, unknown>).optional_items = validOptionalItems.map((i) => ({
          price: i.price,
          quantity: i.quantity ?? 1,
          ...(i.adjustableQuantity?.enabled
            ? {
                adjustable_quantity: {
                  enabled: true,
                  ...(i.adjustableQuantity.minimum != null ? { minimum: i.adjustableQuantity.minimum } : {}),
                  ...(i.adjustableQuantity.maximum != null ? { maximum: i.adjustableQuantity.maximum } : {}),
                },
              }
            : {}),
        }));
      }

      // Custom fields
      const validCustomFields = (customFields ?? []).filter((f) => f.key && f.label);
      if (validCustomFields.length > 0) {
        params.custom_fields = validCustomFields.map((f) => ({
          key: f.key,
          label: { type: "custom" as const, custom: f.label },
          type: f.type as Stripe.Checkout.SessionCreateParams.CustomField["type"],
          ...(f.type === "dropdown"
            ? {
                dropdown: {
                  options: f.dropdownOptions
                    .split(",")
                    .map((o) => o.trim())
                    .filter(Boolean)
                    .map((o) => ({
                      label: o,
                      value: o.toLowerCase().replace(/\s+/g, "_"),
                    })),
                },
              }
            : {}),
        }));
      }

      // Custom text
      const customText: Stripe.Checkout.SessionCreateParams.CustomText = {};
      if (customTextSubmit) customText.submit = { message: customTextSubmit };
      if (customTextAfterSubmit) customText.after_submit = { message: customTextAfterSubmit };
      if (Object.keys(customText).length > 0) params.custom_text = customText;

      // Branding settings
      if (branding) {
        const bs: Record<string, unknown> = {};
        if (branding.displayName) bs.display_name = branding.displayName;
        if (branding.fontFamily && branding.fontFamily !== "default") bs.font_family = branding.fontFamily;
        if (branding.borderStyle) bs.border_style = branding.borderStyle;
        if (branding.backgroundColor?.startsWith("#")) bs.background_color = branding.backgroundColor;
        if (branding.buttonColor?.startsWith("#")) bs.button_color = branding.buttonColor;
        if (branding.iconUrl) bs.icon = { type: "url", url: branding.iconUrl };
        if (branding.logoUrl) bs.logo = { type: "url", url: branding.logoUrl };
        if (Object.keys(bs).length > 0) {
          (params as Record<string, unknown>).branding_settings = bs;
        }
      }

      // Consent collection
      if (consentCollection) {
        const cc: Stripe.Checkout.SessionCreateParams.ConsentCollection = {};
        if (consentCollection.promotions) cc.promotions = consentCollection.promotions;
        if (consentCollection.termsOfService) cc.terms_of_service = consentCollection.termsOfService;
        if (consentCollection.paymentMethodReuseAgreement) {
          cc.payment_method_reuse_agreement = { position: consentCollection.paymentMethodReuseAgreement };
        }
        if (Object.keys(cc).length > 0) params.consent_collection = cc;
      }

      // Invoice creation — only applies to payment mode; subscriptions always generate invoices
      if (invoiceCreation?.enabled && mode !== "subscription") {
        const invoiceData: Stripe.Checkout.SessionCreateParams.InvoiceCreation.InvoiceData = {};

        if (invoiceCreation.description) invoiceData.description = invoiceCreation.description;
        if (invoiceCreation.footer) invoiceData.footer = invoiceCreation.footer;

        const validInvoiceCF = (invoiceCreation.customFields ?? []).filter((f) => f.name && f.value);
        if (validInvoiceCF.length > 0) invoiceData.custom_fields = validInvoiceCF;

        if (invoiceCreation.accountTaxIds?.length) {
          invoiceData.account_tax_ids = invoiceCreation.accountTaxIds;
        }

        if (invoiceCreation.issuerType === "self") {
          invoiceData.issuer = { type: "self" };
        } else if (invoiceCreation.issuerType === "account" && invoiceCreation.issuerAccount) {
          invoiceData.issuer = { type: "account", account: invoiceCreation.issuerAccount };
        }

        const validMeta = (invoiceCreation.metadata ?? []).filter((m) => m.key);
        if (validMeta.length > 0) {
          invoiceData.metadata = Object.fromEntries(validMeta.map(({ key, value }) => [key, value]));
        }

        const renderingOptions: Stripe.Checkout.SessionCreateParams.InvoiceCreation.InvoiceData.RenderingOptions = {};
        if (invoiceCreation.amountTaxDisplay) renderingOptions.amount_tax_display = invoiceCreation.amountTaxDisplay;
        if (invoiceCreation.renderingTemplate) {
          (renderingOptions as Record<string, unknown>).template = invoiceCreation.renderingTemplate;
        }
        if (Object.keys(renderingOptions).length > 0) invoiceData.rendering_options = renderingOptions;

        params.invoice_creation = {
          enabled: true,
          ...(Object.keys(invoiceData).length > 0 ? { invoice_data: invoiceData } : {}),
        };
      }

      const session = await stripe.checkout.sessions.create(params);
      res.json({ clientSecret: session.client_secret });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating checkout session:", message);
      res.status(500).json({ error: message });
    }
  }
);

interface SeparatePaymentIntentBody {
  amount: number;
  currency: string;
  description: string;
  transferGroup: string;
}

/**
 * POST /create-payment-intent-separate
 * Creates a PaymentIntent on the platform account for Separate Charges and Transfers.
 * No connected account is involved at this stage — the transfer happens after payment.
 */
app.post(
  "/create-payment-intent-separate",
  async (req: Request<object, object, SeparatePaymentIntentBody>, res: Response) => {
    const { amount, currency, description, transferGroup } = req.body;

    if (!amount || !currency) {
      res.status(400).json({ error: "Missing required fields: amount, currency" });
      return;
    }

    try {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: Math.round(amount * 100),
        currency,
        description: description || undefined,
        transfer_group: transferGroup,
        automatic_payment_methods: { enabled: true },
      });

      res.json({ clientSecret: paymentIntent.client_secret, paymentIntentId: paymentIntent.id });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating payment intent:", message);
      res.status(500).json({ error: message });
    }
  }
);

interface CompleteTransferBody {
  paymentIntentId: string;
  transferAmount: number;
  destination: string;
  transferGroup: string;
}

/**
 * POST /complete-separate-transfer
 * Verifies the PaymentIntent succeeded, retrieves the underlying charge,
 * and creates a Transfer to the connected account using source_transaction.
 */
app.post(
  "/complete-separate-transfer",
  async (req: Request<object, object, CompleteTransferBody>, res: Response) => {
    const { paymentIntentId, transferAmount, destination, transferGroup } = req.body;

    const missing = [
      !paymentIntentId && "paymentIntentId",
      (transferAmount == null || isNaN(transferAmount) || transferAmount <= 0) && "transferAmount",
      !destination && "destination",
    ].filter(Boolean);

    if (missing.length > 0) {
      res.status(400).json({ error: `Missing or invalid fields: ${missing.join(", ")}` });
      return;
    }

    try {
      const pi = await stripe.paymentIntents.retrieve(paymentIntentId);

      if (pi.status !== "succeeded") {
        res.status(400).json({ error: `PaymentIntent status is "${pi.status}", expected "succeeded"` });
        return;
      }

      const chargeId =
        typeof pi.latest_charge === "string"
          ? pi.latest_charge
          : (pi.latest_charge as Stripe.Charge | null)?.id ?? null;

      if (!chargeId) {
        res.status(400).json({ error: "No charge found on PaymentIntent" });
        return;
      }

      const transfer = await stripe.transfers.create({
        amount: Math.round(transferAmount * 100),
        currency: pi.currency,
        destination,
        source_transaction: chargeId,
        transfer_group: transferGroup,
      });

      res.json({
        transfer: {
          id: transfer.id,
          amount: transfer.amount,
          currency: transfer.currency,
          destination: transfer.destination,
        },
        charge: { id: chargeId },
        paymentIntent: {
          id: pi.id,
          amount: pi.amount,
          currency: pi.currency,
          status: pi.status,
          description: pi.description,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating transfer:", message);
      res.status(500).json({ error: message });
    }
  }
);

/**
 * GET /checkout-session/:sessionId
 * Retrieves a completed Checkout Session including collected custom field values.
 */
app.get(
  "/checkout-session/:sessionId",
  async (req: Request<{ sessionId: string }>, res: Response) => {
    try {
      const session = await stripe.checkout.sessions.retrieve(req.params.sessionId, {
        expand: ["total_details.breakdown", "line_items"],
      });
      res.json({ session });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error retrieving checkout session:", message);
      res.status(500).json({ error: message });
    }
  }
);

// ─── Coupons & Promotion Codes ───────────────────────────────────────────────

function serializeCoupon(c: Stripe.Coupon) {
  return {
    id: c.id,
    name: c.name,
    percent_off: c.percent_off,
    amount_off: c.amount_off,
    currency: c.currency,
    duration: c.duration,
    duration_in_months: c.duration_in_months,
    valid: c.valid,
  };
}

/**
 * GET /coupons
 * Lists valid coupons on the platform account (used to pre-apply a discount in Checkout).
 */
app.get("/coupons", async (_req: Request, res: Response) => {
  try {
    const coupons = await stripe.coupons.list({ limit: 50 });
    res.json({ coupons: coupons.data.filter((c) => c.valid).map(serializeCoupon) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error listing coupons:", message);
    res.status(500).json({ error: message });
  }
});

interface CreateCouponBody {
  id?: string;
  name?: string;
  percentOff?: number;
  amountOff?: number; // major units, e.g. 5.00
  currency?: string;
  duration: "once" | "repeating" | "forever";
  durationInMonths?: number;
}

/**
 * POST /coupons
 * Creates a coupon on the platform account. Exactly one of percentOff / amountOff is required;
 * amountOff also requires currency. durationInMonths is required when duration is "repeating".
 */
app.post("/coupons", async (req: Request<object, object, CreateCouponBody>, res: Response) => {
  const { id, name, percentOff, amountOff, currency, duration, durationInMonths } = req.body;

  if ((percentOff == null) === (amountOff == null)) {
    res.status(400).json({ error: "Provide exactly one of percentOff or amountOff" });
    return;
  }
  if (amountOff != null && !currency) {
    res.status(400).json({ error: "currency is required for amountOff coupons" });
    return;
  }
  if (duration === "repeating" && !durationInMonths) {
    res.status(400).json({ error: "durationInMonths is required for repeating coupons" });
    return;
  }

  try {
    const coupon = await stripe.coupons.create({
      ...(id ? { id } : {}),
      ...(name ? { name } : {}),
      ...(percentOff != null
        ? { percent_off: percentOff }
        : { amount_off: Math.round(amountOff! * 100), currency }),
      duration: duration ?? "once",
      ...(duration === "repeating" ? { duration_in_months: durationInMonths } : {}),
    });
    res.json({ coupon: serializeCoupon(coupon) });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error creating coupon:", message);
    res.status(500).json({ error: message });
  }
});

/**
 * GET /promotion-codes
 * Lists active promotion codes (with their coupon) on the platform account.
 */
app.get("/promotion-codes", async (_req: Request, res: Response) => {
  try {
    const codes = await stripe.promotionCodes.list({ active: true, limit: 50 });
    res.json({
      promotionCodes: codes.data.map((p) => ({
        id: p.id,
        code: p.code,
        coupon: serializeCoupon(p.coupon),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error listing promotion codes:", message);
    res.status(500).json({ error: message });
  }
});

// ─── Recommended Products (optional_items) ───────────────────────────────────

function serializePrice(p: Stripe.Price) {
  const product = p.product as Stripe.Product;
  return {
    id: p.id,
    productId: product.id,
    productName: product.name,
    unit_amount: p.unit_amount,
    currency: p.currency,
    type: p.type,
    interval: p.recurring?.interval ?? null,
  };
}

/**
 * GET /prices
 * Lists active prices with fixed amounts on active products, for use as optional_items.
 * Query param: currency (optional filter).
 */
app.get("/prices", async (req: Request<object, object, object, { currency?: string }>, res: Response) => {
  try {
    const prices = await stripe.prices.list({
      active: true,
      limit: 100,
      expand: ["data.product"],
      ...(req.query.currency ? { currency: req.query.currency } : {}),
    });
    res.json({
      prices: prices.data
        .filter((p) => p.unit_amount != null && (p.product as Stripe.Product).active)
        .map(serializePrice),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error listing prices:", message);
    res.status(500).json({ error: message });
  }
});

/**
 * POST /products
 * Creates a product with a default price, so it can be offered as a recommended product.
 * Body: { name, amount (major units), currency, interval? } — interval makes the price recurring.
 */
app.post(
  "/products",
  async (
    req: Request<object, object, { name: string; amount: number; currency: string; interval?: "day" | "week" | "month" | "year" }>,
    res: Response
  ) => {
    const { name, amount, currency, interval } = req.body;
    if (!name || !amount || !currency) {
      res.status(400).json({ error: "name, amount and currency are required" });
      return;
    }
    try {
      const product = await stripe.products.create({
        name,
        default_price_data: {
          currency,
          unit_amount: Math.round(amount * 100),
          ...(interval ? { recurring: { interval } } : {}),
        },
        expand: ["default_price"],
      });
      const price = product.default_price as Stripe.Price;
      res.json({ price: serializePrice({ ...price, product }) });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating product:", message);
      res.status(500).json({ error: message });
    }
  }
);

// ─── Admin: Dispute Simulator ────────────────────────────────────────────────

/**
 * POST /admin/create-test-dispute
 * Creates a charge using a Stripe test token that immediately triggers a dispute.
 * type: "fraud" uses tok_createDispute
 * type: "inquiry" uses tok_createDisputeInquiry
 * onBehalfOf: when set, creates a destination charge with on_behalf_of (OBO dispute)
 */
app.post(
  "/admin/create-test-dispute",
  async (req: Request<object, object, { type?: "fraud" | "inquiry"; onBehalfOf?: string }>, res: Response) => {
    const type = req.body.type ?? "fraud";
    const { onBehalfOf } = req.body;
    const source = type === "inquiry" ? "tok_createDisputeInquiry" : "tok_createDispute";

    try {
      const charge = await stripe.charges.create({
        amount: 1000,
        currency: "usd",
        source,
        description: `Test ${type} dispute — auto-created${onBehalfOf ? " (OBO)" : ""}`,
        ...(onBehalfOf ? {
          destination: { account: onBehalfOf },
          on_behalf_of: onBehalfOf,
        } : {}),
      });

      // Retrieve with dispute expanded — test tokens create the dispute immediately
      const chargeWithDispute = await stripe.charges.retrieve(charge.id, {
        expand: ["dispute"],
      });

      const dispute = chargeWithDispute.dispute as Stripe.Dispute | null;

      res.json({
        charge: { id: charge.id, amount: charge.amount, currency: charge.currency },
        dispute: dispute
          ? { id: dispute.id, status: dispute.status, reason: dispute.reason, amount: dispute.amount, currency: dispute.currency }
          : null,
        onBehalfOf: onBehalfOf ?? null,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating test dispute:", message);
      res.status(500).json({ error: message });
    }
  }
);

/**
 * GET /admin/dispute/:id
 * Retrieves a dispute by ID.
 */
app.get(
  "/admin/dispute/:id",
  async (req: Request<{ id: string }>, res: Response) => {
    try {
      const dispute = await stripe.disputes.retrieve(req.params.id);
      res.json({
        dispute: {
          id: dispute.id,
          status: dispute.status,
          reason: dispute.reason,
          amount: dispute.amount,
          currency: dispute.currency,
          charge: typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id,
          created: dispute.created,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      res.status(500).json({ error: message });
    }
  }
);

/**
 * POST /admin/simulate-dispute-outcome
 * Simulates a dispute outcome in test mode.
 * outcome: "win"     → submits winning_evidence
 * outcome: "lose"    → submits losing_evidence
 * outcome: "inquiry" → closes the dispute (resolves as inquiry)
 */
app.post(
  "/admin/simulate-dispute-outcome",
  async (
    req: Request<object, object, { disputeId: string; outcome: "win" | "lose" | "inquiry" }>,
    res: Response
  ) => {
    const { disputeId, outcome } = req.body;

    if (!disputeId || !outcome) {
      res.status(400).json({ error: "Missing disputeId or outcome" });
      return;
    }

    try {
      let dispute: Stripe.Dispute;

      if (outcome === "win") {
        dispute = await stripe.disputes.update(disputeId, {
          evidence: { uncategorized_text: "winning_evidence" },
          submit: true,
        });
      } else if (outcome === "lose") {
        dispute = await stripe.disputes.update(disputeId, {
          evidence: { uncategorized_text: "losing_evidence" },
          submit: true,
        });
      } else if (outcome === "inquiry") {
        dispute = await stripe.disputes.close(disputeId);
      } else {
        res.status(400).json({ error: `Invalid outcome: "${outcome}"` });
        return;
      }

      res.json({
        dispute: {
          id: dispute.id,
          status: dispute.status,
          reason: dispute.reason,
          amount: dispute.amount,
          currency: dispute.currency,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error simulating dispute outcome:", message);
      res.status(500).json({ error: message });
    }
  }
);


// ─── Admin: Payout Schedule ──────────────────────────────────────────────────

app.get("/admin/payout-schedule", async (req: Request, res: Response) => {
  const { account } = req.query as { account?: string };
  if (!account) {
    res.status(400).json({ error: "Missing required query param: account" });
    return;
  }
  try {
    const acct = await stripe.accounts.retrieve(account);
    res.json({
      schedule: acct.settings?.payouts?.schedule ?? null,
      debit_negative_balances: acct.settings?.payouts?.debit_negative_balances ?? false,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("Error retrieving payout schedule:", message);
    res.status(500).json({ error: message });
  }
});

interface PayoutScheduleBody {
  account: string;
  interval: "manual" | "daily" | "weekly" | "monthly";
  delay_days?: number;
  weekly_anchor?: string;
  monthly_anchor?: number;
  debit_negative_balances?: boolean;
}

app.post(
  "/admin/payout-schedule",
  async (req: Request<object, object, PayoutScheduleBody>, res: Response) => {
    const { account, interval, delay_days, weekly_anchor, monthly_anchor, debit_negative_balances } = req.body;

    if (!account || !interval) {
      res.status(400).json({ error: "Missing required fields: account, interval" });
      return;
    }

    try {
      const schedule: Record<string, unknown> = { interval };
      if (delay_days != null) schedule.delay_days = delay_days;
      if (interval === "weekly" && weekly_anchor) schedule.weekly_anchor = weekly_anchor;
      if (interval === "monthly" && monthly_anchor != null) schedule.monthly_anchor = monthly_anchor;

      const acct = await stripe.accounts.update(account, {
        settings: {
          payouts: {
            schedule: schedule as Stripe.AccountUpdateParams.Settings.Payouts.Schedule,
            ...(debit_negative_balances != null ? { debit_negative_balances } : {}),
          },
        },
      });

      res.json({ schedule: acct.settings?.payouts?.schedule ?? null });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error updating payout schedule:", message);
      res.status(500).json({ error: message });
    }
  }
);

interface ManualPayoutBody {
  account: string;
  amount: number;
  currency: string;
  description?: string;
}

app.post(
  "/admin/manual-payout",
  async (req: Request<object, object, ManualPayoutBody>, res: Response) => {
    const { account, amount, currency, description } = req.body;

    if (!account || !amount || !currency) {
      res.status(400).json({ error: "Missing required fields: account, amount, currency" });
      return;
    }

    try {
      const payout = await stripe.payouts.create(
        {
          amount: Math.round(amount * 100),
          currency,
          description: description || undefined,
        },
        { stripeAccount: account }
      );

      res.json({
        payout: {
          id: payout.id,
          amount: payout.amount,
          currency: payout.currency,
          status: payout.status,
          arrival_date: payout.arrival_date,
          description: payout.description,
          method: payout.method,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating manual payout:", message);
      res.status(500).json({ error: message });
    }
  }
);

// ─── Admin: Express Dashboard ────────────────────────────────────────────────

/**
 * POST /admin/express-dashboard-link
 * Creates a time-limited Express Dashboard login link for the given connected account.
 * Body: { account: string }
 * Returns: { url: string }
 */
app.post(
  "/admin/express-dashboard-link",
  async (req: Request<object, object, { account: string }>, res: Response) => {
    const { account } = req.body;

    if (!account) {
      res.status(400).json({ error: "Missing required field: account" });
      return;
    }

    try {
      const loginLink = await stripe.accounts.createLoginLink(account);
      res.json({ url: loginLink.url });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error creating Express Dashboard link:", message);
      res.status(500).json({ error: message });
    }
  }
);

app.get("/health", (_req: Request, res: Response) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
