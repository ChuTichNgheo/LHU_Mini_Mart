"use client";

import type { Campus, CampusShortCode } from "@lhu-mini-mart/shared-types";
import { CheckCircle2, ExternalLink, Lock, MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { useApiClient } from "@/components/api-provider";
import { useCart } from "@/features/cart/cart-context";
import { FALLBACK_CAMPUSES } from "@/features/products/fallback-catalog-data";

interface CampusNodePos {
  code: CampusShortCode;
  label: string;
  zoneHint: string;
  x: number;
  y: number;
}

// Bố trí tọa độ cách đường chính (y ~ 126) đủ thoáng để chữ không bao giờ đè lên đường kẻ
const CAMPUS_SVG_NODES: readonly CampusNodePos[] = [
  { code: "1", label: "Cơ sở 1", zoneHint: "Vùng B", x: 68, y: 66 },
  { code: "2", label: "Cơ sở 2", zoneHint: "Vùng B", x: 152, y: 50 },
  { code: "3", label: "Cơ sở 3", zoneHint: "Vùng A", x: 246, y: 64 },
  { code: "D", label: "Xưởng D", zoneHint: "Vùng A", x: 342, y: 64 },
  { code: "K", label: "KTX K", zoneHint: "Vùng A", x: 288, y: 170 },
  { code: "4", label: "Cơ sở 4", zoneHint: "Tạm khóa", x: 102, y: 172 },
  { code: "5", label: "Cơ sở 5", zoneHint: "Tạm khóa", x: 194, y: 172 },
  { code: "6", label: "Cơ sở 6", zoneHint: "Tạm khóa", x: 76, y: 234 },
  { code: "T", label: "Trung tâm T", zoneHint: "Tạm khóa", x: 348, y: 230 },
];

export function CampusMiniMap() {
  const api = useApiClient();
  const { selectedCampusId, setSelectedCampusId } = useCart();
  const [campuses, setCampuses] = useState<Campus[]>(FALLBACK_CAMPUSES);

  useEffect(() => {
    let active = true;
    api
      .listCampuses()
      .then((list) => {
        if (active) setCampuses(list);
      })
      .catch(() => {
        // Giữ nguyên dữ liệu cơ sở mặc định khi mất kết nối
      });
    return () => {
      active = false;
    };
  }, [api]);

  const campusByCode = new Map<string, Campus>(campuses.map((c) => [c.short_code, c]));

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-lg font-extrabold text-[#1C1E21]">
            <MapPin className="h-5 w-5 text-[#FF5A1F]" aria-hidden="true" />
            Bản đồ 9 Cơ sở LHU
          </h1>
          <p className="mt-0.5 text-xs leading-relaxed text-[#5F6266]">
            Chạm vào điểm đang mở (Vùng A: 3, K, D · Vùng B: 1, 2) để chọn làm điểm nhận hàng.
          </p>
        </div>

        <a
          href="https://www.google.com/maps/search/Dai+hoc+Lac+Hong+Bien+Hoa"
          target="_blank"
          rel="noopener noreferrer"
          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 text-xs font-bold text-[#1C1E21] transition hover:border-[#1C1E21]"
        >
          Google Maps 0đ
          <ExternalLink className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
        </a>
      </div>

      {/* Sơ đồ SVG vector < 5KB đồng bộ màu Xám Trắng + Cam Quýt */}
      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F8F9FA] p-2">
        <svg
          viewBox="0 0 420 276"
          className="h-auto w-full"
          role="img"
          aria-label="Sơ đồ 9 cơ sở Đại học Lạc Hồng"
        >
          {/* Tuyến đường Huỳnh Văn Nghệ / Bửu Long */}
          <path
            d="M18 128 Q170 118 402 132"
            stroke="#CFD1D4"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M210 18 L210 260"
            stroke="#E5E7EB"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />

          {CAMPUS_SVG_NODES.map((node) => {
            const matched = campusByCode.get(node.code);
            const isActive = matched ? matched.status === "ACTIVE" : node.zoneHint !== "Tạm khóa";
            const isSelected = Boolean(matched && selectedCampusId === matched.id);

            return (
              <g
                key={node.code}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => {
                  if (matched && isActive) {
                    setSelectedCampusId(matched.id);
                  }
                }}
                className={isActive ? "cursor-pointer" : "cursor-not-allowed"}
              >
                <circle
                  r={isSelected ? 22 : 19}
                  fill={isSelected ? "#FF5A1F" : isActive ? "#FFFFFF" : "#EEF0F2"}
                  stroke={isSelected ? "#C2410C" : isActive ? "#1C1E21" : "#CFD1D4"}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <text
                  y={4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="800"
                  fill={isSelected ? "#FFFFFF" : isActive ? "#1C1E21" : "#9CA3AF"}
                >
                  {node.code}
                </text>
                <text
                  y={33}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill={isSelected ? "#D9410B" : isActive ? "#374151" : "#9CA3AF"}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Chú thích 2 lớp trạng thái */}
      <div className="flex flex-wrap gap-3 text-xs font-semibold">
        <span className="inline-flex items-center gap-1.5 text-[#1C1E21]">
          <CheckCircle2 className="h-4 w-4 text-[#FF5A1F]" aria-hidden="true" />
          Đang mở (Vùng A &amp; B)
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#5F6266]">
          <Lock className="h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
          Tạm khóa (4, 5, 6, T)
        </span>
      </div>
    </div>
  );
}
