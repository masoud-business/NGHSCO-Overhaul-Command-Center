import type {
  Discipline,
  NumeralSystemSetting,
  PlantArea,
  PlatformLanguage,
  TaskStatus,
} from '../types/overhaul';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

let activeNumeralSystem: NumeralSystemSetting = 'persian';
let activeLanguage: PlatformLanguage = 'fa';

export function setGlobalNumeralSystem(system: NumeralSystemSetting): void {
  activeNumeralSystem = system;
}

export function getGlobalNumeralSystem(): NumeralSystemSetting {
  return activeNumeralSystem;
}

export function setGlobalLanguage(lang: PlatformLanguage): void {
  activeLanguage = lang;
}

export function getGlobalLanguage(): PlatformLanguage {
  return activeLanguage;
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

export const DISCIPLINE_LABELS_EN: Record<Discipline, string> = {
  Mechanical: 'Mechanical',
  Electrical: 'Electrical',
  Instrumentation: 'Instrumentation',
  Refractory: 'Refractory',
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

export const AREA_LABELS_EN: Record<PlantArea, string> = {
  Core: 'Core (Furnace, Reformer & Compressors)',
  MHU: 'MHU (Material Handling Unit)',
  Utility: 'Utility (Off-sites & WTP)',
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

export const STATUS_LABELS_EN: Record<TaskStatus, string> = {
  completed: 'Completed',
  on_track: 'On Track',
  attention: 'Needs Attention',
  delayed: 'Delayed',
  halted: 'Halted',
};

export function getDisciplineLabel(
  discipline: Discipline | string,
  lang: PlatformLanguage = activeLanguage
): string {
  if (discipline in DISCIPLINE_LABELS) {
    const key = discipline as Discipline;
    return lang === 'en' ? DISCIPLINE_LABELS_EN[key] : DISCIPLINE_LABELS[key];
  }
  return discipline;
}

export function getAreaLabel(
  area: PlantArea | string,
  lang: PlatformLanguage = activeLanguage,
  concise = false
): string {
  if (concise && area in AREA_SHORT_LABELS) {
    return AREA_SHORT_LABELS[area as PlantArea];
  }
  if (area in AREA_LABELS) {
    const key = area as PlantArea;
    return lang === 'en' ? AREA_LABELS_EN[key] : AREA_LABELS[key];
  }
  return area;
}

export function getStatusLabel(
  status: TaskStatus,
  lang: PlatformLanguage = activeLanguage
): string {
  return lang === 'en' ? STATUS_LABELS_EN[status] : STATUS_LABELS[status];
}

export function getSpiThreshold(
  spi: number,
  lang: PlatformLanguage = activeLanguage
): {
  level: 'good' | 'warn' | 'critical';
  label: string;
} {
  if (spi >= 0.96) {
    return { level: 'good', label: lang === 'en' ? 'On Schedule' : 'در مسیر برنامه' };
  }
  if (spi >= 0.88) {
    return { level: 'warn', label: lang === 'en' ? 'Needs Acceleration' : 'نیازمند تسریع' };
  }
  return { level: 'critical', label: lang === 'en' ? 'Critical Delay' : 'تاخیر بحرانی' };
}

export function getVarianceThreshold(
  variancePct: number,
  lang: PlatformLanguage = activeLanguage
): {
  level: 'good' | 'warn' | 'critical';
  label: string;
} {
  if (variancePct >= -2.5) {
    return { level: 'good', label: lang === 'en' ? 'Favorable' : 'مطلوب' };
  }
  if (variancePct >= -6.0) {
    return { level: 'warn', label: lang === 'en' ? 'Variance Alert' : 'هشدار انحراف' };
  }
  return { level: 'critical', label: lang === 'en' ? 'Critical Variance' : 'انحراف بحرانی' };
}
