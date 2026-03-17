import { ConnectTaxSettings } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function TaxSettings() {
  return (
    <ConnectComponentWrapper>
      <ConnectTaxSettings />
    </ConnectComponentWrapper>
  );
}
