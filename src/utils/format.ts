import type { Discipline, PlantArea, TaskStatus } from '../types/overhaul';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

export function formatNumberFa(value: number, decimals = 0): string {
  if (!Number.isFinite(value)) return '۰';
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return toPersianDigits(formatted);
}

export function formatPercentFa(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '۰٪';
  return `${formatNumberFa(value, decimals)}٪`;
}

export function formatSignedPercentFa(value: number, decimals = 1): string {
  if (!Number.isFinite(value)) return '۰٪';
  const sign = value > 0.05 ? '+' : value < -0.05 ? '−' : '';
  return `\u2066${sign}${formatNumberFa(Math.abs(value), decimals)}٪\u2069`;
}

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
  if (variancePct >= -2.0) return { level: 'good', label: 'مطلوب' };
  if (variancePct >= -6.0) return { level: 'warn', label: 'هشدار انحراف' };
  return { level: 'critical', label: 'انحراف بحرانی' };
}
