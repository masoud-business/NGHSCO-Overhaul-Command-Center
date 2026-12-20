import type { CustomReportConfig, CustomReportWidgetId } from '../types/overhaul';

export const DEFAULT_WIDGET_ORDER: CustomReportWidgetId[] = [
  'scurve',
  'disc_gauges',
  'daily_variance',
  'disc_volume',
  'area_bars',
  'risks_donut',
  'key_activities',
];

export const DEFAULT_WIDGET_TITLES: Record<CustomReportWidgetId, string> = {
  scurve: 'نمودار S-CURVE اورهال',
  disc_gauges: 'درصد پیشرفت واقعی واحدهای اجرایی',
  daily_variance: 'درصد انحراف از برنامه روزانه',
  disc_volume: 'حجم کار واقعی اجرا شده به تفکیک واحدهای اجرایی',
  area_bars: 'نفر - ساعت انجام شده در هر ناحیه',
  risks_donut: 'ریسک ها و مشکلات روز',
  key_activities: 'فعالیت های کلیدی',
};

export function createDefaultCustomReportConfig(
  reportDateText = '1405/09/20'
): CustomReportConfig {
  return {
    reportTitle: 'گزارش روزانه تعمیرات اساسی ۱۴۰۵',
    companySubtitle: 'مجتمع فولاد غدیر نی‌ریز (NGHSCO)',
    dateLabel: 'گزارش روز',
    reportDateText,
    dataSourceMode: 'live_sync',
    headerBgColor: '#009E49',
    accentGreenColor: '#00A850',
    visibleWidgets: {
      scurve: true,
      disc_gauges: true,
      daily_variance: true,
      disc_volume: true,
      area_bars: true,
      risks_donut: true,
      key_activities: true,
    },
    widgetOrder: [...DEFAULT_WIDGET_ORDER],
    widgetTitles: { ...DEFAULT_WIDGET_TITLES },
    manualOverhaulPct: 8,
    manualCumulativeHours: 2392,
    manualTempMax: 14,
    manualTempMin: 0,
    exportSections: {
      includeMainSheet: true,
      includeUpcomingAttention: true,
      includeAiLookahead: true,
    },
    keyActivities: [
      { id: 'KA-1', title: 'تخلیه و سرد شدن کوره', progressPct: 100 },
      { id: 'KA-2', title: 'تعویض درام ها و بلت های معیوب خطوط MHU', progressPct: 15 },
      { id: 'KA-3', title: 'تخلیه پکینگ اسکرابرهای تاپ و کولینگ', progressPct: 30 },
      { id: 'KA-4', title: 'ترمیم نسوز فلوگس داکت جنوبی', progressPct: 10 },
      { id: 'KA-5', title: 'اورهال کمپرسورهای فرآیندی سایت', progressPct: 3 },
      { id: 'KA-6', title: 'تعمیرات ولوهای سایت', progressPct: 5 },
      { id: 'KA-7', title: 'ترمیم و تعویض تجهیزات Daybin', progressPct: 0 },
      { id: 'KA-8', title: 'تخلیه آب حوضچه های لجن ناحیه WTP', progressPct: 70 },
      { id: 'KA-9', title: 'ترمیم و تعویض تجهیزات فلزی خطوط MHU', progressPct: 5 },
      { id: 'KA-10', title: 'سرویس و کالیبره تجهیزات ابزاردقیق سایت', progressPct: 10 },
    ],
    dailyRisks: [
      {
        id: 'RK-1',
        label: 'عدم تامین به موقع متریال تعمیرات',
        sharePct: 40,
        color: '#009E49',
      },
      {
        id: 'RK-2',
        label: 'عدم حضور پیمانکاران در زمان شروع اورهال',
        sharePct: 40,
        color: '#1D6FB8',
      },
      {
        id: 'RK-3',
        label: 'عدم دسترسی به تجهیزات انباشت و برداشت به دلیل ادامه تخلیه گندله',
        sharePct: 10,
        color: '#9EB616',
      },
      {
        id: 'RK-4',
        label: 'سایر',
        sharePct: 10,
        color: '#6B7280',
      },
    ],
  };
}
