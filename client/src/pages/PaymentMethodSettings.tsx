import { ConnectPaymentMethodSettings } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function PaymentMethodSettings() {
  return (
    <ConnectComponentWrapper>
      <ConnectPaymentMethodSettings />
    </ConnectComponentWrapper>
  );
}
