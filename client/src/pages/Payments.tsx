import { ConnectPayments } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function Payments() {
  return (
    <ConnectComponentWrapper>
      <ConnectPayments />
    </ConnectComponentWrapper>
  );
}
