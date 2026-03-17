import { ConnectAccountOnboarding } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function AccountOnboarding() {
  return (
    <ConnectComponentWrapper>
      <ConnectAccountOnboarding
        onExit={() => console.log("Account onboarding exited")}
      />
    </ConnectComponentWrapper>
  );
}
