export type WeatherMood = "RAINY" | "HOT" | "PLEASANT";

export interface BienHoaWeatherSummary {
  temperatureC: number;
  humidityPct: number;
  weatherCode: number;
  mood: WeatherMood;
  conditionLabel: string;
  suggestionText: string;
  suggestedCategorySlug: string;
  updatedAt: string;
}

/**
 * Ánh xạ mã thời tiết WMO (Open-Meteo) + nhiệt độ tại Biên Hòa -> ngữ cảnh gợi ý món LHU.
 */
export function classifyBienHoaWeather(
  temperatureC: number,
  weatherCode: number,
  humidityPct = 70
): Omit<BienHoaWeatherSummary, "updatedAt"> {
  const isRainy =
    (weatherCode >= 51 && weatherCode <= 67) ||
    (weatherCode >= 80 && weatherCode <= 82) ||
    weatherCode >= 95;

  if (isRainy) {
    return {
      temperatureC: Math.round(temperatureC),
      humidityPct: Math.round(humidityPct),
      weatherCode,
      mood: "RAINY",
      conditionLabel: "Biên Hòa đang mưa",
      suggestionText: "Đặt món nóng giao tận trạm A–F khỏi ướt",
      suggestedCategorySlug: "do-an-quan-doi-tac",
    };
  }

  if (temperatureC >= 33) {
    return {
      temperatureC: Math.round(temperatureC),
      humidityPct: Math.round(humidityPct),
      weatherCode,
      mood: "HOT",
      conditionLabel: "Biên Hòa nắng nóng",
      suggestionText: "Giải nhiệt ngay với nước ướp lạnh",
      suggestedCategorySlug: "nuoc-uong-giai-khat",
    };
  }

  return {
    temperatureC: Math.round(temperatureC),
    humidityPct: Math.round(humidityPct),
    weatherCode,
    mood: "PLEASANT",
    conditionLabel: "Biên Hòa trời mát",
    suggestionText: "Đặt cơm trưa 0% đội giá nhận tại ngăn A–F",
    suggestedCategorySlug: "do-an-quan-doi-tac",
  };
}

export const FALLBACK_BIEN_HOA_WEATHER: BienHoaWeatherSummary = {
  ...classifyBienHoaWeather(32, 2, 68),
  updatedAt: new Date(0).toISOString(),
};
