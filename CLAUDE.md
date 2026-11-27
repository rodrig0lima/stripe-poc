# stripe-poc — CLAUDE.md

Proof-of-concept showcasing Stripe Connect Embedded Components, Embedded Checkout (destination charges), and Separate Charges & Transfers. Two independent apps: an Express/TypeScript server and a Vite/React/TypeScript client.

---

## Repo layout

```
stripe-poc/
├── server/
│   ├── index.ts          # All routes — single file server
│   ├── .env              # STRIPE_SECRET_KEY, CLIENT_ORIGIN, PORT
│   └── package.json      # tsx, express, stripe, cors, dotenv
│
├── client/
│   ├── src/
│   │   ├── App.tsx                          # React Router route tree
│   │   ├── routes.ts                        # ROUTES[] — source of truth for sidebar/home
│   │   ├── hooks/useStripeConnect.ts        # Fetches AccountSession, calls loadConnectAndInitialize
│   │   ├── components/
│   │   │   ├── ConnectComponentWrapper.tsx  # Wraps every embedded-component page
│   │   │   ├── EmbeddedCheckoutFlow.tsx     # Full config+checkout+success flow
│   │   │   ├── SeparateChargesFlow.tsx      # Config → PaymentElement → transfer flow
│   │   │   └── Layout.tsx                  # App shell + sidebar
│   │   └── pages/                          # One file per route (thin wrappers)
│   ├── .env              # VITE_STRIPE_PUBLISHABLE_KEY, VITE_STRIPE_ACCOUNT_ID, VITE_SERVER_URL
│   └── package.json      # vite, react, react-router-dom, @stripe/connect-js, @stripe/react-connect-js, @stripe/react-stripe-js
│
└── README.md
```

---

## Environment variables

### `server/.env`

| Variable | Default | Notes |
|---|---|---|
| `STRIPE_SECRET_KEY` | — | `sk_test_...` |
| `CLIENT_ORIGIN` | `http://localhost:5173` | CORS allowed origin |
| `PORT` | `3001` | Express port |

### `client/.env`

| Variable | Default | Notes |
|---|---|---|
| `VITE_STRIPE_PUBLISHABLE_KEY` | — | `pk_test_...` |
| `VITE_STRIPE_ACCOUNT_ID` | — | `acct_...` connected account to load components for |
| `VITE_SERVER_URL` | `http://localhost:3001` | Backend base URL |

---

## Running locally

```bash
# Terminal 1 — server (hot-reload via tsx watch)
cd server && npm install && npm run dev

# Terminal 2 — client (Vite HMR)
cd client && npm install && npm run dev
```

Client: `http://localhost:5173` · Server: `http://localhost:3001`

---

## Server API (`server/index.ts`)

