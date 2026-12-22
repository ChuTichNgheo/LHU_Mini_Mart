import { useEffect, useState } from "react";
import { LoginScreen } from "./components/LoginScreen";
import { ManagementLayout, type AdminSection } from "./components/ManagementLayout";
import { AllocationConfigPage } from "./features/allocation/AllocationConfigPage";
import { CmsSeoStudioPage } from "./features/cms-seo/CmsSeoStudioPage";
import { AdminDashboardPage, AdminMapPage } from "./features/dashboard/AdminDashboardPage";
import { DeliveriesDispatchPage } from "./features/deliveries/DeliveriesDispatchPage";
import { DevConsolePage } from "./features/dev-console/DevConsolePage";
import { FinanceSettlementPage } from "./features/finance/FinanceSettlementPage";
import { InventoryPage } from "./features/inventory/InventoryPage";
import { ModerationStudioPage } from "./features/moderation/ModerationStudioPage";
import { PromotionsPage } from "./features/promotions/PromotionsPage";
import { ShipperPortalPage } from "./features/shipper-portal/ShipperPortalPage";
import { VendorPortalPage } from "./features/vendor-portal/VendorPortalPage";
import { VendorsManagePage } from "./features/vendors/VendorsManagePage";
import { AdminOpsProvider } from "./lib/admin-ops-context";
import { AuthProvider, IS_SANDBOX_ALLOWED, useAuth } from "./lib/auth-context";
import { FeatureFlagsProvider, useFeatureFlags } from "./lib/feature-flags-context";

function ManagementRouter() {
  const { session, isVerifyingSession } = useAuth();
  const { flags } = useFeatureFlags();
  const [adminSection, setAdminSection] = useState<AdminSection>("orders");

  // Nếu feature flag bị tắt khiến mục đang mở ẩn đi, tự quay về trang chủ Điều phối Đơn hàng
  useEffect(() => {
    if (
      (adminSection === "campus-map" && !flags.enable_admin_map_home) ||
      (adminSection === "moderation" && !flags.enable_student_shop && !flags.enable_reviews) ||
      (adminSection === "promotions" && !flags.enable_promotions) ||
      (adminSection === "cms-seo" && !flags.enable_blog_cms)
    ) {
      setAdminSection("orders");
    }
  }, [adminSection, flags]);

  if (isVerifyingSession) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F5F7FA] px-4 text-[#111827]">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#E2E8F0] border-t-[#0A4396]" />
        <p className="mt-3 text-sm font-medium text-[#64748B]">
          Đang xác thực phiên đăng nhập...
        </p>
      </main>
    );
  }

  const hasValidSession =
    session !== null &&
    (IS_SANDBOX_ALLOWED
      ? session.isSandboxMode || Boolean(session.accessToken)
      : !session.isSandboxMode && Boolean(session.accessToken));

  if (!hasValidSession) {
    return <LoginScreen />;
  }

  return (
    <ManagementLayout
      activeAdminSection={adminSection}
      onSelectAdminSection={setAdminSection}
    >
      {session.user.role === "VENDOR" && <VendorPortalPage />}

      {session.user.role === "SHIPPER" && <ShipperPortalPage />}

      {session.user.role === "ADMIN" && adminSection === "orders" && <AdminDashboardPage />}
      {session.user.role === "ADMIN" &&
        adminSection === "campus-map" &&
        flags.enable_admin_map_home && <AdminMapPage />}
      {session.user.role === "ADMIN" &&
        adminSection === "moderation" &&
        (flags.enable_student_shop || flags.enable_reviews) && <ModerationStudioPage />}
      {session.user.role === "ADMIN" && adminSection === "cms-seo" && flags.enable_blog_cms && (
        <CmsSeoStudioPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "allocation" && (
        <AllocationConfigPage onOpenDeliveries={() => setAdminSection("deliveries")} />
      )}
      {session.user.role === "ADMIN" && adminSection === "deliveries" && (
        <DeliveriesDispatchPage onBackToAllocation={() => setAdminSection("allocation")} />
      )}
      {session.user.role === "ADMIN" && adminSection === "inventory" && <InventoryPage />}
      {session.user.role === "ADMIN" && adminSection === "vendors" && <VendorsManagePage />}
      {session.user.role === "ADMIN" && adminSection === "promotions" && flags.enable_promotions && (
        <PromotionsPage />
      )}
      {session.user.role === "ADMIN" && adminSection === "finance" && <FinanceSettlementPage />}
      {session.user.role === "ADMIN" && adminSection === "dev-console" && <DevConsolePage />}
    </ManagementLayout>
  );
}

export function App() {
  return (
    <AuthProvider>
      <FeatureFlagsProvider>
        <AdminOpsProvider>
          <ManagementRouter />
        </AdminOpsProvider>
      </FeatureFlagsProvider>
    </AuthProvider>
  );
}

export default App;
