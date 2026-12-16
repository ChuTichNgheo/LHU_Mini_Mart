import { NextResponse } from "next/server";
import {
  classifyBienHoaWeather,
  FALLBACK_BIEN_HOA_WEATHER,
  type BienHoaWeatherSummary,
} from "@/features/products/weather-logic";

export const revalidate = 900;

const OPEN_METEO_BIEN_HOA_URL =
  "https://api.open-meteo.com/v1/forecast?latitude=10.9574&longitude=106.8427&current=temperature_2m,relative_humidity_2m,weather_code&timezone=Asia%2FHo_Chi_Minh";

export async function GET() {
  try {
    const res = await fetch(OPEN_METEO_BIEN_HOA_URL, {
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return NextResponse.json(FALLBACK_BIEN_HOA_WEATHER);
    }
    const json = (await res.json()) as {
      current?: {
        temperature_2m?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
      };
    };
    const temp = json.current?.temperature_2m ?? 32;
    const humidity = json.current?.relative_humidity_2m ?? 68;
    const code = json.current?.weather_code ?? 2;

    const payload: BienHoaWeatherSummary = {
      ...classifyBienHoaWeather(temp, code, humidity),
      updatedAt: new Date().toISOString(),
    };
    return NextResponse.json(payload, {
      headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" },
    });
  } catch {
    return NextResponse.json(FALLBACK_BIEN_HOA_WEATHER);
  }
}
