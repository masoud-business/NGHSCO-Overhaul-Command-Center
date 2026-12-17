import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  CloudRain,
  CloudSun,
  Clock,
  Link2,
  Plus,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import type {
  CoordinationStage,
  DailyProgressRecord,
  WorkPermitCategory,
} from '../types/overhaul';
import { formatNum, formatPct, toPersianDigits } from '../utils/format';
import { translateWeatherText, useI18n } from '../utils/i18n';
import type { NeyrizWeatherPayload } from '../utils/weatherForecast';

interface CoordinationFlowchartProps {
  stages: CoordinationStage[];
  permitCategories?: WorkPermitCategory[];
  dailyProgress?: DailyProgressRecord[];
  currentReportDay?: number;
  weatherMeta?: Pick<
    NeyrizWeatherPayload,
    'fetchedAt' | 'sourceLabel' | 'sourceUrl' | 'liveDaysCount' | 'projectedDaysCount' | 'currentTemp' | 'currentWindKmh' | 'currentCondition'
  > | null;
  weatherLoading?: boolean;
  onRefreshWeather?: (customUrl?: string) => Promise<void> | void;
  onChangeStages: (stages: CoordinationStage[]) => void;
  onChangePermits?: (permits: WorkPermitCategory[]) => void;
}

const STATUS_META: Record<
  CoordinationStage['status'],
  { label: string; labelEn: string; dotClass: string; textClass: string }
> = {
  completed: {
    label: 'تکمیل و تحویل‌شده',
    labelEn: 'Completed & Handed Over',
    dotClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-400',
  },
  active: {
    label: 'در حال اجرا',
    labelEn: 'Active / In Progress',
    dotClass: 'bg-blue-500',
    textClass: 'text-blue-700 dark:text-blue-400',
  },
  at_risk: {
    label: 'گلوگاه / نیازمند هماهنگی',
    labelEn: 'Bottleneck / At Risk',
    dotClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-400',
  },
  pending: {
    label: 'در انتظار پیش‌نیاز',
    labelEn: 'Pending Prerequisite',
    dotClass: 'bg-slate-400',
    textClass: 'text-slate-600 dark:text-slate-400',
  },
};

type StageLocalizedText = Pick<
  CoordinationStage,
  'title' | 'shortTitle' | 'handoffFrom' | 'handoffTo' | 'coordinator' | 'blockerNote'
>;

const COORD_STAGE_EN: Record<
  string,
  { fa: StageLocalizedText; en: StageLocalizedText }
