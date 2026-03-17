import { ConnectPayoutsList } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function PayoutsList() {
  return (
    <ConnectComponentWrapper>
      <ConnectPayoutsList />
    </ConnectComponentWrapper>
  );
}
