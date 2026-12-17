import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Globe,
  KeyRound,
  Loader2,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  FontFamilySetting,
  FontScaleSetting,
  NumeralSystemSetting,
  PlatformLanguage,
  TableDensitySetting,
  ThemeModeSetting,
  UserPreferences,
} from '../types/overhaul';
import { ACCENT_PALETTES, DEFAULT_USER_PREFERENCES } from '../utils/preferences';
import { formatNumberFa } from '../utils/format';
import { useI18n } from '../utils/i18n';
import { BrandLogo } from './BrandLogo';

export type SettingsModalTab = 'display' | 'ai_server';

interface ServerProviderStatus {
  id: 'gemini' | 'deepseek' | 'qwen' | 'iran_gateway' | 'local_ollama';
  name: string;
  region: string;
  configured: boolean;
  models: string[];
  envHint: string;
  offlineResilient: boolean;
}

interface UserSettingsModalProps {
  open: boolean;
  initialTab?: SettingsModalTab;
  preferences: UserPreferences;
  onChange: (next: UserPreferences) => void;
  onClose: () => void;
}

const ENV_TEMPLATE_SNIPPET = `# Server environment variables (configure via Secrets panel or .env file on server)
DEEPSEEK_API_KEY="YOUR_DEEPSEEK_KEY"
QWEN_API_KEY="YOUR_DASHSCOPE_QWEN_KEY"

# Domestic / Regional AI Gateway (AvalAI / GapGPT / Liara / Metis)
IRAN_AI_API_KEY="YOUR_IRAN_GATEWAY_KEY"
IRAN_AI_BASE_URL="https://api.avalai.ir/v1"

# Local Plant Intranet LLM Server (Ollama / vLLM — zero internet required)
LOCAL_LLM_BASE_URL="http://127.0.0.1:11434"
LOCAL_LLM_MODEL="qwen2.5:14b"`;

