"use client";

import { CheckCircle2, MapPin } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/features/cart/cart-context";
import { triggerHaptic } from "@/lib/haptics";

interface CampusSelectButtonProps {
  campusId: string;
  campusShortCode: string;
  disabled?: boolean;
}

export function CampusSelectButton({
  campusId,
  campusShortCode,
  disabled = false,
}: CampusSelectButtonProps) {
  const { selectedCampusId, setSelectedCampusId } = useCart();
  const isSelected = selectedCampusId === campusId;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        setSelectedCampusId(campusId);
        triggerHaptic("success");
        toast.success(`Đã chọn Cơ sở ${campusShortCode} làm điểm nhận hàng mặc định.`);
      }}
      className={`touch-target inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
        disabled
          ? "cursor-not-allowed bg-[#E5E7EB] text-[#94A3B8]"
          : isSelected
            ? "bg-[#EBF3FF] text-[#0A4396]"
            : "bg-[#0A4396] text-white hover:bg-[#08357A] active:scale-95"
      }`}
    >
      {isSelected ? <CheckCircle2 className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
      {disabled
        ? "Cơ sở đang chuẩn bị mở trạm"
        : isSelected
          ? `Đang chọn Cơ sở ${campusShortCode}`
          : `Chọn nhận tại Cơ sở ${campusShortCode}`}
    </button>
  );
}
