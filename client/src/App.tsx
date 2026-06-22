import { BrowserRouter, Routes, Route } from "react-router-dom";
import Layout from "./components/Layout";

import Home from "./pages/Home";
import AccountOnboarding from "./pages/AccountOnboarding";
import AccountManagement from "./pages/AccountManagement";
import NotificationBanner from "./pages/NotificationBanner";
import Payments from "./pages/Payments";
import PaymentDetails from "./pages/PaymentDetails";
import DisputesList from "./pages/DisputesList";
import Payouts from "./pages/Payouts";
import PayoutsList from "./pages/PayoutsList";
import Balances from "./pages/Balances";
import TaxRegistrations from "./pages/TaxRegistrations";
import TaxSettings from "./pages/TaxSettings";
import Documents from "./pages/Documents";
import IssuingCardsList from "./pages/IssuingCardsList";
import EmbeddedCheckout from "./pages/EmbeddedCheckout";
import SeparateChargesTransfers from "./pages/SeparateChargesTransfers";
import PaymentMethodSettings from "./pages/PaymentMethodSettings";
import ReportingChart from "./pages/ReportingChart";
import AdminDisputes from "./pages/AdminDisputes";
import AdminPayoutSchedule from "./pages/AdminPayoutSchedule";
import AdminExpressDashboard from "./pages/AdminExpressDashboard";

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<Home />} />

          {/* Onboarding & Compliance */}
          <Route path="/account-onboarding" element={<AccountOnboarding />} />
          <Route path="/account-management" element={<AccountManagement />} />
          <Route path="/notification-banner" element={<NotificationBanner />} />

          {/* Payments */}
          <Route path="/payments" element={<Payments />} />
          <Route path="/payment-details" element={<PaymentDetails />} />
          <Route path="/disputes" element={<DisputesList />} />
          <Route path="/payment-method-settings" element={<PaymentMethodSettings />} />

          {/* Payouts */}
          <Route path="/payouts" element={<Payouts />} />
          <Route path="/payouts-list" element={<PayoutsList />} />
          <Route path="/balances" element={<Balances />} />

          {/* Tax */}
          <Route path="/tax-registrations" element={<TaxRegistrations />} />
          <Route path="/tax-settings" element={<TaxSettings />} />

          {/* Reporting */}
          <Route path="/documents" element={<Documents />} />
          <Route path="/reporting-chart" element={<ReportingChart />} />

          {/* Financial Services */}
          <Route path="/issuing-cards-list" element={<IssuingCardsList />} />

          {/* Payments — Charge Types */}
          <Route path="/embedded-checkout" element={<EmbeddedCheckout />} />
          <Route path="/separate-charges-transfers" element={<SeparateChargesTransfers />} />

          {/* Admin Actions */}
          <Route path="/admin/disputes" element={<AdminDisputes />} />
          <Route path="/admin/payout-schedule" element={<AdminPayoutSchedule />} />
          <Route path="/admin/express-dashboard" element={<AdminExpressDashboard />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
