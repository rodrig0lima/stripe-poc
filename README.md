# Stripe Embedded Components POC

A proof-of-concept project that demonstrates [Stripe Connect Embedded Components](https://docs.stripe.com/connect/get-started-connect-embedded-components) in a React app. Each embedded component is accessible on its own dedicated route.

---

## Project Structure

```
stripe-poc/
├── client/          # Vite + React frontend
│   ├── src/
│   │   ├── components/      # Layout, ConnectComponentWrapper
│   │   ├── hooks/           # useStripeConnect — initializes loadConnectAndInitialize
│   │   ├── pages/           # One page per embedded component
│   │   ├── routes.js        # Central route definitions
│   │   └── App.jsx          # React Router setup
│   ├── .env                 # Your local env vars (gitignored)
│   ├── .env.example         # Template — copy to .env
│   └── package.json
│
├── server/          # Express backend
│   ├── index.js             # POST /account-session endpoint
│   ├── .env                 # Your local env vars (gitignored)
│   ├── .env.example         # Template — copy to .env
│   └── package.json
│
└── README.md
```

---

## Prerequisites

- **Node.js** ≥ 18
- A **Stripe account** with Connect enabled
- At least one **connected account** (`acct_xxx`) to test against
- Stripe **test mode** API keys (recommended for development)

---

## Setup

### 1. Clone / enter the project

```bash
cd stripe-poc
```

### 2. Configure the server

```bash
cd server
cp .env.example .env
```

Edit `server/.env`:

| Variable | Description |
|---|---|
| `STRIPE_SECRET_KEY` | Your Stripe **secret** key (`sk_test_...`) |
| `CLIENT_ORIGIN` | The frontend origin for CORS (default: `http://localhost:5173`) |
| `PORT` | Port for the Express server (default: `3001`) |

```env
STRIPE_SECRET_KEY=sk_test_YOUR_SECRET_KEY_HERE
CLIENT_ORIGIN=http://localhost:5173
PORT=3001
```

Install dependencies and start the server:

```bash
npm install
npm run dev
```

The server will be available at `http://localhost:3001`.

### 3. Configure the client

```bash
cd ../client
cp .env.example .env
```

Edit `client/.env`:

| Variable | Description |
|---|---|
| `VITE_STRIPE_PUBLISHABLE_KEY` | Your Stripe **publishable** key (`pk_test_...`) |
| `VITE_STRIPE_ACCOUNT_ID` | The connected account ID to load components for (`acct_...`) |
| `VITE_SERVER_URL` | URL of the Express backend (default: `http://localhost:3001`) |

```env
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_YOUR_PUBLISHABLE_KEY_HERE
VITE_STRIPE_ACCOUNT_ID=acct_YOUR_CONNECTED_ACCOUNT_ID
VITE_SERVER_URL=http://localhost:3001
```

Install dependencies and start the client:

```bash
npm install
npm run dev
```

The app will be available at `http://localhost:5173`.

---

## Finding Your Keys

1. Go to the [Stripe Dashboard](https://dashboard.stripe.com/test/apikeys)
2. Copy the **Publishable key** (`pk_test_...`) → `VITE_STRIPE_PUBLISHABLE_KEY`
3. Copy the **Secret key** (`sk_test_...`) → `STRIPE_SECRET_KEY`
4. To get a connected account ID, go to **Connect → Accounts** and copy any `acct_...` ID → `VITE_STRIPE_ACCOUNT_ID`

---

## Available Routes

| Route | Component | Category |
|---|---|---|
| `/` | Home (component overview) | — |
| `/account-onboarding` | ConnectAccountOnboarding | Onboarding & Compliance |
| `/account-management` | ConnectAccountManagement | Onboarding & Compliance |
| `/notification-banner` | ConnectNotificationBanner | Onboarding & Compliance |
| `/payments` | ConnectPayments | Payments |
| `/payment-details?payment=pi_xxx` | ConnectPaymentDetails | Payments |
| `/disputes` | ConnectDisputes | Payments |
| `/payouts` | ConnectPayouts | Payouts |
| `/payouts-list` | ConnectPayoutsList | Payouts |
| `/balances` | ConnectBalances | Payouts |
| `/tax-registrations` | ConnectTaxRegistrations | Tax |
| `/tax-settings` | ConnectTaxSettings | Tax |
| `/documents` | ConnectDocuments | Reporting |
| `/issuing-cards-list` | ConnectIssuingCardsList | Financial Services |

> **Note:** The `/payment-details` route requires a `?payment=pi_xxx` query parameter with a valid Payment Intent ID.

---

## How It Works

```
Browser                          Express Server              Stripe API
  │                                    │                          │
  │  1. Mount component page           │                          │
  │  2. useStripeConnect hook          │                          │
  │     calls fetchClientSecret  ──────┤ POST /account-session    │
  │                                    ├──────────────────────────► AccountSessions.create()
  │                                    ◄──────────────────────────┤ { client_secret }
  │  ◄── client_secret ────────────────┤                          │
  │                                    │                          │
  │  3. loadConnectAndInitialize()     │                          │
  │     with publishableKey +          │                          │
  │     client_secret                  │                          │
  │                                    │                          │
  │  4. ConnectComponentsProvider      │                          │
  │     wraps the embedded component   │                          │
  │                                    │                          │
  │  5. Stripe renders the component   │                          │
  │     inside an iframe               │                          │
```

Each page initializes a fresh `loadConnectAndInitialize` instance backed by its own `AccountSession`. The session enables **all components** so any route works without changing the server config.

---

## Adding a New Component

1. **Enable the component on the server** — add it to the `components` object in `server/index.js` under the `accountSessions.create()` call.

2. **Create a page** — add a file in `client/src/pages/YourComponent.jsx`:
   ```jsx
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

3. **Register the route** — add an entry to `client/src/routes.js` (for the sidebar/home) and a `<Route>` in `client/src/App.jsx`.

---

## Useful Links

- [Stripe Connect Embedded Components — Getting Started](https://docs.stripe.com/connect/get-started-connect-embedded-components)
- [Supported Embedded Components](https://docs.stripe.com/connect/supported-embedded-components)
- [@stripe/react-connect-js on npm](https://www.npmjs.com/package/@stripe/react-connect-js)
- [AccountSessions API Reference](https://docs.stripe.com/api/account_sessions/create)
