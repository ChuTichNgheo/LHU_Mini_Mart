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
