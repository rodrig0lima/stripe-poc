import { ConnectTaxRegistrations } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function TaxRegistrations() {
  return (
    <ConnectComponentWrapper>
      <ConnectTaxRegistrations />
    </ConnectComponentWrapper>
  );
}
