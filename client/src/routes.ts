export const SECTIONS = ["Embedded Components", "Payments", "Admin Actions"] as const;
export type Section = (typeof SECTIONS)[number];

export interface RouteDefinition {
  path: string;
  label: string;
  section: Section;
  category: string;
  description: string;
}

export const ROUTES: RouteDefinition[] = [
  // Embedded Components — Onboarding & Compliance
  {
    path: "/account-onboarding",
    label: "Account Onboarding",
    section: "Embedded Components",
    category: "Onboarding & Compliance",
    description: "Guide connected accounts through the Stripe onboarding flow.",
  },
  {
    path: "/account-management",
    label: "Account Management",
    section: "Embedded Components",
    category: "Onboarding & Compliance",
    description: "Let connected accounts edit their account details.",
  },
  {
    path: "/notification-banner",
    label: "Notification Banner",
    section: "Embedded Components",
    category: "Onboarding & Compliance",
    description: "Display required actions and compliance notifications.",
  },

  // Embedded Components — Payments
  {
    path: "/payments",
    label: "Payments",
    section: "Embedded Components",
    category: "Payments",
    description: "List payments with export, refund, and dispute capabilities.",
  },
  {
    path: "/payment-details",
    label: "Payment Details",
    section: "Embedded Components",
    category: "Payments",
    description: "Manage disputes and refunds for a specific payment.",
  },
  {
    path: "/disputes",
    label: "Disputes List",
    section: "Embedded Components",
    category: "Payments",
    description: "View and manage all disputes for the connected account.",
  },

  // Embedded Components — Payouts
  {
    path: "/payouts",
    label: "Payouts",
    section: "Embedded Components",
    category: "Payouts",
    description: "Show balance and enable payout operations.",
  },
  {
    path: "/payouts-list",
    label: "Payouts List",
    section: "Embedded Components",
    category: "Payouts",
    description: "Filterable payout history for the connected account.",
  },
  {
    path: "/balances",
    label: "Balances",
    section: "Embedded Components",
    category: "Payouts",
    description: "Display balance information with instant payout support.",
  },

  // Embedded Components — Tax
  {
    path: "/tax-registrations",
    label: "Tax Registrations",
    section: "Embedded Components",
    category: "Tax",
    description: "Manage tax registration data for the connected account.",
  },
  {
    path: "/tax-settings",
    label: "Tax Settings",
    section: "Embedded Components",
    category: "Tax",
    description: "Set up and configure Stripe Tax.",
  },

  // Embedded Components — Reporting
  {
    path: "/documents",
    label: "Documents",
    section: "Embedded Components",
    category: "Reporting",
    description: "Access downloadable reports and documents.",
  },
  {
    path: "/reporting-chart",
    label: "Reporting Chart",
    section: "Embedded Components",
    category: "Reporting",
    description: "Interactive chart for net volume or gross volume with configurable date range and granularity.",
  },

  // Embedded Components — Payments (continued)
  {
    path: "/payment-method-settings",
    label: "Payment Method Settings",
    section: "Embedded Components",
    category: "Payments",
    description: "Configure which payment methods are enabled for the connected account.",
  },

  // Embedded Components — Financial Services
  {
    path: "/issuing-cards-list",
    label: "Issuing Cards List",
    section: "Embedded Components",
    category: "Financial Services",
    description: "Display and manage issued cards (requires Stripe Issuing).",
  },

  // Payments — Charge Types
  {
    path: "/embedded-checkout",
    label: "Embedded Checkout",
    section: "Payments",
    category: "Charge Types",
    description: "Destination charges via an embedded Stripe Checkout form, with optional on_behalf_of.",
  },
  {
    path: "/separate-charges-transfers",
    label: "Separate Charges and Transfers",
    section: "Payments",
    category: "Charge Types",
    description: "Create charges on the platform and transfer funds to connected accounts separately.",
  },

  // Admin Actions — Disputes
  {
    path: "/admin/disputes",
    label: "Dispute Simulator",
    section: "Admin Actions",
    category: "Disputes",
    description: "Create test disputes and simulate winning, losing, or inquiry outcomes.",
  },

  // Admin Actions — Payouts
  {
    path: "/admin/payout-schedule",
    label: "Payout Schedule",
    section: "Admin Actions",
    category: "Payouts",
    description: "Manage the connected account's payout interval, delay days, and trigger manual payouts.",
  },

  // Admin Actions — Express Dashboard
  {
    path: "/admin/express-dashboard",
    label: "Express Dashboard",
    section: "Admin Actions",
    category: "Express Dashboard",
    description: "Generate a time-limited Express Dashboard login link for the connected account.",
  },
];
