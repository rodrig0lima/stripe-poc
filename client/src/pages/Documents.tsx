import { ConnectDocuments } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function Documents() {
  return (
    <ConnectComponentWrapper>
      <ConnectDocuments />
    </ConnectComponentWrapper>
  );
}
