import type { OverhaulProjectState } from '../types/overhaul';
import { advanceJalaliDate } from './baselineBuilder';

export interface NeyrizDayWeatherForecast {
  dateIso: string;
  dateJalali: string;
  tempMin: number;
  tempMax: number;
  windSpeedKmh: number;
  weatherCondition: string;
  wmoCode: number;
  source: 'open-meteo-live' | 'custom-link' | 'seasonal-projection';
}

export interface NeyrizWeatherPayload {
  fetchedAt: string;
  sourceLabel: string;
  sourceUrl: string;
  liveDaysCount: number;
  projectedDaysCount: number;
  currentTemp: number;
  currentWindKmh: number;
  currentCondition: string;
  days: NeyrizDayWeatherForecast[];
}

export const DEFAULT_NEYRIZ_OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=29.1986&longitude=54.3278&current=temperature_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&past_days=3&forecast_days=16&timezone=Asia%2FTehran';

const div = (a: number, b: number) => ~~(a / b);

function j2d(jy: number, jm: number, jd: number): number {
  const gy = jy + 621;
  const r = jalCal(jy);
  const march = g2d(gy, 3, r.march);
  return march + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
}

function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * ((gm + 9) % 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(j % 1461, 4) * 5 + 308;
  const gd = div(i % 153, 5) + 1;
  const gm = (div(i, 153) % 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

function jalCal(jy: number): { leap: number; gy: number; march: number } {
  const breaks = [
    -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
    2192, 2262, 2324, 2394, 2456, 3178,
  ];
  const gy = jy + 621;
  let leapJ = -14;
  let jp = breaks[0];
  let jump = 0;

  for (let i = 1; i < breaks.length; i++) {
    const jm = breaks[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(jump % 33, 4);
    jp = jm;
  }

  let n = jy - jp;
  leapJ = leapJ + div(n, 33) * 8 + div((n % 33) + 3, 4);
  if (jump % 33 === 4 && jump - n === 4) leapJ += 1;

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
  let leap = (((n + 1) % 33) - 1) % 4;
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

/**
 * Converts Jalali 'YYYY/MM/DD' into Gregorian 'YYYY-MM-DD'.
 */
export function jalaliToGregorianIso(jalaliDate: string): string | null {
  const m = jalaliDate.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (jy < 1300 || jy > 1500 || jm < 1 || jm > 12 || jd < 1 || jd > 31) {
    return null;
  }
  const { gy, gm, gd } = d2g(j2d(jy, jm, jd));
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const { gy } = d2g(jdn);
  let jy = gy - 621;
  const r = jalCal(jy);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = (k % 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = (k % 30) + 1;
  return { jy, jm, jd };
}

/**
 * Converts Gregorian 'YYYY-MM-DD' (or ISO timestamp) into Jalali 'YYYY/MM/DD'.
 */
export function gregorianIsoToJalali(isoDate: string): string | null {
  const m = isoDate.trim().slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const gy = Number(m[1]);
  const gm = Number(m[2]);
  const gd = Number(m[3]);
  if (gy < 1900 || gy > 2200 || gm < 1 || gm > 12 || gd < 1 || gd > 31) {
    return null;
  }
  const { jy, jm, jd } = d2j(g2d(gy, gm, gd));
  return `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
}

export function wmoCodeToPersianWeather(code: number, windKmh: number): string {
  if (windKmh >= 42) return 'وزش باد شدید / محدودیت جرثقیل';
  if (windKmh >= 32) return 'باد نسبتاً شدید سایت';
  if (code === 0) return 'صاف و آفتابی';
  if (code === 1) return 'عمدتاً صاف';
  if (code === 2) return 'نیمه‌ابری';
  if (code === 3) return 'ابری';
  if (code === 45 || code === 48) return 'مه‌آلود صبحگاهی';
  if ([51, 53, 55, 56, 57].includes(code)) return 'نم‌نم باران / مه رقیق';
  if ([61, 63, 80, 81].includes(code)) return 'بارش خفیف تا متوسط باران';
  if ([65, 66, 67, 82].includes(code)) return 'بارش باران (هشدار کار در ارتفاع)';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'بارش برف و سرمای کوهستانی';
  if ([95, 96, 99].includes(code)) return 'رعدوبرق و طوفان (توقف فضای باز)';
  return 'صاف تا نیمه‌ابری';
}

const SEASONAL_NEYRIZ_PROFILE: Array<{
  min: number;
  max: number;
  wind: number;
  wmo: number;
}> = [
  { min: 2, max: 14, wind: 11, wmo: 1 },
  { min: 3, max: 15, wind: 14, wmo: 2 },
  { min: 3, max: 15, wind: 16, wmo: 2 },
  { min: 2, max: 13, wind: 12, wmo: 1 },
  { min: 1, max: 12, wind: 18, wmo: 3 },
  { min: 2, max: 11, wind: 24, wmo: 61 },
  { min: 1, max: 13, wind: 15, wmo: 2 },
  { min: 0, max: 12, wind: 10, wmo: 0 },
  { min: 1, max: 13, wind: 12, wmo: 1 },
  { min: 2, max: 14, wind: 14, wmo: 2 },
  { min: 2, max: 13, wind: 22, wmo: 3 },
  { min: 0, max: 11, wind: 28, wmo: 3 },
  { min: 1, max: 12, wind: 16, wmo: 1 },
  { min: 2, max: 14, wind: 11, wmo: 0 },
];

export function mapOpenMeteoJsonToPayload(
  raw: Record<string, unknown>,
  startJalali: string,
  totalDays: number,
  sourceLabel: string,
  sourceUrl: string,
  sourceKind: 'open-meteo-live' | 'custom-link' = 'open-meteo-live'
): NeyrizWeatherPayload {
  const daily = (raw.daily as Record<string, unknown> | undefined) ?? {};
  const times = Array.isArray(daily.time) ? (daily.time as string[]) : [];
  const tMins = Array.isArray(daily.temperature_2m_min) ? (daily.temperature_2m_min as number[]) : [];
  const tMaxs = Array.isArray(daily.temperature_2m_max) ? (daily.temperature_2m_max as number[]) : [];
  const winds = Array.isArray(daily.wind_speed_10m_max) ? (daily.wind_speed_10m_max as number[]) : [];
  const codes = Array.isArray(daily.weather_code) ? (daily.weather_code as number[]) : [];

  const byIso = new Map<
    string,
    { min: number; max: number; wind: number; wmo: number }
  >();
  times.forEach((iso, idx) => {
    if (typeof iso === 'string') {
      byIso.set(iso.slice(0, 10), {
        min: Math.round(Number(tMins[idx] ?? 2)),
        max: Math.round(Number(tMaxs[idx] ?? 14)),
        wind: Math.round(Number(winds[idx] ?? 12)),
        wmo: Math.round(Number(codes[idx] ?? 1)),
      });
    }
  });

  const safeTotal = Math.max(1, Math.min(60, totalDays));
  const days: NeyrizDayWeatherForecast[] = [];
  let liveDaysCount = 0;
  let projectedDaysCount = 0;

  let lastKnown = { min: 2, max: 13, wind: 14, wmo: 1 };

  for (let i = 0; i < safeTotal; i++) {
    const dateJalali = advanceJalaliDate(startJalali, i);
    const dateIso = jalaliToGregorianIso(dateJalali) ?? '';
    const live = dateIso ? byIso.get(dateIso) : undefined;
    if (live) {
      lastKnown = live;
      liveDaysCount += 1;
      days.push({
        dateIso,
        dateJalali,
        tempMin: live.min,
        tempMax: live.max,
        windSpeedKmh: live.wind,
        wmoCode: live.wmo,
        weatherCondition: wmoCodeToPersianWeather(live.wmo, live.wind),
        source: sourceKind,
      });
    } else {
      const seasonal = SEASONAL_NEYRIZ_PROFILE[i % SEASONAL_NEYRIZ_PROFILE.length];
      const tempMin = Math.round((lastKnown.min + seasonal.min) / 2);
      const tempMax = Math.round((lastKnown.max + seasonal.max) / 2);
      const windSpeedKmh = seasonal.wind;
      const wmoCode = seasonal.wmo;
      projectedDaysCount += 1;
      days.push({
        dateIso,
        dateJalali,
        tempMin,
        tempMax,
        windSpeedKmh,
        wmoCode,
        weatherCondition: `${wmoCodeToPersianWeather(wmoCode, windSpeedKmh)} (پیش‌بینی اقلیمی)`,
        source: 'seasonal-projection',
      });
    }
  }

  const current = (raw.current as Record<string, unknown> | undefined) ?? {};
  const currentTemp = Math.round(Number(current.temperature_2m ?? days[0]?.tempMax ?? 13));
  const currentWindKmh = Math.round(Number(current.wind_speed_10m ?? days[0]?.windSpeedKmh ?? 10));
  const currentWmo = Math.round(Number(current.weather_code ?? days[0]?.wmoCode ?? 1));

  return {
    fetchedAt: new Date().toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }),
    sourceLabel,
    sourceUrl,
    liveDaysCount,
    projectedDaysCount,
    currentTemp,
    currentWindKmh,
    currentCondition: wmoCodeToPersianWeather(currentWmo, currentWindKmh),
    days,
  };
}

export function buildDeterministicNeyrizForecast(
  startJalali: string,
  totalDays: number
): NeyrizWeatherPayload {
  const safeTotal = Math.max(1, Math.min(60, totalDays));
  const days: NeyrizDayWeatherForecast[] = Array.from({ length: safeTotal }, (_, i) => {
    const dateJalali = advanceJalaliDate(startJalali, i);
    const dateIso = jalaliToGregorianIso(dateJalali) ?? '';
    const p = SEASONAL_NEYRIZ_PROFILE[i % SEASONAL_NEYRIZ_PROFILE.length];
    return {
      dateIso,
      dateJalali,
      tempMin: p.min,
      tempMax: p.max,
      windSpeedKmh: p.wind,
      wmoCode: p.wmo,
      weatherCondition: wmoCodeToPersianWeather(p.wmo, p.wind),
      source: 'seasonal-projection',
    };
  });

  return {
    fetchedAt: 'پیش‌فرض اقلیمی سایت نی‌ریز',
    sourceLabel: 'مدل اقلیمی دی‌ماه سایت نی‌ریز (ارتباط آنلاین برای دریافت لایو در دسترس است)',
    sourceUrl: DEFAULT_NEYRIZ_OPEN_METEO_URL,
    liveDaysCount: 0,
    projectedDaysCount: days.length,
    currentTemp: days[0]?.tempMax ?? 13,
    currentWindKmh: days[0]?.windSpeedKmh ?? 11,
    currentCondition: days[0]?.weatherCondition ?? 'صاف تا نیمه‌ابری',
    days,
  };
}

/**
 * Fetches live Neyriz weather & extended forecast to end of project.
 * Order:
 *  1) Backend proxy `/api/weather/neyriz` (supports optional custom URL too)
 *  2) Direct Open-Meteo HTTPS API (for standalone/offline HTML bundle mode)
 *  3) Deterministic Neyriz seasonal forecast fallback
 */
export async function fetchNeyrizWeatherForecast(
  startJalali: string,
  totalDays: number,
  customUrl?: string
): Promise<NeyrizWeatherPayload> {
  const cleanUrl = customUrl?.trim() || '';
  const query = new URLSearchParams({
    start: startJalali,
    days: String(Math.max(1, Math.min(60, totalDays))),
  });
  if (cleanUrl) {
    query.set('url', cleanUrl);
  }

  const isLocalHttp =
    typeof window !== 'undefined' && window.location.protocol.startsWith('http');

  if (isLocalHttp) {
    try {
      const resp = await fetch(`/api/weather/neyriz?${query.toString()}`, {
        signal: AbortSignal.timeout(9000),
      });
      if (resp.ok) {
        const data = (await resp.json()) as NeyrizWeatherPayload;
        if (data && Array.isArray(data.days) && data.days.length > 0) {
          return data;
        }
      }
    } catch {
      // Fall through to direct browser fetch
    }
  }

  try {
    const targetUrl = cleanUrl || DEFAULT_NEYRIZ_OPEN_METEO_URL;
    const resp = await fetch(targetUrl, { signal: AbortSignal.timeout(8000) });
    if (resp.ok) {
      const json = (await resp.json()) as Record<string, unknown>;
      if (json && typeof json === 'object' && 'daily' in json) {
        return mapOpenMeteoJsonToPayload(
          json,
          startJalali,
          totalDays,
          cleanUrl ? 'لینک سفارشی هواشناسی' : 'Open-Meteo لایو (ایستگاه نی‌ریز)',
          targetUrl,
          cleanUrl ? 'custom-link' : 'open-meteo-live'
        );
      }
    }
  } catch {
    // Fall through to deterministic seasonal projection
  }

  return buildDeterministicNeyrizForecast(startJalali, totalDays);
}

/**
 * Applies weather & forecast entries cleanly onto project `dailyProgress` and `dataSheetRows`
 * through the end of the overhaul project.
 */
export function applyWeatherForecastToState(
  state: OverhaulProjectState,
  payload: NeyrizWeatherPayload
): OverhaulProjectState {
  const byJalali = new Map<string, NeyrizDayWeatherForecast>();
  payload.days.forEach((d) => {
    byJalali.set(d.dateJalali, d);
  });

  const nextDaily = state.dailyProgress.map((rec, idx) => {
    const match = byJalali.get(rec.dateJalali) ?? payload.days[idx];
    if (!match) return rec;
    return {
      ...rec,
      weatherCondition: match.weatherCondition,
      tempMin: match.tempMin,
      tempMax: match.tempMax,
      windSpeedKmh: match.windSpeedKmh,
    };
  });

  const nextSheet = state.dataSheetRows.map((row, idx) => {
    const match = byJalali.get(row.dateJalali) ?? payload.days[idx];
    if (!match) return row;
    return {
      ...row,
      minTemp: match.tempMin,
      maxTemp: match.tempMax,
      weather: match.weatherCondition,
    };
  });

  return {
    ...state,
    dailyProgress: nextDaily,
    dataSheetRows: nextSheet,
  };
}
