import { ImageResponse } from "next/og";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function RootOpenGraphImage() {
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
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <svg width="56" height="56" viewBox="0 0 150 150" fill="none">
              <rect width="150" height="150" rx="33" fill="#0A4396" />
              <path
                d="M58.5 60.5V51.5C58.5 42.387 65.887 35 75 35C84.113 35 91.5 42.387 91.5 51.5V60.5"
                stroke="#FFFFFF"
                strokeWidth="9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M42.5 60.5H107.5L101.4 106.5C100.65 111.7 96.2 115.5 90.95 115.5H59.05C53.8 115.5 49.35 111.7 48.6 106.5L42.5 60.5Z"
                stroke="#FFFFFF"
                strokeWidth="9"
                strokeLinejoin="round"
              />
              <circle cx="112.5" cy="37.5" r="14" fill="#FFD600" />
            </svg>
            <span
              style={{
                backgroundColor: "#0A4396",
                color: "#FFFFFF",
                padding: "10px 22px",
                borderRadius: "16px",
                fontSize: "26px",
                fontWeight: 800,
              }}
            >
              LHU MINI MART
            </span>
          </div>
          <span
            style={{
              backgroundColor: "#EBF3FF",
              color: "#0A4396",
              border: "2px solid #BFDBFE",
              padding: "8px 20px",
              borderRadius: "999px",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            ĐẠI HỌC LẠC HỒNG · 9 CƠ SỞ
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#FFFFFF",
            border: "2px solid #E5E7EB",
            borderRadius: "32px",
            padding: "46px",
            gap: "18px",
          }}
        >
          <span style={{ fontSize: "54px", fontWeight: 800, lineHeight: 1.15, color: "#111827" }}>
            Siêu thị &amp; Đồ ăn Sinh viên LHU
          </span>
          <span style={{ fontSize: "26px", color: "#64748B", lineHeight: 1.4 }}>
            Cơm quán đối tác 0% đội giá · Nước uống, ăn vặt &amp; đồ học tập · Nhận nhanh tại Trạm
            Ngăn A–F.
          </span>
          <div style={{ display: "flex", gap: "16px", marginTop: "8px" }}>
            <span
              style={{
                backgroundColor: "#0A4396",
                color: "#FFFFFF",
                padding: "10px 22px",
                borderRadius: "999px",
                fontSize: "22px",
                fontWeight: 700,
              }}
            >
              Ship chỉ 3.000đ/đợt
            </span>
            <span
              style={{
                backgroundColor: "#EBF3FF",
                color: "#0A4396",
                padding: "10px 22px",
                borderRadius: "999px",
                fontSize: "22px",
                fontWeight: 700,
              }}
            >
              Ẩn MSSV · Privacy-by-Design
            </span>
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
