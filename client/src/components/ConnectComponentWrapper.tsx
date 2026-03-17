import { ReactNode } from "react";
import { ConnectComponentsProvider } from "@stripe/react-connect-js";
import { useStripeConnect } from "../hooks/useStripeConnect";
import "./ConnectComponentWrapper.css";

interface ConnectComponentWrapperProps {
  children: ReactNode;
}

/**
 * Wraps any Stripe embedded component with the ConnectComponentsProvider.
 * Reads the account ID from the VITE_STRIPE_ACCOUNT_ID env variable.
 */
export default function ConnectComponentWrapper({ children }: ConnectComponentWrapperProps) {
  const accountId = import.meta.env.VITE_STRIPE_ACCOUNT_ID;
  const { stripeConnectInstance, error } = useStripeConnect(accountId);

  if (!accountId) {
    return (
      <div className="wrapper-notice wrapper-error">
        <strong>Missing configuration:</strong> Set <code>VITE_STRIPE_ACCOUNT_ID</code> in your{" "}
        <code>client/.env</code> file.
      </div>
    );
  }

  if (error) {
    return (
      <div className="wrapper-notice wrapper-error">
        <strong>Error:</strong> {error}
      </div>
    );
  }

  if (!stripeConnectInstance) {
    return <div className="wrapper-notice wrapper-loading">Initializing Stripe Connect…</div>;
  }

  return (
    <ConnectComponentsProvider connectInstance={stripeConnectInstance}>
      {children}
    </ConnectComponentsProvider>
  );
}
