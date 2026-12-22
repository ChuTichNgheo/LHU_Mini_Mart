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
  defaultActive: boolean;
  x: number;
  y: number;
}

const CAMPUS_SVG_NODES: readonly CampusNodePos[] = [
  { code: "1", label: "Cơ sở 1", defaultActive: true, x: 68, y: 66 },
  { code: "2", label: "Cơ sở 2", defaultActive: true, x: 152, y: 50 },
  { code: "3", label: "Cơ sở 3", defaultActive: true, x: 246, y: 64 },
  { code: "D", label: "Xưởng D", defaultActive: true, x: 342, y: 64 },
  { code: "K", label: "KTX K", defaultActive: true, x: 288, y: 170 },
  { code: "4", label: "Cơ sở 4", defaultActive: false, x: 102, y: 172 },
  { code: "5", label: "Cơ sở 5", defaultActive: false, x: 194, y: 172 },
  { code: "6", label: "Cơ sở 6", defaultActive: false, x: 76, y: 234 },
  { code: "T", label: "Trung tâm T", defaultActive: false, x: 348, y: 230 },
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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api]);

  const campusByCode = new Map<string, Campus>(campuses.map((c) => [c.short_code, c]));

  return (
    <div className="space-y-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="inline-flex items-center gap-2 text-lg font-bold text-[#111827]">
            <MapPin className="h-5 w-5 text-[#0A4396]" aria-hidden="true" />
            Bản đồ 9 Cơ sở LHU
          </h1>
          <p className="mt-0.5 text-xs leading-relaxed text-[#64748B]">
            Chạm vào cơ sở đang mở (CS 1, 2, 3, D, K) để chọn làm điểm nhận hàng.
          </p>
        </div>

        <a
          href="https://www.google.com/maps/search/Dai+hoc+Lac+Hong+Bien+Hoa"
          target="_blank"
          rel="noopener noreferrer"
          className="touch-target inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F5F7FA] px-3 text-xs font-semibold text-[#111827] transition hover:border-[#0A4396] hover:text-[#0A4396]"
        >
          Google Maps
          <ExternalLink className="h-3.5 w-3.5 text-[#0A4396]" aria-hidden="true" />
        </a>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#E5E7EB] bg-[#F5F7FA] p-2">
        <svg
          viewBox="0 0 420 276"
          className="h-auto w-full"
          role="img"
          aria-label="Sơ đồ 9 cơ sở Đại học Lạc Hồng"
        >
          <path
            d="M18 128 Q170 118 402 132"
            stroke="#CBD5E1"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M210 18 L210 260"
            stroke="#E2E8F0"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />

          {CAMPUS_SVG_NODES.map((node) => {
            const matched = campusByCode.get(node.code);
            const isActive = matched ? matched.status === "ACTIVE" : node.defaultActive;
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
                  fill={isSelected ? "#0A4396" : isActive ? "#FFFFFF" : "#E5E7EB"}
                  stroke={isSelected ? "#08357A" : isActive ? "#0A4396" : "#CBD5E1"}
                  strokeWidth={isSelected ? 3 : 2}
                />
                <text
                  y={4}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="700"
                  fill={isSelected ? "#FFFFFF" : isActive ? "#0A4396" : "#94A3B8"}
                >
                  {node.code}
                </text>
                <text
                  y={33}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="600"
                  fill={isSelected ? "#0A4396" : isActive ? "#111827" : "#94A3B8"}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap gap-4 text-xs font-medium">
        <span className="inline-flex items-center gap-1.5 text-[#111827]">
          <CheckCircle2 className="h-4 w-4 text-[#0A4396]" aria-hidden="true" />
          Đang mở nhận đơn
        </span>
        <span className="inline-flex items-center gap-1.5 text-[#64748B]">
          <Lock className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
          Tạm khóa (4, 5, 6, T)
        </span>
      </div>
    </div>
  );
}
