import React, { useMemo, useState } from 'react';
import {
  CloudRain,
  CloudSun,
  Link2,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import type {
  CoordinationStage,
  DailyProgressRecord,
  WorkPermitCategory,
} from '../types/overhaul';
import { formatNum, toPersianDigits } from '../utils/format';
import { translateWeatherText, useI18n } from '../utils/i18n';
import type { NeyrizWeatherPayload } from '../utils/weatherForecast';

interface CoordinationFlowchartProps {
  stages?: CoordinationStage[];
  permitCategories?: WorkPermitCategory[];
  dailyProgress?: DailyProgressRecord[];
  currentReportDay?: number;
  weatherMeta?: Pick<
    NeyrizWeatherPayload,
    'fetchedAt' | 'sourceLabel' | 'sourceUrl' | 'liveDaysCount' | 'projectedDaysCount' | 'currentTemp' | 'currentWindKmh' | 'currentCondition'
  > | null;
  weatherLoading?: boolean;
  onRefreshWeather?: (customUrl?: string) => Promise<void> | void;
  onChangeStages?: (stages: CoordinationStage[]) => void;
  onChangePermits?: (permits: WorkPermitCategory[]) => void;
}

export const CoordinationFlowchart: React.FC<CoordinationFlowchartProps> = ({
  dailyProgress = [],
  currentReportDay = 1,
  weatherMeta = null,
  weatherLoading = false,
  onRefreshWeather,
}) => {
  const { lang, isEn, tr } = useI18n();
  const [customWeatherUrl, setCustomWeatherUrl] = useState<string>('');
  const [showUrlBox, setShowUrlBox] = useState<boolean>(false);

  const todayWeather =
    dailyProgress.find((d) => d.day === currentReportDay) ?? dailyProgress[0] ?? null;

  const weatherStats = useMemo(() => {
    const highWindDays = dailyProgress.filter((d) => d.windSpeedKmh >= 30);
    const rainDays = dailyProgress.filter(
      (d) => d.weatherCondition.includes('باران') || d.weatherCondition.includes('برف')
    );
    const maxWind = dailyProgress.reduce((m, d) => Math.max(m, d.windSpeedKmh || 0), 0);
    const minTempOverall = dailyProgress.reduce(
      (m, d) => Math.min(m, Number.isFinite(d.tempMin) ? d.tempMin : 99),
      99
    );
    const maxTempOverall = dailyProgress.reduce(
      (m, d) => Math.max(m, Number.isFinite(d.tempMax) ? d.tempMax : -99),
      -99
    );
    return {
      highWindDays,
      rainDays,
      maxWind,
      minTempOverall: minTempOverall === 99 ? 0 : minTempOverall,
      maxTempOverall: maxTempOverall === -99 ? 15 : maxTempOverall,
    };
  }, [dailyProgress]);

  return (
    <div className="space-y-6">
      {/* Top 3 Neyriz Site Weather KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            {tr(`روز ${formatNum(currentReportDay)}`, `Day ${formatNum(currentReportDay)}`)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('هشدار باد شدید (عملیات ارتفاع و جرثقیل)', 'High-Wind Alert (Crane & Height Ops)')}
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              weatherStats.highWindDays.length > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatNum(weatherStats.highWindDays.length)}
            <span className={`${isEn ? 'ml-1.5' : 'mr-1.5'} text-xs font-medium text-slate-500`}>
              {tr('روز با باد ≥ ۳۰ km/h', 'days ≥ 30 km/h')}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {tr('بیشینه سرعت باد پیش‌بینی‌شده:', 'Peak Forecast Wind:')}{' '}
            <strong className="text-slate-800 dark:text-slate-200">{formatNum(weatherStats.maxWind)} km/h</strong>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('روزهای بارندگی و بازه پوشش پیش‌بینی', 'Precipitation Days & Forecast Horizon')}
          </p>
          <p
            className={`mt-1 text-2xl font-bold tabular-nums ${
              weatherStats.rainDays.length > 0
                ? 'text-sky-600 dark:text-sky-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {formatNum(weatherStats.rainDays.length)}
            <span className={`${isEn ? 'ml-1.5' : 'mr-1.5'} text-xs font-medium text-slate-500`}>
              {tr('روز بارندگی', 'rainy days')}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {tr('بازه دمایی کل دوره:', 'Period Temp Range:')}{' '}
            {toPersianDigits(weatherStats.minTempOverall)}°..{toPersianDigits(weatherStats.maxTempOverall)}°C (
            {formatNum(dailyProgress.length)} {tr('روز', 'days')})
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
                `پوشش کامل روزهای اورهال تا ${toPersianDigits(dailyProgress[dailyProgress.length - 1]?.dateJalali ?? '1405/10/09')} (${formatNum(dailyProgress.length)} روز) — تشخیص خودکار روزهای بارندگی (${formatNum(weatherStats.rainDays.length)} روز) و هشدار وزش باد برای عملیات ارتفاع و جرثقیل.`,
                `Covers all overhaul days through ${dailyProgress[dailyProgress.length - 1]?.dateJalali ?? '1405/10/09'} (${formatNum(dailyProgress.length)} days) — flags rain days (${formatNum(weatherStats.rainDays.length)}) and high winds for crane/height ops.`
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
    </div>
  );
};
