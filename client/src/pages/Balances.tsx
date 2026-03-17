import { ConnectBalances } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function Balances() {
  return (
    <ConnectComponentWrapper>
      <ConnectBalances />
    </ConnectComponentWrapper>
  );
}
