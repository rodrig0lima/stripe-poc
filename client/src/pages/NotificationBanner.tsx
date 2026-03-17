import { ConnectNotificationBanner } from "@stripe/react-connect-js";
import ConnectComponentWrapper from "../components/ConnectComponentWrapper";

export default function NotificationBanner() {
  return (
    <ConnectComponentWrapper>
      <ConnectNotificationBanner
        onNotificationsChange={(e) =>
          console.log("Notification count changed:", e.total)
        }
      />
    </ConnectComponentWrapper>
  );
}
