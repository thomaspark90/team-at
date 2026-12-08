import { fetchWeatherArchive } from '@/lib/garden/weatherSales';
import { GARDEN_LAT, GARDEN_LON } from '@/lib/garden/weatherForecast';
import type { WeatherLite } from '@/lib/garden/bean-usage-daily';

// 기간 날씨(일 최고기온·강수 합) — 원두 사용량 일별 화면용(2026-12-08).
// Open-Meteo Archive 는 며칠 늦게 채워지므로, 비어 있는 최근 날은 Forecast API 의 past_days(모델 재분석값)로 메운다.
export async function fetchWeatherRange(start: string, end: string): Promise<Map<string, WeatherLite>> {
  const out = new Map<string, WeatherLite>();
  try {
    const arch = await fetchWeatherArchive(start, end);
    arch.forEach((w, d) => out.set(d, { tmax: w.tmax, rainMm: w.rainMm }));
  } catch {
    /* 아카이브 실패 → 아래 예보 API 로만 채운다 */
  }

  const missing: string[] = [];
  for (let d = start; d <= end; d = new Date(new Date(d + 'T00:00:00Z').getTime() + 86_400_000).toISOString().slice(0, 10)) {
    if (!out.has(d)) missing.push(d);
  }
  if (missing.length === 0) return out;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${GARDEN_LAT}&longitude=${GARDEN_LON}` +
      '&daily=temperature_2m_max,precipitation_sum&timezone=Asia%2FSeoul&past_days=92&forecast_days=1';
    const r = await fetch(url, { next: { revalidate: 3600 } });
    if (r.ok) {
      const j = await r.json();
      const d = j.daily;
      for (let i = 0; i < (d?.time?.length ?? 0); i++) {
        const day = d.time[i] as string;
        if (!missing.includes(day) || d.temperature_2m_max[i] == null) continue;
        out.set(day, { tmax: d.temperature_2m_max[i], rainMm: d.precipitation_sum[i] ?? 0 });
      }
    }
  } catch {
    /* 날씨가 비어도 원두 그래프는 그린다 */
  }
  return out;
}
