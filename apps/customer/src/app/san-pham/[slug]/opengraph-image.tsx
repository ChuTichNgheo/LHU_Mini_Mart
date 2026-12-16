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
          backgroundColor: "#EDF3FA",
          padding: "56px",
          fontFamily: "sans-serif",
          color: "#16213E",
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
                backgroundColor: "#16213E",
                color: "#FAF9F5",
                padding: "8px 18px",
                borderRadius: "14px",
              }}
            >
              LHU MINI MART
            </span>
            <span style={{ color: "#52607A", fontSize: "22px" }}>0% ĐỘI GIÁ · 9 CƠ SỞ LHU</span>
          </div>
          <span
            style={{
              backgroundColor: "#FEF6E7",
              color: "#9A5E0A",
              border: "2px solid #F6DCA8",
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
            backgroundColor: "#FAF9F5",
            border: "3px solid #D8E2EE",
            borderRadius: "36px",
            padding: "44px",
            gap: "18px",
          }}
        >
          <span style={{ fontSize: "22px", fontWeight: 700, color: "#52607A" }}>
            {vendorName}
          </span>
          <span style={{ fontSize: "54px", fontWeight: 900, lineHeight: 1.15 }}>{name}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "24px", marginTop: "8px" }}>
            <span style={{ fontSize: "52px", fontWeight: 900, color: "#D85A2A" }}>{price}</span>
            <span
              style={{
                backgroundColor: "#16213E",
                color: "#FAF9F5",
                padding: "12px 26px",
                borderRadius: "999px",
                fontSize: "24px",
                fontWeight: 700,
              }}
            >
              Đặt ngay đợt 11:30 →
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
