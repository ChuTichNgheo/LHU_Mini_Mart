"use client";

import { CloudRain, CloudSun, Sun } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import {
  FALLBACK_BIEN_HOA_WEATHER,
  type BienHoaWeatherSummary,
} from "@/features/products/weather-logic";
import { triggerHaptic } from "@/lib/haptics";

interface BienHoaWeatherPillProps {
  onSelectCategorySlug: (slug: string | null) => void;
}

export function BienHoaWeatherPill({ onSelectCategorySlug }: BienHoaWeatherPillProps) {
  const [weather, setWeather] = useState<BienHoaWeatherSummary>(FALLBACK_BIEN_HOA_WEATHER);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/weather");
        if (!res.ok) return;
        const data = (await res.json()) as BienHoaWeatherSummary;
        if (active && typeof data.temperatureC === "number") {
          setWeather(data);
        }
      } catch {
        // Giữ dữ liệu fallback Biên Hòa ổn định, không giật layout (CLS = 0)
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const isRain = weather.mood === "RAINY";
  const isHot = weather.mood === "HOT";

  const pillTone = isRain
    ? "border-[#BDE3DD] bg-[#EAF6F4] text-[#175F58]"
    : isHot
      ? "border-[#F6DCA8] bg-[#FEF6E7] text-[#9A5E0A]"
      : "border-[#D8E2EE] bg-white text-[#52607A]";

  return (
    <button
      type="button"
      title={weather.suggestionText}
      onClick={() => {
        triggerHaptic("tap");
        onSelectCategorySlug(weather.suggestedCategorySlug);
      }}
      className={`font-mono-code inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold transition hover:border-[#16213E] active:scale-95 ${pillTone}`}
    >
      {isRain ? (
        <CloudRain size={12} weight="fill" className="text-[#1F7A72]" aria-hidden="true" />
      ) : isHot ? (
        <Sun size={12} weight="fill" className="text-[#D98A1F]" aria-hidden="true" />
      ) : (
        <CloudSun size={12} weight="duotone" className="text-[#D85A2A]" aria-hidden="true" />
      )}
      <span>
        Biên Hòa {weather.temperatureC}°C · {isRain ? "Mưa → Món nóng" : isHot ? "Nắng → Nước lạnh" : "Trời mát"}
      </span>
    </button>
  );
}