All endpoints are in a single file. No routers, no middleware abstractions beyond cors + express.json.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/account-session` | Creates a Stripe `AccountSession` for embedded components. Body: `{ account: string }`. Returns `{ client_secret }`. Enables all components explicitly; uses beta API version for `payment_method_settings`. |
| `POST` | `/create-checkout-session` | Creates an embedded Checkout Session (destination charge). Accepts `CheckoutSessionBody` — product, customer, payment methods, promotions (`allowPromotionCodes`, or a pre-applied `couponId` / `promotionCodeId` via `discounts[]`), recommended products (`optionalItems` → `optional_items`, up to 10 Price IDs), custom fields, appearance/branding, `onBehalfOf` flag, `delayDays`, and `invoiceCreation` (full `invoice_data` including `description`, `footer`, `custom_fields`, `account_tax_ids`, `issuer`, `metadata`, `rendering_options`). Returns `{ clientSecret }`. |
| `POST` | `/create-payment-intent-separate` | Creates a `PaymentIntent` on the **platform** account for Separate Charges & Transfers. Body: `{ amount, currency, description, transferGroup }`. Returns `{ clientSecret, paymentIntentId }`. |
| `POST` | `/complete-separate-transfer` | Called after payment succeeds. Retrieves the `PaymentIntent`, finds the `Charge`, then creates a `Transfer` using `source_transaction`. Body: `{ paymentIntentId, transferAmount, destination, transferGroup }`. |
| `GET` | `/checkout-session/:sessionId` | Retrieves a completed Checkout Session (expands `total_details.breakdown` and `line_items` so the return page can show discounts and purchased items). |
| `GET` | `/coupons` | Lists valid platform coupons. Returns `{ coupons }`. |
| `POST` | `/coupons` | Creates a coupon. Body: `{ id?, name?, percentOff? \| amountOff?, currency?, duration, durationInMonths? }`. Returns `{ coupon }`. |
| `GET` | `/promotion-codes` | Lists active promotion codes with their coupon. Returns `{ promotionCodes }`. |
| `GET` | `/prices` | Lists active fixed-amount prices on active products (for recommended products). Query param: `currency?`. Returns `{ prices }`. |
| `POST` | `/products` | Creates a product with a default price. Body: `{ name, amount, currency, interval? }`. Returns `{ price }`. |
| `POST` | `/admin/create-test-dispute` | Creates a charge using `tok_createDispute` or `tok_createDisputeInquiry`, returns charge + dispute. Body: `{ type?: "fraud" \| "inquiry" }`. |
| `GET` | `/admin/dispute/:id` | Retrieves dispute by ID. |
| `POST` | `/admin/simulate-dispute-outcome` | Updates dispute evidence (`winning_evidence` / `losing_evidence`) or closes it. Body: `{ disputeId, outcome: "win" \| "lose" \| "inquiry" }`. |
| `GET` | `/admin/payout-schedule` | Retrieves the connected account's current payout schedule and `debit_negative_balances` flag. Query param: `account`. |
| `POST` | `/admin/payout-schedule` | Updates the connected account's payout schedule. Body: `{ account, interval, delay_days?, weekly_anchor?, monthly_anchor?, debit_negative_balances? }`. |
| `POST` | `/admin/manual-payout` | Triggers an on-demand payout from the connected account's Stripe balance. Body: `{ account, amount, currency, description? }`. Requires the account's payout interval to be `manual`. |
| `POST` | `/admin/express-dashboard-link` | Creates a time-limited Express Dashboard login link for a connected account. Body: `{ account: string }`. Returns `{ url }`. |
| `GET` | `/health` | `{ status: "ok" }` |

**Known SDK gaps (stripe@16):** `disputes_list`, `issuing_cards_list`, and `payment_method_settings` are not yet typed in the Stripe Node SDK, so the `components` object in `/account-session` is cast as `any`. `rendering_options.template` on `invoice_creation` is also not typed and uses a `Record<string, unknown>` cast, as do `adaptive_pricing` and `optional_items` on the Checkout Session. Remove casts once the SDK catches up.

**Beta API version:** `payment_method_settings` is a private preview feature. The `/account-session` endpoint passes `apiVersion: "2024-06-20;embedded_connect_beta=v2"` as a per-request option to stripe-node so that Stripe accepts the component. Other endpoints use the default API version.

---

## Client architecture

### Auth / initialization flow

```
Page mounts
  └─ ConnectComponentWrapper
       └─ useStripeConnect(accountId)
            └─ loadConnectAndInitialize({
                 publishableKey,
                 fetchClientSecret: () => POST /account-session
               })
            → StripeConnectInstance
       └─ ConnectComponentsProvider connectInstance={instance}
            └─ <ConnectXxx />   ← Stripe renders in an iframe
