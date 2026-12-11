import type { Discipline, NumeralSystemSetting, PlantArea, TaskStatus } from '../types/overhaul';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

let activeNumeralSystem: NumeralSystemSetting = 'persian';

export function setGlobalNumeralSystem(system: NumeralSystemSetting): void {
  activeNumeralSystem = system;
}

export function getGlobalNumeralSystem(): NumeralSystemSetting {
  return activeNumeralSystem;
}

export function toPersianDigits(input: string | number): string {
  const s = String(input);
  if (activeNumeralSystem === 'latin') return s;
  return s.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatNumberFa(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return activeNumeralSystem === 'latin' ? '0' : '۰';
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return toPersianDigits(formatted);
}

export function formatPercentFa(value: number, decimals = 1): string {
  const suffix = activeNumeralSystem === 'latin' ? '%' : '٪';
  if (!Number.isFinite(value)) return `${activeNumeralSystem === 'latin' ? '0' : '۰'}${suffix}`;
  return `${formatNumberFa(value, decimals)}${suffix}`;
}

export function formatSignedPercentFa(value: number, decimals = 1): string {
  const suffix = activeNumeralSystem === 'latin' ? '%' : '٪';
  if (!Number.isFinite(value)) return `${activeNumeralSystem === 'latin' ? '0' : '۰'}${suffix}`;
  const sign = value > 0.05 ? '+' : value < -0.05 ? '−' : '';
  return `\u2066${sign}${formatNumberFa(Math.abs(value), decimals)}${suffix}\u2069`;
}

export function formatSignedHours(value: number): string {
  if (!Number.isFinite(value)) return activeNumeralSystem === 'latin' ? '0' : '۰';
  const rounded = Math.round(value);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `\u2066${sign}${formatNumberFa(Math.abs(rounded), 0)}\u2069`;
}

export function formatShortJalaliTick(dateJalali?: string, fallbackDay?: number): string {
  const clean = (dateJalali ?? '').trim();
  const match = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (match) {
    return toPersianDigits(`${match[2].padStart(2, '0')}/${match[3].padStart(2, '0')}`);
  }
  if (clean && !clean.startsWith('روز')) {
    return toPersianDigits(clean);
  }
  return fallbackDay !== undefined ? toPersianDigits(String(fallbackDay)) : '—';
}

export const formatNum = formatNumberFa;
export const formatPct = formatPercentFa;
export const formatSignedPct = formatSignedPercentFa;

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  Mechanical: 'مکانیک',
  Electrical: 'برق',
  Instrumentation: 'ابزاردقیق',
  Refractory: 'نسوز',
};

export const DISCIPLINE_LIST: Discipline[] = [
  'Mechanical',
  'Electrical',
  'Instrumentation',
  'Refractory',
];

export const AREA_LABELS: Record<PlantArea, string> = {
  Core: 'Core (کوره، ریفرمر و کمپرسور)',
  MHU: 'MHU (انتقال مواد)',
  Utility: 'Utility (سرویس‌های جانبی و WTP)',
};

export const AREA_SHORT_LABELS: Record<PlantArea, string> = {
  Core: 'Core',
  MHU: 'MHU',
  Utility: 'Utility',
};

export const AREA_LIST: PlantArea[] = ['Core', 'MHU', 'Utility'];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  completed: 'تکمیل‌شده',
  on_track: 'در مسیر',
  attention: 'نیازمند توجه',
  delayed: 'دارای تاخیر',
  halted: 'متوقف',
};

export function getSpiThreshold(spi: number): {
  level: 'good' | 'warn' | 'critical';
  label: string;
} {
  if (spi >= 0.96) return { level: 'good', label: 'در مسیر برنامه' };
  if (spi >= 0.88) return { level: 'warn', label: 'نیازمند تسریع' };
  return { level: 'critical', label: 'تاخیر بحرانی' };
}

export function getVarianceThreshold(variancePct: number): {
  level: 'good' | 'warn' | 'critical';
  label: string;
} {
  if (variancePct >= -2.5) return { level: 'good', label: 'مطلوب' };
  if (variancePct >= -6.0) return { level: 'warn', label: 'هشدار انحراف' };
  return { level: 'critical', label: 'انحراف بحرانی' };
}