> = {
  'STG-1': {
    fa: {
      title: 'خاموشی ایمن، تخلیه، خنک‌سازی کوره و LOTO / PTW',
      shortTitle: 'خاموشی و تخلیه کوره',
      handoffFrom: 'بهره‌برداری PERED',
      handoffTo: 'HSE و داربست‌بندی',
      coordinator: 'سعید صف شکن (رئیس ناحیه احیاء) و امین محب ایران (رئیس ایمنی و HSE)',
      blockerNote: 'خاموشی، تخلیه، سرد شدن کوره و اسپیدگذاری مخازن سولفورزدا طبق گزارش فایل XML تکمیل شده است',
    },
    en: {
      title: 'Safe Shutdown, Purge, Furnace Cooling & LOTO / PTW',
      shortTitle: 'Shutdown & Furnace Purge',
      handoffFrom: 'PERED Operations',
      handoffTo: 'HSE & Scaffolding',
      coordinator: 'Saeed Safshekan (Reduction Head) & Amin Moheb Iran (HSE Head)',
      blockerNote: 'Shutdown, purging, furnace cooldown, and desulfurizer spading completed per XML baseline',
    },
  },
  'STG-2': {
    fa: {
      title: 'داربست‌بندی، دسترسی ارتفاع و آماده‌سازی جبهه‌های وال‌اسکیل',
      shortTitle: 'داربست و تخلیه پکینگ',
      handoffFrom: 'داربست‌بندی و تخلیه',
      handoffTo: 'مکانیک و نسوزکاری',
      coordinator: 'محسن سلمانی (هماهنگ‌کننده فلزکاری و پایپینگ کوره)',
      blockerNote: 'نصب داربست ریفرمر تکمیل و تخلیه پکینگ اسکرابرها در جریان است',
    },
    en: {
      title: 'Scaffolding, Elevated Access & Wall-Scale Front Preparation',
      shortTitle: 'Scaffolding & Packing Unload',
      handoffFrom: 'Scaffolding & Unloading',
      handoffTo: 'Mechanical & Refractory',
      coordinator: 'Mohsen Salmani (Furnace Piping & Metalwork Coordinator)',
      blockerNote: 'Reformer scaffolding erected; scrubber packing unloading in progress',
    },
  },
  'STG-3': {
    fa: {
      title: 'تعمیرات اساسی مکانیک (کوره، اسکرابر، کمپرسور، رکوپراتور و MHU)',
      shortTitle: 'تعمیرات مکانیک',
      handoffFrom: 'تخلیه و بازرسی اولیه',
      handoffTo: 'بازرسی فنی و دفتر فنی',
      coordinator: 'حمید اله بخش (رئیس تعمیرات مکانیک)',
      blockerNote: 'تا پایان روز ۲۰ آذر، ۷۹۶ نفر-ساعت کار مکانیک ثبت شده و سایر آیتم‌های اصلی از روز چهارم وارد اجرا می‌شوند',
    },
    en: {
      title: 'Major Mechanical Overhaul (Furnace, Scrubber, Compressor, Recuperator & MHU)',
      shortTitle: 'Mechanical Overhaul',
      handoffFrom: 'Purge & Initial Inspection',
      handoffTo: 'Technical Inspection & Engineering',
      coordinator: 'Hamid Allahbakhsh (Mechanical Maintenance Head)',
      blockerNote: '796 mechanical M-hrs logged through Day 3 (Azar 20); major fronts ramp up on Day 4',
    },
  },
  'STG-4': {
    fa: {
      title: 'نسوزکاری زون احیا، بستل، ریفرمر و پخت حرارتی',
      shortTitle: 'نسوزکاری کوره',
      handoffFrom: 'داربست و مکانیک',
      handoffTo: 'بازرسی فنی و بستن منهول‌ها',
      coordinator: 'جواد یاراحمدی (سرپرست تعمیرات نسوز)',
      blockerNote: '۸۱ نفر-ساعت عملیات مقدماتی نسوز ثبت شده و جبهه اصلی کوره از روز پنجم شروع می‌شود',
    },
    en: {
      title: 'Refractory Works (Reduction Zone, Bustle, Reformer & Dry-Out)',
      shortTitle: 'Furnace Refractory',
      handoffFrom: 'Scaffolding & Mechanical',
      handoffTo: 'Inspection & Manhole Closure',
      coordinator: 'Javad Yarahmadi (Refractory Supervisor)',
      blockerNote: '81 prep M-hrs logged; primary furnace refractory front starts on Day 5',
    },
  },
  'STG-5': {
    fa: {
      title: 'تست سوئیچگیر برق، کالیبراسیون ابزاردقیق و لوپ‌چک',
      shortTitle: 'برق و ابزاردقیق',
      handoffFrom: 'مکانیک و ولوها',
      handoffTo: 'کمیته Mechanical Completion',
      coordinator: 'محمد یادگار (رئیس برق) و عابدرضا ریحانی (رئیس ابزاردقیق)',
      blockerNote: '۲۲۰ نفر-ساعت تجمعی در بخش برق و ابزاردقیق تا پایان روز ۲۰ آذر ثبت شده است',
    },
    en: {
      title: 'Switchgear Testing, Instrumentation Calibration & Loop Checks',
      shortTitle: 'Electrical & Instrumentation',
      handoffFrom: 'Mechanical & Valves',
      handoffTo: 'Mechanical Completion Committee',
      coordinator: 'Mohammad Yadegar (Electrical Head) & Abedreza Reyhani (Instrument Head)',
      blockerNote: '220 cumulative E&I M-hrs logged through Day 3 (Azar 20)',
    },
  },
  'STG-6': {
    fa: {
      title: 'صدور گواهی MC، تست سرد (Cold Run)، تست نشتی و راه‌اندازی',
      shortTitle: 'تست سرد و راه‌اندازی',
      handoffFrom: 'کمیته بازرسی و MC',
      handoffTo: 'تولید و بهره‌برداری',
      coordinator: 'هادی اعمالی (مدیر نت احیا) و هاشم پیردیر (رئیس دفتر فنی)',
      blockerNote: 'برنامه‌ریزی‌شده برای فاز نهایی پروژه (۱۴۰۵/۱۰/۰۴ تا ۱۴۰۵/۱۰/۰۸)',
    },
    en: {
      title: 'MC Certification, Cold Run, Leak Testing & Startup',
      shortTitle: 'Cold Run & Startup',
      handoffFrom: 'Inspection & MC Committee',
      handoffTo: 'Production & Operations',
      coordinator: 'Hadi Aemali (Maintenance Mgr) & Hashem Pirdir (Tech Office Head)',
      blockerNote: 'Scheduled for final project phase (1405/10/04 to 1405/10/08)',
    },
  },
};

