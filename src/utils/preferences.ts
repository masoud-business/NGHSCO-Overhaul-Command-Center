import type {
  AccentThemeId,
  FontFamilySetting,
  FontScaleSetting,
  PlatformLanguage,
  UserPreferences,
} from '../types/overhaul';
import { setGlobalLanguage, setGlobalNumeralSystem } from './format';

export const USER_PREFS_STORAGE_KEY = 'nghsco_user_preferences_v2';

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
  language: 'fa',
  themeMode: 'light',
  accent: 'cobalt',
  fontFamily: 'vazirmatn',
  fontScale: 'standard',
  numeralSystem: 'persian',
  tableDensity: 'comfortable',
  chartAnimations: false,
};

export const ACCENT_PALETTES: Record<
  AccentThemeId,
  {
    label: string;
    labelEn: string;
    primary: string;
    hover: string;
    softBg: string;
    chartPrimary: string;
    chartSecondary: string;
  }
> = {
  cobalt: {
    label: 'آبی فولادی (Cobalt Steel)',
    labelEn: 'Cobalt Steel',
    primary: '#1D4ED8',
    hover: '#1E40AF',
    softBg: 'rgba(29, 78, 216, 0.1)',
    chartPrimary: '#2563EB',
    chartSecondary: '#059669',
  },
  emerald: {
    label: 'سبز صنعتی (Emerald Plant)',
    labelEn: 'Emerald Plant',
    primary: '#047857',
    hover: '#065F46',
    softBg: 'rgba(4, 120, 87, 0.1)',
    chartPrimary: '#059669',
    chartSecondary: '#0284C7',
  },
  amber: {
    label: 'کهربایی کوره (Amber Furnace)',
    labelEn: 'Amber Furnace',
    primary: '#B45309',
    hover: '#92400E',
    softBg: 'rgba(180, 83, 9, 0.11)',
    chartPrimary: '#D97706',
    chartSecondary: '#2563EB',
  },
  indigo: {
    label: 'نیلی اجرایی (Indigo Executive)',
    labelEn: 'Indigo Executive',
    primary: '#4338CA',
    hover: '#3730A3',
    softBg: 'rgba(67, 56, 202, 0.1)',
    chartPrimary: '#4F46E5',
    chartSecondary: '#0D9488',
  },
  slate: {
    label: 'گرافیتی مهندسی (Graphite Slate)',
    labelEn: 'Graphite Slate',
    primary: '#334155',
    hover: '#1E293B',
    softBg: 'rgba(51, 65, 85, 0.1)',
    chartPrimary: '#475569',
    chartSecondary: '#0284C7',
  },
};

const FONT_FAMILY_MAP: Record<FontFamilySetting, string> = {
  vazirmatn: "'Vazirmatn', 'Tahoma', system-ui, sans-serif",
  tahoma: "'Tahoma', 'Vazirmatn', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', 'Vazirmatn', sans-serif",
};

const FONT_SCALE_MAP: Record<FontScaleSetting, string> = {
  compact: '14px',
  standard: '15px',
  large: '16px',
  presentation: '17px',
};

export function loadUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_USER_PREFERENCES,
      ...parsed,
      language: parsed.language === 'en' ? 'en' : 'fa',
    };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export function saveUserPreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function applyUserPreferencesToDom(prefs: UserPreferences): void {
  const lang: PlatformLanguage = prefs.language === 'en' ? 'en' : 'fa';
  setGlobalLanguage(lang);
  setGlobalNumeralSystem(prefs.numeralSystem);
  if (typeof document === 'undefined') return;

  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'en' ? 'ltr' : 'rtl';
  document.title =
    lang === 'en'
      ? 'NGHSCO PERED Overhaul Execution & Analytics Command Center'
      : 'سامانه هوشمند پایش و کنترل پروژه اورهال | NGHSCO PERED';

  if (prefs.themeMode === 'dark') {
    root.classList.add('dark');
    root.classList.remove('high-contrast');
  } else if (prefs.themeMode === 'high_contrast') {
    root.classList.remove('dark');
    root.classList.add('high-contrast');
  } else {
    root.classList.remove('dark');
    root.classList.remove('high-contrast');
  }

  const palette = ACCENT_PALETTES[prefs.accent] ?? ACCENT_PALETTES.cobalt;
  root.style.setProperty('--accent-primary', palette.primary);
  root.style.setProperty('--accent-hover', palette.hover);
  root.style.setProperty('--accent-soft', palette.softBg);
  root.style.setProperty(
    '--app-font-family',
    lang === 'en' && prefs.fontFamily === 'vazirmatn'
      ? "system-ui, -apple-system, 'Segoe UI', 'Vazirmatn', sans-serif"
      : FONT_FAMILY_MAP[prefs.fontFamily]
  );
  root.style.fontSize = FONT_SCALE_MAP[prefs.fontScale];
  root.dataset.density = prefs.tableDensity;
  root.dataset.accent = prefs.accent;
  root.dataset.lang = lang;
}
