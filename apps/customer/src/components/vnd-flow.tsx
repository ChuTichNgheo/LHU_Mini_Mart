"use client";

import NumberFlow from "@number-flow/react";

interface VndFlowProps {
  value: number;
  className?: string;
}

/**
 * Hiển thị số tiền VNĐ có hoạt ảnh lăn số cơ học chuẩn locale vi-VN
 * (dấu chấm phân cách hàng nghìn: 28.000đ, 59.000đ — đồng nhất với formatVnd).
 */
export function VndFlow({ value, className }: VndFlowProps) {
  const safeAmount = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return (
    <NumberFlow
      value={safeAmount}
      locales="vi-VN"
      format={{ useGrouping: true }}
      suffix="đ"
      className={className}
    />
  );
}
