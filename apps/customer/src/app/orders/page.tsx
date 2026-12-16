import type { Metadata } from "next";
import { OrdersView } from "@/features/orders/orders-view";

export const metadata: Metadata = {
  title: "Đơn hàng của bạn",
  robots: { index: false, follow: false },
};

export default function OrdersPage() {
  return <OrdersView />;
}
