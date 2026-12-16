"use client";

import { CheckCircle, MapPin } from "@phosphor-icons/react";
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
      className={`touch-target inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
        disabled
          ? "cursor-not-allowed bg-[#D8E2EE] text-[#8492A6]"
          : isSelected
            ? "bg-[#1F7A72] text-white"
            : "bg-[#D85A2A] text-white hover:bg-[#BF481C] active:scale-95"
      }`}
    >
      {isSelected ? <CheckCircle size={16} weight="fill" /> : <MapPin size={16} weight="fill" />}
      {disabled
        ? "Cơ sở đang chuẩn bị mở trạm"
        : isSelected
          ? `Đang chọn Cơ sở ${campusShortCode}`
          : `Chọn nhận tại Cơ sở ${campusShortCode}`}
    </button>
  );
}
