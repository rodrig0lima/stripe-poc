import { ConnectDisputesList } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function DisputesList() {
  return (
    <ConnectComponentWrapper>
      <ConnectDisputesList />
    </ConnectComponentWrapper>
  );
}