function getStageText(
  stage: CoordinationStage,
  field: keyof StageLocalizedText,
  isEn: boolean
): string {
  const val = stage[field];
  if (!isEn) return val;
  const entry = COORD_STAGE_EN[stage.id];
  if (entry && val === entry.fa[field]) {
    return entry.en[field];
  }
  return val;
}

export const CoordinationFlowchart: React.FC<CoordinationFlowchartProps> = ({
  stages,
  permitCategories = [],
  dailyProgress = [],
  currentReportDay = 1,
  weatherMeta = null,
  weatherLoading = false,
  onRefreshWeather,
  onChangeStages,
  onChangePermits,
}) => {
  const { lang, isEn, tr } = useI18n();
  const sortedStages = useMemo(
    () => [...stages].sort((a, b) => a.order - b.order),
    [stages]
  );
  const [selectedId, setSelectedId] = useState<string>(
    sortedStages.find((s) => s.status === 'at_risk')?.id ?? sortedStages[0]?.id ?? ''
  );
  const [customWeatherUrl, setCustomWeatherUrl] = useState<string>('');
  const [showUrlBox, setShowUrlBox] = useState<boolean>(false);

  const selectedStage =
    sortedStages.find((s) => s.id === selectedId) ?? sortedStages[0] ?? null;

  const summary = useMemo(() => {
    const activePermitsFromCategories = permitCategories.reduce((s, p) => s + (p.activeCount || 0), 0);
    const issuedTodayPermits = permitCategories.reduce((s, p) => s + (p.issuedToday || 0), 0);
    const closedPermits = permitCategories.reduce((s, p) => s + (p.closedCount || 0), 0);
    const totalPermits =
      permitCategories.length > 0
        ? activePermitsFromCategories
        : sortedStages.reduce((s, st) => s + st.activePermits, 0);
    const completedCount = sortedStages.filter((s) => s.status === 'completed').length;
    const atRiskCount = sortedStages.filter((s) => s.status === 'at_risk').length;
    const avgProgress =
      sortedStages.length > 0
        ? Math.round(
            sortedStages.reduce((s, st) => s + st.progressPct, 0) / sortedStages.length
          )
        : 0;
    return {
      totalPermits,
      issuedTodayPermits,
      closedPermits,
      completedCount,
      atRiskCount,
      avgProgress,
    };
  }, [sortedStages, permitCategories]);

  const todayWeather =
    dailyProgress.find((d) => d.day === currentReportDay) ?? dailyProgress[0] ?? null;
  const highWindDaysCount = dailyProgress.filter((d) => d.windSpeedKmh >= 30).length;
  const rainDaysCount = dailyProgress.filter(
    (d) => d.weatherCondition.includes('باران') || d.weatherCondition.includes('برف')
  ).length;

  const handlePatchPermit = (id: string, patch: Partial<WorkPermitCategory>) => {
    if (!onChangePermits) return;
    onChangePermits(permitCategories.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleAddPermit = () => {
    if (!onChangePermits) return;
    const nextItem: WorkPermitCategory = {
      id: `PTW-${Date.now().toString().slice(-4)}`,
      typeName: 'پرمیت تخصصی جدید',
      nature: 'عملیات ویژه شیفت',
      activeCount: 1,
      issuedToday: 1,
      closedCount: 0,
      notes: 'تایید مشترک بهره‌برداری و HSE',
    };
    onChangePermits([...permitCategories, nextItem]);
  };

  const handleDeletePermit = (id: string) => {
    if (!onChangePermits) return;
    onChangePermits(permitCategories.filter((p) => p.id !== id));
  };

  const updateStage = (id: string, patch: Partial<CoordinationStage>) => {
    onChangeStages(
      stages.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...patch };
        if (patch.progressPct !== undefined && patch.progressPct >= 100 && next.status !== 'completed') {
          next.status = 'completed';
        }
        return next;
      })
    );
  };

  const handleAddStage = () => {
    const nextOrder = (sortedStages[sortedStages.length - 1]?.order ?? 0) + 1;
    const newStage: CoordinationStage = {
      id: `STG-${Date.now().toString().slice(-4)}`,
      order: nextOrder,
      title: tr('گیت تحویل جدید واحد احیای مستقیم', 'New PERED Unit Handoff Gate'),
      shortTitle: tr(`گیت ${nextOrder}`, `Gate ${nextOrder}`),
      leadDiscipline: 'Operations',
      area: 'All',
      progressPct: 0,
      status: 'pending',
      activePermits: 0,
      handoffFrom: sortedStages[sortedStages.length - 1]?.shortTitle ?? tr('واحد قبل', 'Prev Unit'),
      handoffTo: tr('بهره‌برداری', 'Operations'),
      coordinator: tr('ستاد هماهنگی اورهال', 'Overhaul Coordination HQ'),
      blockerNote: tr('در انتظار پایش اجرایی شیفت', 'Awaiting shift execution check'),
    };
    onChangeStages([...stages, newStage]);
    setSelectedId(newStage.id);
  };

  return (
    <div className="space-y-6">
      {/* Top 3 Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('آمادگی گیت‌های تحویل و MC', 'MC & Handoff Gate Readiness')}
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
            {formatPct(summary.avgProgress, 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              `${formatNum(summary.completedCount)} از ${formatNum(sortedStages.length)} گیت تحویل تکمیل شده`,
              `${formatNum(summary.completedCount)} of ${formatNum(sortedStages.length)} handoff gates completed`
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('پایش جوی امروز سایت نی‌ریز', "Today's Weather at Neyriz Site")}
          </p>
          <p className="mt-1 text-xl font-bold text-amber-700 dark:text-amber-400 tabular-nums">
            {todayWeather
              ? `${toPersianDigits(todayWeather.tempMin)}°${tr(' تا ', ' to ')}${toPersianDigits(todayWeather.tempMax)}°C`
              : `${toPersianDigits(13)}°C`}
            <span className={`${isEn ? 'ml-2' : 'mr-2'} text-xs font-medium text-slate-500`}>
              {tr('باد', 'Wind')} {formatNum(todayWeather?.windSpeedKmh ?? 12)} km/h
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {translateWeatherText(todayWeather?.weatherCondition ?? 'صاف تا نیمه‌ابری', lang)} ·{' '}
            {tr(
              `${formatNum(highWindDaysCount)} روز هشدار باد`,
              `${formatNum(highWindDaysCount)} high-wind alert days`
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('گلوگاه‌های نیازمند تصمیم فوری', 'Bottlenecks Requiring Immediate Action')}
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              summary.atRiskCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatNum(summary.atRiskCount)}
            <span className={`${isEn ? 'ml-1.5' : 'mr-1.5'} text-xs font-medium text-slate-500`}>
              {tr('گلوگاه فعال', 'active bottlenecks')}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tr(
              'جهت جلوگیری از تاخیر در تحویل به بهره‌برداری',
              'To prevent handover delays to Operations'
            )}
          </p>
        </div>
      </div>

      {/* Live Neyriz Site Weather & End-of-Project Forecast Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <CloudSun className="w-4 h-4 text-amber-500 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {tr(
                  'پیش‌بینی و پایش جوی سایت فولاد غدیر نی‌ریز تا پایان پروژه (با قابلیت به‌روزرسانی لایو)',
                  'Neyriz Site Weather Forecast Through Project Completion (Live Update)'
                )}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {tr(
                `پوشش کامل روزهای اورهال تا ${toPersianDigits(dailyProgress[dailyProgress.length - 1]?.dateJalali ?? '1405/10/09')} (${formatNum(dailyProgress.length)} روز) — تشخیص خودکار روزهای بارندگی (${formatNum(rainDaysCount)} روز) و هشدار وزش باد برای عملیات ارتفاع و جرثقیل.`,
                `Covers all overhaul days through ${dailyProgress[dailyProgress.length - 1]?.dateJalali ?? '1405/10/09'} (${formatNum(dailyProgress.length)} days) — flags rain days (${formatNum(rainDaysCount)}) and high winds for crane/height ops.`
              )}
              {weatherMeta && (
                <span className={`${isEn ? 'ml-1.5' : 'mr-1.5'} font-semibold text-blue-700 dark:text-blue-400`}>
                  {tr('آخرین منبع:', 'Last Source:')} {weatherMeta.sourceLabel} ({weatherMeta.fetchedAt})
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start">
            <button
              type="button"
              onClick={() => setShowUrlBox((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              {tr('تنظیم لینک منبع هواشناسی', 'Configure Weather API URL')}
            </button>

            {onRefreshWeather && (
              <button
                type="button"
                disabled={weatherLoading}
                onClick={() => onRefreshWeather(customWeatherUrl.trim() || undefined)}
                className="btn-accent inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} />
                {weatherLoading
                  ? tr('در حال دریافت پیش‌بینی...', 'Fetching Forecast...')
                  : tr('به‌روزرسانی آنلاین آب‌وهوا و پیش‌بینی', 'Refresh Live Weather Forecast')}
              </button>
            )}
          </div>
        </div>

        {showUrlBox && (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 text-xs">
            <label className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
              {tr('لینک API هواشناسی (اختیاری):', 'Weather API URL (Optional):')}
            </label>
            <input
              type="url"
              dir="ltr"
              placeholder="https://api.open-meteo.com/v1/forecast?latitude=29.1986&longitude=54.3278..."
              value={customWeatherUrl}
              onChange={(e) => setCustomWeatherUrl(e.target.value)}
              className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
            {onRefreshWeather && (
              <button
                type="button"
                disabled={weatherLoading}
                onClick={() => onRefreshWeather(customWeatherUrl.trim() || undefined)}
                className="rounded-md bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 font-semibold cursor-pointer"
              >
                {tr('اعمال و دریافت', 'Apply & Fetch')}
              </button>
            )}
          </div>
        )}

        {/* Daily Weather Strip through Project End */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-2.5">
          {dailyProgress.map((dayRec) => {
            const isToday = dayRec.day === currentReportDay;
            const highWind = dayRec.windSpeedKmh >= 30;
            const hasRain =
              dayRec.weatherCondition.includes('باران') || dayRec.weatherCondition.includes('برف');
            const condClean = dayRec.weatherCondition.replace(' (پیش‌بینی اقلیمی)', '');
            return (
              <div
                key={dayRec.day}
                className={`rounded-lg border p-2.5 text-xs transition-colors ${
                  isToday
                    ? 'border-blue-600 dark:border-blue-400 bg-blue-50/60 dark:bg-blue-950/30 ring-1 ring-blue-500/30'
                    : highWind || hasRain
                    ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    {tr(`روز ${formatNum(dayRec.day)}`, `Day ${formatNum(dayRec.day)}`)}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {toPersianDigits(dayRec.dateJalali.slice(5))}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Thermometer className="w-3 h-3 text-rose-500 shrink-0" />
                    {toPersianDigits(dayRec.tempMin)}°..{toPersianDigits(dayRec.tempMax)}°
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 ${
                      highWind ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Wind className="w-3 h-3 shrink-0" />
                    {formatNum(dayRec.windSpeedKmh)}
                  </span>
                </div>

                <div
                  className="mt-1.5 flex items-center gap-1 text-[10.5px] text-slate-600 dark:text-slate-300 truncate"
                  title={translateWeatherText(dayRec.weatherCondition, lang)}
                >
                  {hasRain ? (
                    <CloudRain className="w-3 h-3 text-sky-600 shrink-0" />
                  ) : (
                    <CloudSun className="w-3 h-3 text-amber-500 shrink-0" />
                  )}
                  <span className="truncate">{translateWeatherText(condClean, lang)}</span>
                </div>

                {isToday && (
                  <div className="mt-1 text-[10px] font-bold text-blue-700 dark:text-blue-400">
                    {tr('روز جاری گزارش', 'Active Report Day')}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Gate Live Editor & Inter-Discipline Handoff Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {selectedStage && (
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {tr(
                    `ویرایشگر زنده گیت تحویل ${formatNum(selectedStage.order)}`,
                    `Live Gate Editor #${formatNum(selectedStage.order)}`
                  )}
                </p>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                  {getStageText(selectedStage, 'title', isEn)}
                </h3>
              </div>
              {selectedStage.status === 'completed' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              ) : selectedStage.status === 'at_risk' ? (
                <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
              ) : (
                <Clock className="w-5 h-5 text-blue-500 shrink-0" />
              )}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700 dark:text-slate-300">
                    {tr('درصد پیشرفت گیت تحویل', 'Handoff Gate Progress %')}
                  </label>
                  <span className="font-bold tabular-nums text-blue-600 dark:text-blue-400">
                    {formatPct(selectedStage.progressPct, 0)}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={selectedStage.progressPct}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { progressPct: Number(e.target.value) })
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('وضعیت اجرایی', 'Execution Status')}
                </label>
                <select
                  value={selectedStage.status}
                  onChange={(e) =>
                    updateStage(selectedStage.id, {
                      status: e.target.value as CoordinationStage['status'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                >
                  <option value="completed">{tr('تکمیل و تحویل‌شده', 'Completed & Handed Over')}</option>
                  <option value="active">{tr('در حال اجرا', 'Active / In Progress')}</option>
                  <option value="at_risk">{tr('گلوگاه / نیازمند هماهنگی', 'Bottleneck / At Risk')}</option>
                  <option value="pending">{tr('در انتظار پیش‌نیاز', 'Pending Prerequisite')}</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('تحویل‌دهنده (از واحد)', 'Handoff From')}
                  </label>
                  <input
                    type="text"
                    value={getStageText(selectedStage, 'handoffFrom', isEn)}
                    onChange={(e) =>
                      updateStage(selectedStage.id, { handoffFrom: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('تحویل‌گیرنده (به واحد)', 'Handoff To')}
                  </label>
                  <input
                    type="text"
                    value={getStageText(selectedStage, 'handoffTo', isEn)}
                    onChange={(e) =>
                      updateStage(selectedStage.id, { handoffTo: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('هماهنگ‌کننده مسئول', 'Lead Coordinator')}
                </label>
                <input
                  type="text"
                  value={getStageText(selectedStage, 'coordinator', isEn)}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { coordinator: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('یادداشت گلوگاه / اقدام هماهنگی', 'Blocker / Coordination Note')}
                </label>
                <textarea
                  rows={2}
                  value={getStageText(selectedStage, 'blockerNote', isEn)}
                  onChange={(e) =>
                    updateStage(selectedStage.id, { blockerNote: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        )}

        {/* Inter-Discipline Handoff Matrix */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {tr(
                  'ماتریس تحویل بین‌واحدی و کنترل آمادگی مکانیکال (Handoff & MC Gate)',
                  'Inter-Discipline Handoff Matrix & Mechanical Completion Gates'
                )}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleAddStage}
              className="btn-accent inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {tr('افزودن گیت تحویل', 'Add Gate')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className={`w-full ${isEn ? 'text-left' : 'text-right'} text-xs border-collapse`}>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <th className={`py-2 ${isEn ? 'pr-3' : 'pl-3'} font-semibold`}>{tr('گیت تحویل', 'Gate')}</th>
                  <th className="py-2 px-2 font-semibold">
                    {tr('زنجیره تحویل (از ← به)', 'Handoff Chain (From → To)')}
                  </th>
                  <th className="py-2 px-2 font-semibold">{tr('مسئول هماهنگی', 'Coordinator')}</th>
                  <th className={`py-2 ${isEn ? 'pl-2' : 'pr-2'} text-center font-semibold`}>{tr('پیشرفت', 'Progress')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sortedStages.map((stage) => {
                  const meta = STATUS_META[stage.status];
                  return (
                    <tr
                      key={stage.id}
                      onClick={() => setSelectedId(stage.id)}
                      className={`cursor-pointer transition-colors ${
                        selectedStage?.id === stage.id
                          ? 'bg-blue-50/50 dark:bg-blue-950/20'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className={`py-2.5 ${isEn ? 'pr-3' : 'pl-3'}`}>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatNum(stage.order)}. {getStageText(stage, 'shortTitle', isEn)}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${meta.textClass}`}>
                          {isEn ? meta.labelEn : meta.label}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300">
                        <span>{getStageText(stage, 'handoffFrom', isEn)}</span>
                        <span className="mx-1.5 text-slate-400">{isEn ? '→' : '←'}</span>
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {getStageText(stage, 'handoffTo', isEn)}
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400">
                        {getStageText(stage, 'coordinator', isEn)}
                      </td>
                      <td className={`py-2.5 ${isEn ? 'pl-2' : 'pr-2'} text-center tabular-nums font-bold text-slate-900 dark:text-slate-100`}>
                        {formatPct(stage.progressPct, 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
