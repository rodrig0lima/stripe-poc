import { ConnectAccountManagement } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function AccountManagement() {
  return (
    <ConnectComponentWrapper>
      <ConnectAccountManagement />
    </ConnectComponentWrapper>
  );
}
