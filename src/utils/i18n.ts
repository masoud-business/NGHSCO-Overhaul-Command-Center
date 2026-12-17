import React, { createContext, useContext } from 'react';
import type { Discipline, PlantArea, PlatformLanguage } from '../types/overhaul';
import { getAreaLabel, getDisciplineLabel, getStatusLabel } from './format';

export interface I18nContextValue {
  lang: PlatformLanguage;
  isEn: boolean;
  dir: 'rtl' | 'ltr';
  tr: (fa: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'fa',
  isEn: false,
  dir: 'rtl',
  tr: (fa) => fa,
});

export const I18nProvider: React.FC<{
  language: PlatformLanguage;
  children: React.ReactNode;
}> = ({ language, children }) => {
  const isEn = language === 'en';
  const value: I18nContextValue = {
    lang: language,
    isEn,
    dir: isEn ? 'ltr' : 'rtl',
    tr: (fa, en) => (isEn ? en : fa),
  };
  return React.createElement(I18nContext.Provider, { value }, children);
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

const RESOURCE_EN_MAP: Record<string, string> = {
  'مکانیک': 'Mechanical',
  'فلزکاری': 'Steelwork & Piping',
  'تولید': 'Production / Ops',
  'فنی مهندسی': 'Technical & Inspection',
  'داربست بندی': 'Scaffolding',
  'داربست‌بندی': 'Scaffolding',
  'ولو': 'Valves Team',
  'نسوز': 'Refractory',
  'ابزاردقیق': 'Instrumentation',
  'ابزار دقیق': 'Instrumentation',
  'برق': 'Electrical',
  'سیالات': 'Fluids & Utilities',
  'سیالات برق': 'Electrical Fluids',
  'حمل مواد': 'Material Handling',
  'پ اسپلایس': 'Conveyor Splicing',
  'پ یو پی اس': 'UPS Contractor',
  'پ سوئیچگیر': 'Switchgear Contractor',
  'پ تخلیه': 'Discharge Contractor',
  'پ کمپرسور': 'Compressor Contractor',
  'طرح و توسعه': 'Development & Projects',
  'فولاد تکنیک': 'Foulad Technic',
  'پ کولینگ تاور': 'Cooling Tower Contractor',
  'پ ترانس': 'Transformer Contractor',
  'پ کوردینه رله': 'Relay Coordination',
  'پ نسوز': 'Refractory Contractor',
  'برق منطقه ای': 'Regional Grid Power',
  'تخصیص‌یافته در MSP': 'Assigned in MSP',
  'تخصیص‌نیافته': 'Unassigned',
  'ثبت دستی در داشبورد': 'Manual Entry',
};

export function translateResourceName(name: string, lang: PlatformLanguage): string {
  if (lang !== 'en') return name;
  const trimmed = name.trim();
  if (!trimmed) return 'Unassigned';
  if (RESOURCE_EN_MAP[trimmed]) return RESOURCE_EN_MAP[trimmed];
  return trimmed
    .split(/[,،;/|]+/)
    .map((part) => {
      const p = part.trim();
      return RESOURCE_EN_MAP[p] ?? p;
    })
    .join(', ');
}

const WEATHER_EN_MAP: Array<[string, string]> = [
  ['رعدوبرق و طوفان', 'Thunderstorm (Stop Outdoor Ops)'],
  ['بارش برف و سرمای کوهستانی', 'Snow & Cold Front'],
  ['بارش باران (هشدار کار در ارتفاع)', 'Heavy Rain (Height Alert)'],
  ['بارش خفیف تا متوسط باران', 'Light-Moderate Rain'],
  ['نم‌نم باران / مه رقیق', 'Drizzle / Light Mist'],
  ['وزش باد شدید / محدودیت جرثقیل', 'High Wind / Crane Limit'],
  ['باد نسبتاً شدید سایت', 'Strong Site Wind'],
  ['مه‌آلود صبحگاهی', 'Morning Fog'],
  ['صاف تا نیمه‌ابری', 'Clear to Partly Cloudy'],
  ['صاف و آفتابی', 'Clear & Sunny'],
  ['آفتابی و صاف', 'Clear & Sunny'],
  ['عمدتاً صاف', 'Mostly Clear'],
  ['کمی ابری', 'Mostly Clear'],
  ['نیمه‌ابری', 'Partly Cloudy'],
  ['نیمه ابری', 'Partly Cloudy'],
  ['باران خفیف', 'Light Rain'],
  ['بارش باران', 'Rainy'],
  ['بارانی', 'Rainy'],
  ['باران', 'Rainy'],
  ['برف', 'Snow'],
  ['ابری', 'Cloudy'],
  ['آفتابی', 'Sunny'],
  ['صاف', 'Clear'],
  ['وزش باد', 'Windy'],
  ['گردوغبار', 'Dust / Haze'],
];

export function translateWeatherText(weather: string, lang: PlatformLanguage): string {
  if (lang !== 'en') return weather;
  const clean = weather.trim();
  if (!clean) return 'Clear';
  for (const [fa, en] of WEATHER_EN_MAP) {
    if (clean.includes(fa)) return en;
  }
  return clean;
}

const SHIFT_EN_MAP: Record<string, string> = {
  'روزکار': 'Day Shift',
  'شیفت A': 'Shift A',
  'شیفت B': 'Shift B',
  'شیفت C': 'Shift C',
  'شیفت D': 'Shift D',
  'شب‌کار': 'Night Shift',
  'مقیم ۲۴ ساعته': '24/7 On-Site',
};

export function translateShiftName(shift: string, lang: PlatformLanguage): string {
  if (lang !== 'en') return shift;
  return SHIFT_EN_MAP[shift] ?? shift;
}

const RISK_LABEL_EN_MAP: Record<string, string> = {
  'تاخیر تامین قطعات': 'Spare Parts Supply Delay',
  'کمبود نیروی انسانی': 'Manpower Shortage',
  'محدودیت پرمیت و ایمنی': 'HSE & Permit Constraints',
  'تداخل جبهه کاری': 'Workfront Interference',
};

export function translateRiskLabel(label: string, lang: PlatformLanguage): string {
  if (lang !== 'en') return label;
  return RISK_LABEL_EN_MAP[label.trim()] ?? label;
}

export function translateDisciplineAny(
  disc: Discipline | 'General' | 'Operations' | 'HSE' | 'Planning' | 'Management' | 'Technical' | 'General Services' | string,
  lang: PlatformLanguage
): string {
  if (lang !== 'en') {
    if (disc === 'General') return 'عمومی';
    if (disc === 'Operations') return 'بهره‌برداری / تولید';
    if (disc === 'HSE') return 'ایمنی و HSE';
    if (disc === 'Planning') return 'برنامه‌ریزی';
    if (disc === 'Management') return 'مدیریت';
    if (disc === 'Technical') return 'فنی مهندسی';
    if (disc === 'General Services') return 'خدمات عمومی';
    return getDisciplineLabel(disc, 'fa');
  }
  if (disc === 'General') return 'General';
  if (disc === 'Operations') return 'Operations';
  if (disc === 'HSE') return 'HSE';
  if (disc === 'Planning') return 'Planning';
  if (disc === 'Management') return 'Management';
  if (disc === 'Technical') return 'Engineering';
  if (disc === 'General Services') return 'General Services';
  return getDisciplineLabel(disc, 'en');
}

export function translateAreaAny(area: PlantArea | 'All' | string, lang: PlatformLanguage, concise = false): string {
  if (area === 'All') return lang === 'en' ? 'All Areas' : 'کل کارخانه';
  return getAreaLabel(area, lang, concise);
}

export { getDisciplineLabel, getAreaLabel, getStatusLabel };
