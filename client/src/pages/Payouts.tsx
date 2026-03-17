import { ConnectPayouts } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function Payouts() {
  return (
    <ConnectComponentWrapper>
      <ConnectPayouts />
    </ConnectComponentWrapper>
  );
}
