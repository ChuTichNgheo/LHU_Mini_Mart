import { useState } from "react";
import { LoginScreen } from "./components/LoginScreen";
import { ManagementLayout, type AdminSection } from "./components/ManagementLayout";
import { AllocationConfigPage } from "./features/allocation/AllocationConfigPage";
import { CmsSeoStudioPage } from "./features/cms-seo/CmsSeoStudioPage";
import { AdminDashboardPage } from "./features/dashboard/AdminDashboardPage";
import { DeliveriesDispatchPage } from "./features/deliveries/DeliveriesDispatchPage";
import { DevConsolePage } from "./features/dev-console/DevConsolePage";
import { FinanceSettlementPage } from "./features/finance/FinanceSettlementPage";
import { InventoryPage } from "./features/inventory/InventoryPage";
import { ModerationStudioPage } from "./features/moderation/ModerationStudioPage";
import { PromotionsPage } from "./features/promotions/PromotionsPage";
import { ShipperPortalPage } from "./features/shipper-portal/ShipperPortalPage";
import { VendorPortalPage } from "./features/vendor-portal/VendorPortalPage";
import { VendorsManagePage } from "./features/vendors/VendorsManagePage";
import { AuthProvider, useAuth } from "./lib/auth-context";

function ManagementRouter() {
  const { session } = useAuth();
  const [adminSection, setAdminSection] = useState<AdminSection>("map-dashboard");

  if (!session) {
    return <LoginScreen />;
  }

  return (
    <ManagementLayout
      activeAdminSection={adminSection}
      onSelectAdminSection={setAdminSection}
    >
      {session.user.role === "VENDOR" && <VendorPortalPage />}

      {session.user.role === "SHIPPER" && <ShipperPortalPage />}

      {session.user.role === "ADMIN" && adminSection === "map-dashboard" && (
        <AdminDashboardPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "moderation" && (
        <ModerationStudioPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "cms-seo" && (
        <CmsSeoStudioPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "allocation" && (
        <AllocationConfigPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "deliveries" && (
        <DeliveriesDispatchPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "inventory" && <InventoryPage />}
      {session.user.role === "ADMIN" && adminSection === "vendors" && <VendorsManagePage />}
      {session.user.role === "ADMIN" && adminSection === "promotions" && <PromotionsPage />}
      {session.user.role === "ADMIN" && adminSection === "finance" && (
        <FinanceSettlementPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "dev-console" && (
        <DevConsolePage />
      )}
    </ManagementLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <ManagementRouter />
    </AuthProvider>
  );
}

export default App;
