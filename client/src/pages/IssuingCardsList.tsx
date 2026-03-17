import { ConnectIssuingCardsList } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function IssuingCardsList() {
  return (
    <ConnectComponentWrapper>
      <ConnectIssuingCardsList />
    </ConnectComponentWrapper>
  );
}