export const UserSettingsModal: React.FC<UserSettingsModalProps> = ({
  open,
  initialTab = 'display',
  preferences,
  onChange,
  onClose,
}) => {
  const { isEn, tr } = useI18n();
  const [activeTab, setActiveTab] = useState<SettingsModalTab>(initialTab);
  const [providers, setProviders] = useState<ServerProviderStatus[]>([]);
  const [loadingProviders, setLoadingProviders] = useState(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<
    Record<string, { ok: boolean; message: string; latencyMs?: number }>
  >({});
  const [copiedEnv, setCopiedEnv] = useState(false);

  const themeOptions: { id: ThemeModeSetting; label: string; desc: string }[] = [
    {
      id: 'light',
      label: tr('روشن استاندارد', 'Standard Light'),
      desc: tr('مناسب کار روزانه و چاپ', 'Best for daily site ops & printing'),
    },
    {
      id: 'dark',
      label: tr('تاریک صنعتی', 'Industrial Dark'),
      desc: tr('مناسب اتاق کنترل شبانه', 'Best for night control room'),
    },
    {
      id: 'high_contrast',
      label: tr('کنتراست بالا', 'High Contrast'),
      desc: tr('مناسب ویدئو پروژکتور و سالن جلسه', 'Best for projectors & war rooms'),
    },
  ];

  const fontFamilyOptions: { id: FontFamilySetting; label: string }[] = [
    { id: 'vazirmatn', label: tr('وزیرمتن (Vazirmatn — مدرن)', 'Vazirmatn (Persian Modern)') },
    { id: 'tahoma', label: tr('تاهوما (Tahoma — اداری)', 'Tahoma (Classic Office)') },
    { id: 'system', label: tr('فونت پیش‌فرض سیستم', 'System UI Sans') },
  ];

  const fontScaleOptions: { id: FontScaleSetting; label: string; px: string }[] = [
    { id: 'compact', label: tr('فشرده', 'Compact'), px: '14px' },
    { id: 'standard', label: tr('استاندارد', 'Standard'), px: '15px' },
    { id: 'large', label: tr('بزرگ', 'Large'), px: '16px' },
    { id: 'presentation', label: tr('اتاق مانیتورینگ', 'Control Room'), px: '17px' },
  ];

  const fetchServerProviders = async () => {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      setProviders([]);
      setLoadingProviders(false);
      return;
    }
    setLoadingProviders(true);
    try {
      const res = await fetch('/api/ai/providers');
      if (!res.ok) throw new Error('err');
      const data = (await res.json()) as { providers?: ServerProviderStatus[] };
      setProviders(Array.isArray(data.providers) ? data.providers : []);
    } catch {
      setProviders([]);
    } finally {
      setLoadingProviders(false);
    }
  };

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      if (initialTab === 'ai_server') {
        void fetchServerProviders();
      }
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (open && activeTab === 'ai_server' && providers.length === 0) {
      void fetchServerProviders();
    }
  }, [open, activeTab, providers.length]);

  if (!open) return null;

  const patch = (partial: Partial<UserPreferences>) => {
    onChange({ ...preferences, ...partial });
  };

  const handleLanguageChange = (lang: PlatformLanguage) => {
    onChange({
      ...preferences,
      language: lang,
      numeralSystem: lang === 'en' ? 'latin' : 'persian',
    });
  };

  const handleTestProvider = async (providerId: ServerProviderStatus['id']) => {
    setTestingId(providerId);
    try {
      const res = await fetch('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: providerId }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; latencyMs?: number };
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: Boolean(data.ok),
          message:
            data.message ??
            (res.ok ? tr('اتصال برقرار است', 'Connected') : tr('خطا در اتصال', 'Connection error')),
          latencyMs: data.latencyMs,
        },
      }));
    } catch {
      setTestResults((prev) => ({
        ...prev,
        [providerId]: {
          ok: false,
          message: tr('ارتباط با مسیر بررسی سرور برقرار نشد.', 'Failed to reach server diagnostics endpoint.'),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(ENV_TEMPLATE_SNIPPET);
      setCopiedEnv(true);
      setTimeout(() => setCopiedEnv(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tr('تنظیمات کاربری و راهنمای اتصال هوش مصنوعی', 'Platform Settings & AI Diagnostics')}
    >
      <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo framed imgClassName="h-8 w-auto object-contain" />
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {tr(
                    'تنظیمات کاربری، زبان، نمایش و سرویس‌های هوش مصنوعی',
                    'Platform Language, Display & AI Server Settings'
                  )}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr(
                    'تغییر زبان (فارسی/انگلیسی)، شخصی‌سازی رابط کاربری و وضعیت امن سرور AI',
                    'Switch full platform language (Persian / English), customize theme, and inspect AI server status'
                  )}
                </p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('بستن تنظیمات', 'Close settings')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Top Tabs */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-slate-950/50">
          <button
            type="button"
            onClick={() => setActiveTab('display')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'display'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {tr('زبان، ظاهر و نمایش', 'Language, Theme & Display')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ai_server')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'ai_server'
                ? 'border-blue-600 text-blue-700 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            {tr('تنظیمات سرور هوش مصنوعی (API)', 'AI Server Configuration (API)')}
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-6 text-xs">
          {activeTab === 'display' ? (
            <>
              {/* Platform Language Selector (Persian / English) */}
              <section className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="font-bold text-slate-900 dark:text-slate-100">
                      {tr('زبان پلتفرم (Platform Language)', 'Platform Language')}
                    </h3>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    {preferences.language === 'en' ? 'English (LTR)' : 'فارسی (RTL)'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="lang-option-fa"
                    onClick={() => handleLanguageChange('fa')}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between transition-all cursor-pointer ${
                      preferences.language === 'fa'
                        ? 'border-blue-600 dark:border-blue-400 bg-white dark:bg-slate-900 ring-2 ring-blue-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 hover:bg-white'
                    }`}
                  >
                    <div className={isEn ? 'text-left' : 'text-right'}>
                      <div className="font-bold text-slate-900 dark:text-white">فارسی (Persian)</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        چیدمان راست‌به‌چپ + ارقام فارسی
                      </div>
                    </div>
                    {preferences.language === 'fa' && (
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="lang-option-en"
                    onClick={() => handleLanguageChange('en')}
                    className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between transition-all cursor-pointer ${
                      preferences.language === 'en'
                        ? 'border-blue-600 dark:border-blue-400 bg-white dark:bg-slate-900 ring-2 ring-blue-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 hover:bg-white'
                    }`}
                  >
                    <div className="text-left" dir="ltr">
                      <div className="font-bold text-slate-900 dark:text-white">English (International)</div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        LTR layout + Latin numerals across all modules
                      </div>
                    </div>
                    {preferences.language === 'en' && (
                      <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                  </button>
                </div>
              </section>

              {/* Theme Mode */}
              <section className="space-y-2.5">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  {tr('حالت نمایش (Theme Mode)', 'Theme Mode')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {themeOptions.map((t) => {
                    const active = preferences.themeMode === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => patch({ themeMode: t.id })}
                        className={`rounded-xl border p-3 transition-all cursor-pointer ${
                          isEn ? 'text-left' : 'text-right'
                        } ${
                          active
                            ? 'border-blue-600 dark:border-blue-400 bg-blue-50/50 dark:bg-blue-950/30 ring-2 ring-blue-500/20'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                          {t.id === 'light' && <Sun className="w-3.5 h-3.5 text-amber-500" />}
                          {t.id === 'dark' && <Moon className="w-3.5 h-3.5 text-indigo-400" />}
                          {t.id === 'high_contrast' && (
                            <Monitor className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
                          )}
                          {t.label}
                        </div>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {t.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Accent Color Palette */}
              <section className="space-y-2.5">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">
                  {tr('پالت رنگ تاکیدی (Accent Color)', 'Accent Color Palette')}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {(Object.keys(ACCENT_PALETTES) as AccentThemeId[]).map((accentId) => {
                    const pal = ACCENT_PALETTES[accentId];
                    const active = preferences.accent === accentId;
                    return (
                      <button
                        key={accentId}
                        type="button"
                        onClick={() => patch({ accent: accentId })}
                        className={`rounded-xl border p-2.5 flex flex-col items-center gap-2 transition-all cursor-pointer ${
                          active
                            ? 'border-slate-900 dark:border-white bg-slate-50 dark:bg-slate-800'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <span
                          className="w-6 h-6 rounded-full border border-black/10"
                          style={{ backgroundColor: pal.primary }}
                        />
                        <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 text-center">
                          {isEn ? pal.labelEn : pal.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Typography: Font Family & Font Size */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    {tr('فونت رابط کاربری', 'Interface Font')}
                  </label>
                  <select
                    value={preferences.fontFamily}
                    onChange={(e) => patch({ fontFamily: e.target.value as FontFamilySetting })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                  >
                    {fontFamilyOptions.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    {tr('سایز متن و مقیاس نمایش', 'Typography Scale')}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {fontScaleOptions.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => patch({ fontScale: s.id })}
                        className={`rounded-lg border px-2.5 py-1.5 text-center font-semibold transition-colors cursor-pointer ${
                          preferences.fontScale === s.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {s.label} ({s.px})
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Advanced Data Display Options */}
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    {tr('نمایش ارقام (Numerals)', 'Number System')}
                  </label>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'persian', label: tr('فارسی (۱۲۳)', 'Persian (۱۲۳)') },
                        { id: 'latin', label: tr('لاتین (123)', 'Latin (123)') },
                      ] as { id: NumeralSystemSetting; label: string }[]
                    ).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => patch({ numeralSystem: n.id })}
                        className={`flex-1 rounded-lg border px-2 py-1.5 font-semibold cursor-pointer ${
                          preferences.numeralSystem === n.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {n.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    {tr('چگالی جداول داده', 'Table Density')}
                  </label>
                  <div className="flex gap-1.5">
                    {(
                      [
                        { id: 'comfortable', label: tr('راحت', 'Comfortable') },
                        { id: 'compact', label: tr('فشرده', 'Compact') },
                      ] as { id: TableDensitySetting; label: string }[]
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => patch({ tableDensity: d.id })}
                        className={`flex-1 rounded-lg border px-2 py-1.5 font-semibold cursor-pointer ${
                          preferences.tableDensity === d.id
                            ? 'nav-accent-active border-transparent'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block font-bold text-slate-900 dark:text-slate-100">
                    {tr('انیمیشن نمودارها', 'Chart Animations')}
                  </label>
                  <button
                    type="button"
                    onClick={() => patch({ chartAnimations: !preferences.chartAnimations })}
                    className={`w-full rounded-lg border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                      preferences.chartAnimations
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {preferences.chartAnimations
                      ? tr('فعال (پویا)', 'Enabled (Smooth)')
                      : tr('غیرفعال (سریع)', 'Disabled (Fast)')}
                  </button>
                </div>
              </section>
            </>
          ) : (
            /* TAB 2: Secure Server AI Configuration Guide & Live Diagnostics (Zero Browser Key Inputs) */
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/60 dark:bg-emerald-950/30 p-3.5 flex items-start gap-2.5 text-emerald-900 dark:text-emerald-200">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1 leading-5">
                  <div className="font-bold">
                    {tr(
                      'امنیت کلیدهای API (بدون ورود کلید در مرورگر)',
                      'Server-Side API Key Security (Zero Browser Key Storage)'
                    )}
                  </div>
                  <p className="text-[11px]">
                    {tr(
                      'برای حفظ امنیت کامل کلیدهای سازمانی، کلید API در مرورگر ذخیره نمی‌شود و فقط از طریق متغیرهای محیطی امن سرور خوانده می‌شود. سرویس Gemini AI به‌صورت پیش‌فرض آماده است و برای سایر مدل‌ها نام متغیر را در Secrets یا فایل .env سرور ثبت کنید.',
                      'API credentials are never stored in browser storage. They are loaded exclusively from secure server environment variables. Configure optional providers via Secrets or the server .env file.'
                    )}
                  </p>
                </div>
              </div>

              {/* Live Server Provider Status & Connection Test */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    {tr('وضعیت زنده ارائه‌دهندگان روی سرور', 'Live Server Provider Status')}
                  </h3>
                  <button
                    type="button"
                    disabled={loadingProviders}
                    onClick={() => void fetchServerProviders()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingProviders ? 'animate-spin' : ''}`} />
                    {tr('بررسی مجدد سرور', 'Re-check Server')}
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  {providers.map((p) => {
                    const testRes = testResults[p.id];
                    return (
                      <div
                        key={p.id}
                        className="p-3 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {p.name}
                            </span>
                            <span
                              className={`text-[10.5px] font-bold ${
                                p.configured
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {p.configured
                                ? tr('● تنظیم‌شده و آماده', '● Configured & Ready')
                                : tr('○ نیاز به تنظیم در سرور', '○ Needs Server Env Setup')}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tr('متغیر محیطی مورد نیاز:', 'Required env variable:')}{' '}
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {p.envHint}
                            </span>
                          </div>
                          {testRes && (
                            <div
                              className={`text-[11px] font-medium ${
                                testRes.ok
                                  ? 'text-emerald-700 dark:text-emerald-300'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {testRes.message}
                              {testRes.latencyMs ? ` (${formatNumberFa(testRes.latencyMs)} ms)` : ''}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={testingId === p.id}
                          onClick={() => void handleTestProvider(p.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                          {testingId === p.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          )}
                          {tr('تست اتصال', 'Test Connection')}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Exact Step-by-Step Setup Instructions */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-slate-900 dark:text-white">
                    {tr(
                      'راهنمای فعال‌سازی مدل‌های تکمیلی (DeepSeek، Qwen، درگاه داخلی، سرور محلی)',
                      'Setup Guide for Additional Providers (DeepSeek, Qwen, Regional Gateway, Local LLM)'
                    )}
                  </h4>
                  <button
                    type="button"
                    onClick={() => void handleCopySnippet()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                  >
                    {copiedEnv ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    {copiedEnv ? tr('کپی شد', 'Copied') : tr('کپی نمونه .env', 'Copy .env Snippet')}
                  </button>
                </div>

                <ol
                  className={`list-decimal space-y-1.5 text-[11.5px] leading-5 text-slate-700 dark:text-slate-300 ${
                    isEn ? 'pl-4' : 'pr-4'
                  }`}
                >
                  <li>
                    {tr(
                      'در محیط ابری، از بخش Settings → Secrets نام متغیر و مقدار کلید را ثبت کنید.',
                      'In hosted environments, add the environment variable under Settings → Secrets.'
                    )}
                  </li>
                  <li>
                    {tr(
                      'در نصب محلی یا اینترانت کارخانه، فایل .env را کنار package.json ساخته و سرور را ری‌استارت کنید.',
                      'For local/intranet servers, place the .env file beside package.json and restart the Node server.'
                    )}
                  </li>
                  <li>
                    {tr(
                      'سپس دکمه «بررسی مجدد سرور» و «تست اتصال» را در همین پنجره بزنید.',
                      'Click "Re-check Server" and "Test Connection" above to confirm readiness.'
                    )}
                  </li>
                </ol>

                <pre
                  dir="ltr"
                  className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[10.5px] font-mono text-left overflow-x-auto leading-5"
                >
                  {ENV_TEMPLATE_SNIPPET}
                </pre>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-between">
          {activeTab === 'display' ? (
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_USER_PREFERENCES })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {tr('بازگشت به پیش‌فرض', 'Reset Defaults')}
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {tr(
                'بدون نیاز به اینترنت: موتور تحلیل مهندسی آفلاین همیشه فعال است',
                'Offline Engineering Diagnostic Engine is always available without internet'
              )}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="btn-accent rounded-lg px-4 py-1.5 text-xs font-semibold cursor-pointer"
          >
            {tr('تایید و بستن', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
};
