import { useState, useEffect } from "react";
import { loadConnectAndInitialize, StripeConnectInstance } from "@stripe/connect-js";

interface UseStripeConnectResult {
  stripeConnectInstance: StripeConnectInstance | null;
  error: string | null;
}

/**
 * Initializes the Stripe Connect instance for a given connected account.
 * Fetches a fresh AccountSession client_secret from the backend each time
 * the component mounts (or whenever `accountId` changes).
 */
export function useStripeConnect(accountId: string | undefined): UseStripeConnectResult {
  const [stripeConnectInstance, setStripeConnectInstance] = useState<StripeConnectInstance | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!accountId) return;

    const publishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
    const serverUrl = import.meta.env.VITE_SERVER_URL || "http://localhost:3001";

    const fetchClientSecret = async (): Promise<string> => {
      const response = await fetch(`${serverUrl}/account-session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: accountId }),
      });

      if (!response.ok) {
        const { error: message } = (await response.json()) as { error: string };
        throw new Error(message || "Failed to fetch account session.");
      }

      const { client_secret } = (await response.json()) as { client_secret: string };
      return client_secret;
    };

    try {
      const instance = loadConnectAndInitialize({
        publishableKey,
        fetchClientSecret,
        appearance: {
          overlays: "dialog",
          variables: {
            colorPrimary: "#625afa",
          },
        },
      });
      setStripeConnectInstance(instance);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      setError(message);
    }
  }, [accountId]);

  return { stripeConnectInstance, error };
}
