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
          backgroundColor: "#EDF3FA",
          padding: "56px",
          fontFamily: "sans-serif",
          color: "#16213E",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span
            style={{
              backgroundColor: "#16213E",
              color: "#FAF9F5",
              padding: "10px 22px",
              borderRadius: "16px",
              fontSize: "26px",
              fontWeight: 900,
            }}
          >
            LHU MINI MART
          </span>
          <span
            style={{
              backgroundColor: "#FEF6E7",
              color: "#9A5E0A",
              border: "2px solid #F6DCA8",
              padding: "8px 20px",
              borderRadius: "999px",
              fontSize: "20px",
              fontWeight: 800,
            }}
          >
            ĐẠI HỌC LẠC HỒNG · 9 CƠ SỞ
          </span>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#FAF9F5",
            border: "3px solid #D8E2EE",
            borderRadius: "36px",
            padding: "46px",
            gap: "18px",
          }}
        >
          <span style={{ fontSize: "54px", fontWeight: 900, lineHeight: 1.15 }}>
            Giá gốc tại quán · Giao tận 9 cơ sở LHU
          </span>
          <span style={{ fontSize: "26px", color: "#52607A", lineHeight: 1.4 }}>
            Cơm quán đối tác 0% đội giá · Kho tiện ích phòng thi · Góc Khởi nghiệp Sinh viên LHU ·
            Nhận nhanh Trạm Ngăn A–F.
          </span>
          <div style={{ display: "flex", gap: "16px", marginTop: "8px" }}>
            <span
              style={{
                backgroundColor: "#D85A2A",
                color: "#FFFFFF",
                padding: "10px 22px",
                borderRadius: "999px",
                fontSize: "22px",
                fontWeight: 800,
              }}
            >
              Ship chỉ từ 3.000đ/đợt
            </span>
            <span
              style={{
                backgroundColor: "#EAF6F4",
                color: "#175F58",
                padding: "10px 22px",
                borderRadius: "999px",
                fontSize: "22px",
                fontWeight: 800,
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
