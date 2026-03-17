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
            features: { instant_payouts: false, standard_payouts: true, edit_payout_schedule: true },
          },
          payouts_list: { enabled: true },
          balances: {
            enabled: true,
            features: { instant_payouts: false, standard_payouts: true, edit_payout_schedule: true },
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

          // Note: `issuing_cards_list` is not yet in the current Stripe Node
          // SDK types (stripe@16). Enable it once the SDK is updated.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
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
  // Custom Fields
  customFields: Array<{
    key: string;
    label: string;
    type: "text" | "numeric" | "dropdown";
    dropdownOptions: string;
  }>;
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
      allowPromotionCodes, couponId,
      customFields, customTextSubmit, customTextAfterSubmit,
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
      if (mode === "subscription") {
        params.subscription_data = {
          transfer_data: { destination: account },
          ...(onBehalfOf ? { on_behalf_of: account } : {}),
        };
      } else {
        params.payment_intent_data = {
          transfer_data: { destination: account },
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

      // Promotions — allow_promotion_codes and discounts are mutually exclusive
      if (allowPromotionCodes) {
        params.allow_promotion_codes = true;
      } else if (couponId) {
        params.discounts = [{ coupon: couponId }];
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
      const session = await stripe.checkout.sessions.retrieve(req.params.sessionId);
      res.json({ session });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Error retrieving checkout session:", message);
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
 */
app.post(
  "/admin/create-test-dispute",
  async (req: Request<object, object, { type?: "fraud" | "inquiry" }>, res: Response) => {
    const type = req.body.type ?? "fraud";
    const source = type === "inquiry" ? "tok_createDisputeInquiry" : "tok_createDispute";

    try {
      const charge = await stripe.charges.create({
        amount: 1000,
        currency: "usd",
        source,
        description: `Test ${type} dispute — auto-created`,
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

app.get("/health", (_req: Request, res: Response) => res.json({ status: "ok" }));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
