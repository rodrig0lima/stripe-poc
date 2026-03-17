import { ConnectPaymentDetails } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

/**
 * PaymentDetails requires a specific payment ID.
 * Pass it as a query param: /payment-details?payment=pi_xxx
 */
export default function PaymentDetails() {
  const params = new URLSearchParams(window.location.search);
  const paymentId = params.get("payment");

  if (!paymentId) {
    return (
      <div style={{ padding: "20px", color: "#697386", fontSize: "14px" }}>
        No payment ID provided. Append <code>?payment=pi_xxx</code> to the URL.
      </div>
    );
  }

  return (
    <ConnectComponentWrapper>
      <ConnectPaymentDetails
        payment={paymentId}
        onClose={() => console.log("Payment details closed")}
      />
    </ConnectComponentWrapper>
  );
}
