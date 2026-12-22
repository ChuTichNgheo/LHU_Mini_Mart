import { ImageResponse } from "next/og";
import { formatVnd } from "@/features/cart/cart-logic";
import { fetchProductDetailBySlug } from "@/lib/seo-server";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function ProductOgImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await fetchProductDetailBySlug(slug);
  const name = data?.detail.product.name ?? "LHU Mini Mart";
  const price = data ? formatVnd(data.detail.product.base_price) : "Giá gốc tại quán";
  const vendorName = data?.detail.vendor.name ?? "9 cơ sở Đại học Lạc Hồng";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#F5F7FA",
          padding: "56px",
          fontFamily: "sans-serif",
          color: "#111827",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "14px",
              fontSize: "26px",
              fontWeight: 800,
            }}
          >
            <span
              style={{
                backgroundColor: "#0A4396",
                color: "#FFFFFF",
                padding: "8px 18px",
                borderRadius: "14px",
              }}
            >
              LHU MINI MART
            </span>
            <span style={{ color: "#64748B", fontSize: "22px" }}>0% ĐỘI GIÁ · 9 CƠ SỞ LHU</span>
          </div>
          <span
            style={{
              backgroundColor: "#EBF3FF",
              color: "#0A4396",
              border: "2px solid #BFDBFE",
              padding: "8px 18px",
              borderRadius: "999px",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            GIAO TRẠM NGĂN A–F
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#FFFFFF",
            border: "2px solid #E5E7EB",
            borderRadius: "32px",
            padding: "44px",
            gap: "18px",
          }}
        >
          <span style={{ fontSize: "22px", fontWeight: 600, color: "#64748B" }}>
            {vendorName}
          </span>
          <span style={{ fontSize: "54px", fontWeight: 800, lineHeight: 1.15, color: "#111827" }}>
            {name}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "24px", marginTop: "8px" }}>
            <span style={{ fontSize: "52px", fontWeight: 800, color: "#0A4396" }}>{price}</span>
            <span
              style={{
                backgroundColor: "#0A4396",
                color: "#FFFFFF",
                padding: "12px 26px",
                borderRadius: "999px",
                fontSize: "24px",
                fontWeight: 700,
              }}
            >
              Đặt ngay đợt trưa →
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