```

Each page gets its own `AccountSession`. Sessions enable all components, so no per-component server changes are needed.

### Key files

- **`hooks/useStripeConnect.ts`** — React hook that initializes the Connect SDK. Re-runs when `accountId` changes. Appearance: `overlays: "dialog"`, `colorPrimary: "#625afa"`.
- **`components/ConnectComponentWrapper.tsx`** — Handles loading / error states + provides `ConnectComponentsProvider`. Every embedded-component page is just `<ConnectComponentWrapper><ConnectXxx /></ConnectComponentWrapper>`.
- **`components/EmbeddedCheckoutFlow.tsx`** — Multi-step form (config → Stripe Checkout iframe → success screen). Reads `?session_id` on the return URL to display session details. Configurator covers: product/pricing, customer info, payment methods, promotions, invoice creation (full `invoice_data`), custom fields, appearance/branding, and custom text.
- **`components/SeparateChargesFlow.tsx`** — Multi-step flow: config → `PaymentElement` (Stripe Elements) → redirect back → transfer. Transfer params are encoded into `return_url` query string so they survive the Stripe redirect.
- **`routes.ts`** — `ROUTES[]` array is the single source of truth for sidebar navigation and the Home page overview. Each entry has `path`, `label`, `section`, `category`, `description`.
- **`App.tsx`** — React Router `<Routes>` tree; one `<Route>` per page.

---

## All routes

### Section: Embedded Components

| Path | Stripe Component | Category |
|---|---|---|
| `/account-onboarding` | `ConnectAccountOnboarding` | Onboarding & Compliance |
| `/account-management` | `ConnectAccountManagement` | Onboarding & Compliance |
| `/notification-banner` | `ConnectNotificationBanner` | Onboarding & Compliance |
| `/payments` | `ConnectPayments` | Payments |
| `/payment-details?payment=pi_xxx` | `ConnectPaymentDetails` | Payments |
| `/disputes` | `ConnectDisputes` (disputes_list) | Payments |
| `/payment-method-settings` | `ConnectPaymentMethodSettings` | Payments |
| `/payouts` | `ConnectPayouts` | Payouts |
| `/payouts-list` | `ConnectPayoutsList` | Payouts |
| `/balances` | `ConnectBalances` | Payouts |
| `/tax-registrations` | `ConnectTaxRegistrations` | Tax |
| `/tax-settings` | `ConnectTaxSettings` | Tax |
| `/documents` | `ConnectDocuments` | Reporting |
| `/issuing-cards-list` | `ConnectIssuingCardsList` | Financial Services |

### Section: Payments

| Path | Component | Description |
|---|---|---|
| `/embedded-checkout` | `EmbeddedCheckoutFlow` | Destination charges via embedded Checkout; optional `on_behalf_of`. Full configurator: pricing, payment methods, promotions, invoice creation, custom fields, appearance. |
| `/separate-charges-transfers` | `SeparateChargesFlow` | Platform-level charge + post-payment transfer using `source_transaction`. |

### Section: Admin Actions

| Path | Component | Description |
|---|---|---|
| `/admin/disputes` | `AdminDisputes` | Create test disputes and simulate win/loss/inquiry outcomes. |
| `/admin/payout-schedule` | `AdminPayoutSchedule` | Manage the connected account's payout interval, delay days, and trigger manual payouts. |
| `/admin/express-dashboard` | `AdminExpressDashboard` | Generate a time-limited Express Dashboard login link for the connected account. |

---

## Not yet implemented / known gaps

| Item | Status | Notes |
|---|---|---|
| `issuing_cards_list` account session component | Missing | Route and page exist (`/issuing-cards-list`), but `issuing_cards_list` is not added to the `components` object in `/account-session` — it is only referenced in a comment. Add it to the components object once `stripe@16` types it (or add it inside the `as any` cast). |
| `issuing_cards_list` SDK types | Blocked on stripe@16 | Not yet typed; must be added inside the existing `as any` cast. |
| `rendering_options.template` on invoice_creation | Partial | Wired end-to-end but the field is not typed in `stripe@16`, so it uses a `Record<string, unknown>` cast on the server. Will resolve with a future SDK update. |
| Subscription invoice settings | Not implemented | For `mode: "subscription"`, Stripe always generates invoices but `subscription_data.invoice_settings` (custom fields, issuer, etc.) is not exposed in the UI. Currently the Invoice section shows a note and disables itself for subscription mode. |

---

## How to add a new embedded component

1. **Server** — add the component key to the `components` object inside `stripe.accountSessions.create()` in `server/index.ts`. (Skip if it's already covered by the `as any` cast and the existing all-enabled session.)

2. **Page** — create `client/src/pages/YourComponent.tsx`:
   ```tsx
   import { ConnectYourComponent } from "@stripe/react-connect-js";
   import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

   export default function YourComponent() {
     return (
       <ConnectComponentWrapper>
         <ConnectYourComponent />
       </ConnectComponentWrapper>
     );
   }
   ```

3. **Route** — add to `client/src/routes.ts` (`ROUTES[]`) and `client/src/App.tsx` (`<Route>`).

---

## Tech stack

| Layer | Stack |
|---|---|
| Server runtime | Node.js ≥ 18, `tsx` (no build step for dev) |
| Server framework | Express 4, TypeScript 5 |
| Stripe server SDK | `stripe@^16` |
| Client bundler | Vite 5 |
| Client framework | React 18, TypeScript 5 |
| Routing | React Router v6 |
| Stripe client SDKs | `@stripe/connect-js@3.4.5-preview.0`, `@stripe/react-connect-js@3.4.5-preview.0`, `@stripe/stripe-js@^8`, `@stripe/react-stripe-js@^5` |
