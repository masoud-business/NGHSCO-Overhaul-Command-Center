import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileDown,
  Link2,
  Loader2,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CustomReportConfig,
  CustomReportKeyActivity,
  CustomReportRiskItem,
  CustomReportWidgetId,
  GlobalFilters,
  OverhaulProjectState,
} from '../types/overhaul';
import { createDefaultCustomReportConfig } from '../data/customReportSeed';
import { computeDataSheetSnapshot, safeDivide } from '../utils/analytics';
import { formatShortJalaliTick, toPersianDigits } from '../utils/format';
import { exportElementToA4Pdf } from '../utils/pdfExport';
import { BrandLogo } from './BrandLogo';
import { DigitalSignatureMark } from './DigitalSignatureBadge';

interface CustomExecutiveReportProps {
  state: OverhaulProjectState;
  filters: GlobalFilters;
  onUpdateConfig: (next: CustomReportConfig) => void;
  onOpenMspImport?: () => void;
  onNotify: (msg: string) => void;
}

const DISC_GAUGE_COLORS: Record<string, string> = {
  Instrumentation: '#EAB308',
  Refractory: '#2563EB',
  Mechanical: '#1E293B',
  Electrical: '#22C55E',
};

function getActivityProgressCellStyle(pct: number): React.CSSProperties {
  if (pct >= 95) return { backgroundColor: '#63BE7B', color: '#052E16' };
  if (pct >= 60) return { backgroundColor: '#8ED09E', color: '#052E16' };
  if (pct >= 25) return { backgroundColor: '#B8E1C1', color: '#14532D' };
  if (pct >= 8) return { backgroundColor: '#DCF1E0', color: '#1E293B' };
  if (pct > 0) return { backgroundColor: '#ECF7EE', color: '#334155' };
  return { backgroundColor: '#F3F4F6', color: '#475569' };
}

export const CustomExecutiveReport: React.FC<CustomExecutiveReportProps> = ({
  state,
  filters,
  onUpdateConfig,
  onOpenMspImport,
  onNotify,
}) => {
  const sheetRef = useRef<HTMLDivElement>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [taskSearchQuery, setTaskSearchQuery] = useState('');
  const [editorTab, setEditorTab] = useState<'general' | 'widgets' | 'activities' | 'risks'>(
    'general'
  );

  const config: CustomReportConfig =
    state.customReportConfig ?? createDefaultCustomReportConfig(state.startDateJalali);

  const latestRecordedSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows),
    [state.dataSheetRows]
  );

  const targetSnapDay =
    filters.reportDay <= latestRecordedSnap.activeDay
      ? filters.reportDay
      : latestRecordedSnap.activeDay;

  const dsSnap = useMemo(
    () => computeDataSheetSnapshot(state.dataSheetRows, targetSnapDay),
    [state.dataSheetRows, targetSnapDay]
  );

  const activeDayRow = useMemo(
    () =>
      state.dataSheetRows.find((r) => r.day === targetSnapDay) ??
      state.dataSheetRows.find((r) => r.day === dsSnap.activeDay) ??
      state.dataSheetRows[0],
    [state.dataSheetRows, targetSnapDay, dsSnap.activeDay]
  );

  const isLive = config.dataSourceMode === 'live_sync';

  const headerDateText = isLive
    ? activeDayRow?.dateJalali ?? dsSnap.activeDateJalali
    : config.reportDateText;

  const overallPct = isLive ? Math.round(dsSnap.overhaulActualPct) : config.manualOverhaulPct;
  const cumulativeHours = isLive
    ? Math.round(dsSnap.overhaulActualHrs)
    : config.manualCumulativeHours;
  const tempMax = isLive ? dsSnap.maxTemp ?? 14 : config.manualTempMax;
  const tempMin = isLive ? dsSnap.minTemp ?? 0 : config.manualTempMin;

  // Discipline values (ordered visually right-to-left: Electrical, Mechanical, Refractory, Instrumentation)
  const disciplineCards = useMemo(() => {
    const orderKeys = ['Electrical', 'Mechanical', 'Refractory', 'Instrumentation'] as const;
    return orderKeys.map((key) => {
      const found = dsSnap.disciplineDonuts.find((d) => d.key === key);
      return {
        key,
        actualPct: Math.round(found?.actualPct ?? 0),
        actualHrs: Math.round(found?.actualHrs ?? 0),
        color: DISC_GAUGE_COLORS[key] ?? '#009E49',
      };
    });
  }, [dsSnap.disciplineDonuts]);

  // Area progress bars (Core, Utility, MHU)
  const areaBars = useMemo(() => {
    const orderKeys = ['Core', 'Utility', 'MHU'] as const;
    const maxHrs = Math.max(
      1,
      ...dsSnap.areaDonuts.map((a) => a.actualHrs || a.baselineTotalHrs || 0)
    );
    return orderKeys.map((key) => {
      const found = dsSnap.areaDonuts.find((a) => a.key === key);
      const hrs = Math.round(found?.actualHrs ?? 0);
      const pct = Math.round(found?.actualPct ?? 0);
      const widthPct =
        hrs <= 0 ? 0 : Math.max(8, Math.min(100, Math.round(safeDivide(hrs * 100, maxHrs, 10))));
      return { key, hrs, pct, widthPct };
    });
  }, [dsSnap.areaDonuts]);

  // S-Curve & Daily Variance points from state.dataSheetRows scoped cleanly to targetSnapDay
  const chartRows = useMemo(() => {
    const activeCutoff = Math.max(targetSnapDay, 1);
    return state.dataSheetRows.map((row) => {
      const planPct = Math.round(row.overhaulPlanPct ?? 0);
      const actualPct =
        row.overhaulActualPct !== null && row.day <= activeCutoff
          ? Math.round(row.overhaulActualPct)
          : null;
      const variance = actualPct !== null ? actualPct - planPct : null;
      return {
        day: row.day,
        dateJalali: row.dateJalali,
        shortTick: formatShortJalaliTick(row.dateJalali, row.day),
        planPct,
        actualPct,
        variance,
      };
    });
  }, [state.dataSheetRows, targetSnapDay]);

  const taskMap = useMemo(() => new Map(state.tasks.map((t) => [t.id, t])), [state.tasks]);

  const filteredMspTasks = useMemo(() => {
    const q = taskSearchQuery.trim().toLowerCase();
    const list = q
      ? state.tasks.filter((t) => `${t.wbs} ${t.taskName}`.toLowerCase().includes(q))
      : state.tasks;
    return list.slice(0, 80);
  }, [state.tasks, taskSearchQuery]);

  const riskSumPct = useMemo(
    () => config.dailyRisks.reduce((s, r) => s + Math.max(0, r.sharePct), 0),
    [config.dailyRisks]
  );

  const resolvedActivities = useMemo(
    () =>
      config.keyActivities.map((act) => {
        if (isLive && act.linkedTaskId) {
          const linked = taskMap.get(act.linkedTaskId);
          if (linked) {
            return { ...act, progressPct: Math.round(linked.percentComplete) };
          }
        }
        return act;
      }),
    [config.keyActivities, isLive, taskMap]
  );

  const patchConfig = (patch: Partial<CustomReportConfig>) => {
    onUpdateConfig({ ...config, ...patch });
  };

  const handleToggleWidget = (id: CustomReportWidgetId) => {
    patchConfig({
      visibleWidgets: {
        ...config.visibleWidgets,
        [id]: !config.visibleWidgets[id],
      },
    });
  };

  const handleMoveWidget = (id: CustomReportWidgetId, dir: -1 | 1) => {
    const idx = config.widgetOrder.indexOf(id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= config.widgetOrder.length) return;
    const nextOrder = [...config.widgetOrder];
    const tmp = nextOrder[idx];
    nextOrder[idx] = nextOrder[swapIdx];
    nextOrder[swapIdx] = tmp;
    patchConfig({ widgetOrder: nextOrder });
  };

  const handleUpdateWidgetTitle = (id: CustomReportWidgetId, title: string) => {
    patchConfig({
      widgetTitles: {
        ...config.widgetTitles,
        [id]: title,
      },
    });
  };

  const handleAddActivity = () => {
    const next: CustomReportKeyActivity = {
      id: `KA-${Date.now().toString().slice(-4)}`,
      title: 'فعالیت کلیدی جدید',
      progressPct: 0,
    };
    patchConfig({ keyActivities: [...config.keyActivities, next] });
  };

  const handleUpdateActivity = (id: string, patch: Partial<CustomReportKeyActivity>) => {
    patchConfig({
      keyActivities: config.keyActivities.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    });
  };

  const handleMoveActivity = (id: string, dir: -1 | 1) => {
    const idx = config.keyActivities.findIndex((a) => a.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= config.keyActivities.length) return;
    const next = [...config.keyActivities];
    const tmp = next[idx];
    next[idx] = next[swapIdx];
    next[swapIdx] = tmp;
    patchConfig({ keyActivities: next });
  };

  const handleDeleteActivity = (id: string) => {
    patchConfig({ keyActivities: config.keyActivities.filter((a) => a.id !== id) });
  };

  const handleAddRisk = () => {
    const next: CustomReportRiskItem = {
      id: `RK-${Date.now().toString().slice(-4)}`,
      label: 'ریسک یا گلوگاه جدید اجرایی',
      sharePct: 10,
      color: '#16A34A',
    };
    patchConfig({ dailyRisks: [...config.dailyRisks, next] });
  };

  const handleUpdateRisk = (id: string, patch: Partial<CustomReportRiskItem>) => {
    patchConfig({
      dailyRisks: config.dailyRisks.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const handleDeleteRisk = (id: string) => {
    patchConfig({ dailyRisks: config.dailyRisks.filter((r) => r.id !== id) });
  };

  const handleNormalizeRisks = () => {
    if (riskSumPct <= 0 || config.dailyRisks.length === 0) return;
    let remaining = 100;
    const normalized = config.dailyRisks.map((rk, idx) => {
      if (idx === config.dailyRisks.length - 1) {
        return { ...rk, sharePct: Math.max(0, remaining) };
      }
      const share = Math.round((Math.max(0, rk.sharePct) / riskSumPct) * 100);
      remaining -= share;
      return { ...rk, sharePct: share };
    });
    patchConfig({ dailyRisks: normalized });
    onNotify('درصدهای ریسک‌ها به‌صورت دقیق روی جمع ۱۰۰٪ تراز شد.');
  };

  const handleResetDefault = () => {
    onUpdateConfig(createDefaultCustomReportConfig(dsSnap.activeDateJalali || '1405/09/20'));
    onNotify('قالب گزارش سفارشی به چیدمان استاندارد PDF بازگردانی شد.');
  };

  const handleDownloadPdf = async () => {
    if (!sheetRef.current) return;
    setPdfLoading(true);
    try {
      const fn = await exportElementToA4Pdf(sheetRef.current, {
        fileName: `NGHSCO_Daily_Report_${headerDateText.replace(/\//g, '.')}.pdf`,
        orientation: 'landscape',
        fitSinglePage: true,
      });
      onNotify(`فایل PDF گزارش روزانه (${fn}) با موفقیت تولید و دانلود شد.`);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `خطا در خروجی PDF: ${err.message}`
          : 'خطا در تولید PDF؛ می‌توانید از دکمه چاپ مرورگر استفاده کنید.'
      );
    } finally {
      setPdfLoading(false);
    }
  };

  const handleBrowserPrint = () => {
    const styleId = 'dynamic-print-page-orientation';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: A4 landscape; margin: 6mm; }';
    window.print();
  };

  // --- SVG Chart Renderers matching the PDF visual design ---
  const renderSCurveSvg = () => {
    const w = 580;
    const h = 248;
    const padL = 26;
    const padR = 18;
    const padT = 30;
    const padB = 56;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(2, chartRows.length);

    const xOf = (i: number) => padL + (i / (n - 1)) * plotW;
    const yOf = (pct: number) => padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

    const planPts = chartRows.map((r, i) => `${xOf(i).toFixed(1)},${yOf(r.planPct).toFixed(1)}`).join(' ');
    const actualPts = chartRows
      .map((r, i) => (r.actualPct !== null ? `${xOf(i).toFixed(1)},${yOf(r.actualPct).toFixed(1)}` : null))
      .filter(Boolean)
      .join(' ');

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="نمودار S-Curve اورهال">
        {/* Subtle horizontal reference gridlines */}
        {[25, 50, 75, 100].map((pct) => (
          <line
            key={`grid-${pct}`}
            x1={padL}
            x2={w - padR}
            y1={yOf(pct)}
            y2={yOf(pct)}
            stroke="#F1F5F9"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        ))}
        {/* Baseline floor */}
        <line x1={padL} x2={w - padR} y1={yOf(0)} y2={yOf(0)} stroke="#CBD5E1" strokeWidth="1" />

        {/* Overhaul Plan line (Green with square markers) */}
        <polyline
          fill="none"
          stroke={config.accentGreenColor || '#00A850'}
          strokeWidth="3"
          strokeLinejoin="round"
          points={planPts}
        />
        {chartRows.map((r, i) => {
          const x = xOf(i);
          const y = yOf(r.planPct);
          const closeToActual = r.actualPct !== null && Math.abs(r.planPct - r.actualPct) <= 4;
          const labelY = closeToActual && r.planPct <= r.actualPct! ? y - 10 : y - 8;
          return (
            <g key={`plan-${r.day}`}>
              <title>{`روز ${r.day} (${r.dateJalali}) — برنامه: ${r.planPct}%`}</title>
              <rect
                x={x - 3}
                y={y - 3}
                width="6"
                height="6"
                fill={config.accentGreenColor || '#00A850'}
              />
              <text
                x={x}
                y={labelY}
                fontSize="9"
                fontWeight="700"
                fill="#374151"
                stroke="#FFFFFF"
                strokeWidth="3"
                paintOrder="stroke"
                strokeLinejoin="round"
                textAnchor="middle"
              >
                {r.planPct}
              </text>
            </g>
          );
        })}

        {/* Overhaul Actual line (Charcoal with markers) */}
        {actualPts && (
          <polyline fill="none" stroke="#1F2937" strokeWidth="2.8" strokeLinejoin="round" points={actualPts} />
        )}
        {chartRows.map((r, i) => {
          if (r.actualPct === null) return null;
          const x = xOf(i);
          const y = yOf(r.actualPct);
          const labelY = r.actualPct <= r.planPct ? y + 14 : y - 10;
          return (
            <g key={`act-${r.day}`}>
              <title>{`روز ${r.day} (${r.dateJalali}) — واقعی: ${r.actualPct}% (انحراف: ${r.variance ?? 0}%)`}</title>
              <polygon
                points={`${x},${y - 4.4} ${x + 4.4},${y} ${x},${y + 4.4} ${x - 4.4},${y}`}
                fill="#1F2937"
              />
              <text
                x={x}
                y={labelY}
                fontSize="9.5"
                fontWeight="800"
                fill="#B91C1C"
                stroke="#FFFFFF"
                strokeWidth="3.2"
                paintOrder="stroke"
                strokeLinejoin="round"
                textAnchor="middle"
              >
                {r.actualPct}
              </text>
            </g>
          );
        })}

        {/* Tilted Jalali X-Axis labels */}
        {chartRows.map((r, i) => {
          const x = xOf(i);
          const y = h - 18;
          return (
            <text
              key={`tick-${r.day}`}
              x={x}
              y={y}
              fontSize="8.5"
              fill="#4B5563"
              textAnchor="end"
              transform={`rotate(-45 ${x} ${y})`}
            >
              {r.shortTick}
            </text>
          );
        })}

        {/* Inline Legend matching PDF placement */}
        <g transform={`translate(${w - 148}, ${padT + plotH * 0.42})`}>
          <rect x="-6" y="-5" width="144" height="40" rx="4" fill="#FFFFFF" fillOpacity="0.88" />
          <line x1="0" y1="6" x2="22" y2="6" stroke={config.accentGreenColor || '#00A850'} strokeWidth="2.5" />
          <rect x="8.5" y="3.5" width="5" height="5" fill={config.accentGreenColor || '#00A850'} />
          <text x="27" y="9" fontSize="9.5" fill="#1F2937" fontWeight="600">
            Overhaul (Plan)%
          </text>

          <line x1="0" y1="24" x2="22" y2="24" stroke="#1F2937" strokeWidth="2.5" />
          <polygon points="11,21 14,24 11,27 8,24" fill="#1F2937" />
          <text x="27" y="27" fontSize="9.5" fill="#1F2937" fontWeight="600">
            Overhaul (Actual)%
          </text>
        </g>
      </svg>
    );
  };

  const renderSegmentedGauge = (
    pct: number,
    color: string,
    label: string,
    actualHrs: number
  ) => {
    const totalTicks = 36;
    const filledTicks = Math.round((Math.max(0, Math.min(100, pct)) / 100) * totalTicks);
    const cx = 48;
    const cy = 48;
    const rInner = 27;
    const rOuter = 40;

    return (
      <div
        key={label}
        className="flex flex-col items-center"
        title={`${label}: ${pct}% (${actualHrs} نفرساعت)`}
      >
        <svg width="96" height="96" viewBox="0 0 96 96">
          {Array.from({ length: totalTicks }, (_, idx) => {
            const angleDeg = -90 + (idx / totalTicks) * 360;
            const rad = (angleDeg * Math.PI) / 180;
            const x1 = cx + rInner * Math.cos(rad);
            const y1 = cy + rInner * Math.sin(rad);
            const x2 = cx + rOuter * Math.cos(rad);
            const y2 = cy + rOuter * Math.sin(rad);
            const isFilled = idx < filledTicks;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isFilled ? color : '#E2E8F0'}
                strokeWidth="3.2"
                strokeLinecap="butt"
              />
            );
          })}
          <text
            x={cx}
            y={cy + 6}
            textAnchor="middle"
            fontSize="15"
            fontWeight="800"
            fill={color}
          >
            {pct}%
          </text>
        </svg>
        <div className="text-[12px] font-extrabold mt-0.5" style={{ color }}>
          {label}
        </div>
      </div>
    );
  };

  const renderDailyVarianceSvg = () => {
    const w = 560;
    const h = 155;
    const padL = 18;
    const padR = 14;
    const padT = 22;
    const padB = 42;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const n = Math.max(2, chartRows.length);
    const colW = plotW / n;

    const absMax = Math.max(
      2,
      ...chartRows.map((r) => (r.variance !== null ? Math.abs(r.variance) : 0))
    );
    const zeroY = padT + plotH * 0.68;
    const scalePos = (zeroY - padT) / absMax;
    const scaleNeg = (padT + plotH - zeroY) / absMax;

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="درصد انحراف از برنامه روزانه">
        <line x1={padL} x2={w - padR} y1={zeroY} y2={zeroY} stroke="#D1D5DB" strokeWidth="1" />
        {chartRows.map((r, i) => {
          const cx = padL + i * colW + colW / 2;
          const barW = Math.min(18, Math.max(8, colW * 0.62));
          if (r.variance === null) {
            return (
              <text
                key={`vt-${r.day}`}
                x={cx}
                y={h - 20}
                fontSize="8"
                fill="#4B5563"
                textAnchor="end"
                transform={`rotate(-45 ${cx} ${h - 20})`}
              >
                {r.shortTick}
              </text>
            );
          }

          const val = r.variance;
          const barH = val === 0 ? 1.5 : Math.max(2, Math.abs(val) * (val >= 0 ? scalePos : scaleNeg));
          const barY = val >= 0 ? zeroY - barH : zeroY;

          return (
            <g key={`vb-${r.day}`}>
              <title>{`روز ${r.day} (${r.dateJalali}) — انحراف روزانه: ${val > 0 ? `+${val}` : val}%`}</title>
              <rect
                x={cx - barW / 2}
                y={barY}
                width={barW}
                height={barH}
                fill="#EA580C"
                rx="1"
              />
              <text
                x={cx}
                y={val >= 0 ? barY - 4 : barY + barH + 10}
                fontSize="9.5"
                fontWeight="700"
                fill="#1F2937"
                stroke="#FFFFFF"
                strokeWidth="2.6"
                paintOrder="stroke"
                textAnchor="middle"
              >
                {val}
              </text>
              <text
                x={cx}
                y={h - 20}
                fontSize="8"
                fill="#4B5563"
                textAnchor="end"
                transform={`rotate(-45 ${cx} ${h - 20})`}
              >
                {r.shortTick}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderDiscVolumeSvg = () => {
    // Visual order matching PDF: Instrumentation, Refractory, Mechanical, Electrical (left-to-right)
    const ordered = [...disciplineCards].reverse();
    const w = 520;
    const h = 155;
    const padL = 24;
    const padR = 24;
    const padT = 24;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const colW = plotW / ordered.length;
    const maxVal = Math.max(100, ...ordered.map((d) => d.actualHrs));

    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto" role="img" aria-label="حجم کار واقعی اجرا شده به تفکیک واحدهای اجرایی">
        <line
          x1={padL}
          x2={w - padR}
          y1={padT + plotH * 0.5}
          y2={padT + plotH * 0.5}
          stroke="#F1F5F9"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <line x1={padL} x2={w - padR} y1={padT + plotH} y2={padT + plotH} stroke="#CBD5E1" strokeWidth="1" />
        {ordered.map((d, idx) => {
          const cx = padL + idx * colW + colW / 2;
          const barW = 54;
          const barH = d.actualHrs > 0 ? Math.max(3, (d.actualHrs / maxVal) * plotH) : 0;
          const barY = padT + plotH - barH;
          return (
            <g key={d.key}>
              <title>{`${d.key}: ${d.actualHrs} نفرساعت (${d.actualPct}%)`}</title>
              {barH > 0 && (
                <rect x={cx - barW / 2} y={barY} width={barW} height={barH} fill="#737373" rx="1" />
              )}
              <text
                x={cx}
                y={barH > 0 ? barY - 6 : padT + plotH - 6}
                fontSize="10.5"
                fontWeight="700"
                fill="#111827"
                textAnchor="middle"
              >
                {d.actualHrs}
              </text>
              <text
                x={cx}
                y={h - 8}
                fontSize="10.5"
                fontWeight="700"
                fill="#374151"
                textAnchor="middle"
              >
                {d.key}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  const renderRisksDonutSvg = () => {
    const activeRisks = config.dailyRisks.filter((r) => r.sharePct > 0);
    const total = Math.max(
      1,
      activeRisks.reduce((s, r) => s + r.sharePct, 0)
    );
    const size = 190;
    const cx = size / 2;
    const cy = size / 2;
    const r = 52;
    const strokeW = 28;
    const circ = 2 * Math.PI * r;
    let accAngle = -Math.PI / 2;
    let accLen = 0;

    return (
      <svg viewBox={`0 0 ${size} ${size}`} className="w-44 h-44 mx-auto" role="img" aria-label="ریسک‌ها و مشکلات روز">
        {activeRisks.map((risk) => {
          const frac = risk.sharePct / total;
          const segLen = frac >= 0.999 ? circ : frac * circ;
          const offset = -accLen;
          const midAngle = accAngle + frac * Math.PI;
          accLen += segLen;
          accAngle += frac * 2 * Math.PI;

          const labelR = r + strokeW / 2 + 17;
          const lx = cx + labelR * Math.cos(midAngle);
          const ly = cy + labelR * Math.sin(midAngle) + 4;
          const pctLabel = Math.round(frac * 100);

          return (
            <g key={risk.id}>
              <title>{`${risk.label}: ${pctLabel}%`}</title>
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={risk.color}
                strokeWidth={strokeW}
                strokeDasharray={`${segLen} ${Math.max(0, circ - segLen)}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
              {pctLabel > 0 && (
                <text
                  x={lx}
                  y={ly}
                  fontSize="11"
                  fontWeight="700"
                  fill="#1F2937"
                  textAnchor="middle"
                >
                  {pctLabel}%
                </text>
              )}
            </g>
          );
        })}
      </svg>
    );
  };

  // --- Individual Widget Cards ---
  const renderWidgetById = (id: CustomReportWidgetId) => {
    if (!config.visibleWidgets[id]) return null;
    const title = config.widgetTitles[id];

    switch (id) {
      case 'scurve':
        return (
          <div
            key={id}
            className="bg-white border border-slate-300 rounded-xs p-3 flex flex-col justify-between h-full"
          >
            <h3 className="text-center text-sm font-bold text-slate-700 mb-1">{title}</h3>
            <div className="flex-1 flex items-center" dir="ltr">
              {renderSCurveSvg()}
            </div>
          </div>
        );

      case 'disc_gauges':
        return (
          <div
            key={id}
            className="bg-white border border-slate-300 rounded-xs p-3 flex flex-col justify-between"
          >
            <h3 className="text-center text-sm font-bold text-slate-700 mb-2">{title}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center" dir="rtl">
              {disciplineCards.map((d) =>
                renderSegmentedGauge(d.actualPct, d.color, d.key, d.actualHrs)
              )}
            </div>
          </div>
        );

      case 'disc_volume':
        return (
          <div key={id} className="bg-white border border-slate-300 rounded-xs p-3">
            <h3 className="text-center text-sm font-bold text-slate-700 mb-1">{title}</h3>
            <div dir="ltr">{renderDiscVolumeSvg()}</div>
          </div>
        );

      case 'daily_variance':
        return (
          <div key={id} className="bg-white border border-slate-300 rounded-xs p-3">
            <h3 className="text-center text-sm font-bold text-slate-700 mb-1">{title}</h3>
            <div dir="ltr">{renderDailyVarianceSvg()}</div>
          </div>
        );

      case 'key_activities':
        return (
          <div key={id} className="bg-white border border-slate-300 rounded-xs p-2.5 flex flex-col">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="bg-[#F59E0B] text-slate-900 font-bold">
                  <th className="py-1.5 px-2 text-center border border-slate-300 w-24">
                    درصد پیشرفت
                  </th>
                  <th className="py-1.5 px-2 text-center border border-slate-300">{title}</th>
                </tr>
              </thead>
              <tbody>
                {resolvedActivities.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50">
                    <td
                      className="py-1 px-2 text-center font-bold border border-slate-300 tabular-nums"
                      style={getActivityProgressCellStyle(act.progressPct)}
                    >
                      {act.progressPct}%
                    </td>
                    <td className="py-1 px-2 text-center font-semibold text-slate-800 border border-slate-300">
                      {act.title}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'risks_donut':
        return (
          <div key={id} className="bg-white border border-slate-300 rounded-xs p-3 flex flex-col justify-between">
            <h3 className="text-center text-sm font-bold text-slate-700 mb-1">{title}</h3>
            <div dir="ltr">{renderRisksDonutSvg()}</div>
            <ul className="space-y-1.5 mt-2 text-[10.5px] text-slate-700 pr-2">
              {config.dailyRisks.map((risk) => (
                <li key={risk.id} className="flex items-start gap-2">
                  <span
                    className="w-2.5 h-2.5 mt-1 shrink-0 rounded-[1px]"
                    style={{ backgroundColor: risk.color }}
                  />
                  <span className="leading-snug">{risk.label}</span>
                </li>
              ))}
            </ul>
          </div>
        );

      case 'area_bars':
        return (
          <div key={id} className="bg-white border border-slate-300 rounded-xs p-3 flex flex-col justify-between">
            <h3 className="text-center text-sm font-bold text-slate-700 mb-3">{title}</h3>
            <div className="space-y-4 flex-1 flex flex-col justify-center px-2" dir="ltr">
              {areaBars.map((a) => (
                <div key={a.key} className="flex items-center gap-3">
                  <div className="w-16 text-left text-xs font-extrabold text-slate-800 shrink-0">
                    {a.key}
                  </div>
                  <div className="flex-1 flex flex-col items-center">
                    <div
                      className="w-full h-7 border-2 bg-white flex items-center overflow-hidden"
                      style={{ borderColor: config.accentGreenColor || '#009E49' }}
                    >
                      <div
                        className={`h-full flex items-center justify-center text-[10px] font-bold tabular-nums ${
                          a.hrs > 0 ? 'text-white' : 'text-slate-700'
                        }`}
                        style={{
                          width: a.hrs > 0 ? `${Math.max(14, a.widthPct)}%` : '28px',
                          backgroundColor:
                            a.hrs > 0 ? config.accentGreenColor || '#009E49' : '#E2E8F0',
                        }}
                      >
                        {a.pct}%
                      </div>
                    </div>
                    <div className="text-[11px] font-bold text-slate-800 mt-1 tabular-nums">
                      {a.hrs}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
    }
  };

  const renderTopKpiStrip = () => (
    <div className="grid grid-cols-3 gap-2" dir="rtl">
      {/* Right KPI: Cumulative Work */}
      <div
        className="rounded-xs p-2.5 text-white flex flex-col items-center justify-center text-center min-h-[76px]"
        style={{ backgroundColor: config.headerBgColor || '#009E49' }}
      >
        <div className="text-xs font-semibold opacity-95">کار انجام شده تجمعی</div>
        <div className="text-xl font-extrabold mt-1 tabular-nums">
          {toPersianDigits(cumulativeHours)} <span className="text-sm font-bold">نفرساعت</span>
        </div>
      </div>

      {/* Center KPI: Overall % */}
      <div
        className="rounded-xs p-2.5 text-white flex flex-col items-center justify-center text-center min-h-[76px]"
        style={{ backgroundColor: config.headerBgColor || '#009E49' }}
      >
        <div className="text-xs font-semibold opacity-95">درصد پیشرفت کل</div>
        <div className="text-2xl font-extrabold mt-1 tabular-nums">{overallPct}%</div>
      </div>

      {/* Left KPI: Site Temp & Sun Icon */}
      <div
        className="rounded-xs px-3 py-2 text-white flex items-center justify-between gap-2 min-h-[76px]"
        style={{ backgroundColor: config.headerBgColor || '#009E49' }}
        dir="ltr"
      >
        <div className="space-y-1 text-sm font-extrabold tabular-nums">
          <div className="flex items-center gap-1.5">
            <span>{tempMax} °C</span>
            <span className="text-rose-500 font-black">↑</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>{tempMin} °C</span>
            <span className="text-sky-300 font-black">↓</span>
          </div>
        </div>
        <svg width="42" height="42" viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
          <defs>
            <radialGradient id="nghscoSun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="60%" stopColor="#FACC15" />
              <stop offset="100%" stopColor="#EA580C" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="24" cy="24" r="22" fill="url(#nghscoSun)" opacity="0.65" />
          <circle cx="24" cy="24" r="12" fill="#FACC15" />
        </svg>
      </div>
    </div>
  );

  const isDefaultOrder =
    config.widgetOrder.join(',') ===
      'scurve,disc_gauges,daily_variance,disc_volume,area_bars,risks_donut,key_activities' &&
    config.visibleWidgets.scurve &&
    config.visibleWidgets.disc_gauges;

  return (
    <div className="space-y-5">
      {/* Control Toolbar (Hidden on Print) */}
      <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
            داشبورد گزارش روزانه سفارشی (منطبق با قالب استاندارد PDF)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            حالت فعلی:{' '}
            <strong className="text-emerald-700 dark:text-emerald-400">
              {isLive ? 'همگام‌سازی زنده با داده‌های XML و شیت Data' : 'مقادیر سفارشی دستی'}
            </strong>{' '}
            · قابلیت ویرایش متن‌ها، تغییر ترتیب/نمایش باکس‌ها، اتصال فعالیت‌ها به MSP و خروجی A4 PDF
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => patchConfig({ dataSourceMode: 'live_sync' })}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                isLive
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              داده‌های زنده پروژه
            </button>
            <button
              type="button"
              onClick={() => patchConfig({ dataSourceMode: 'custom_override' })}
              className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                !isLive
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              ویرایش عددی دستی
            </button>
          </div>

          {onOpenMspImport && (
            <button
              type="button"
              onClick={onOpenMspImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              بارگذاری XML جدید MSP
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            {showEditor ? 'بستن پنل سفارشی‌سازی' : 'سفارشی‌سازی و ویرایش گزارش'}
          </button>

          <button
            type="button"
            disabled={pdfLoading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white cursor-pointer whitespace-nowrap"
          >
            {pdfLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            {pdfLoading ? 'در حال تولید PDF...' : 'دانلود PDF (A4 افقی)'}
          </button>

          <button
            type="button"
            onClick={handleBrowserPrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            چاپ
          </button>
        </div>
      </section>

      {/* Customization Drawer Panel (Hidden on Print) */}
      {showEditor && (
        <section className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'general', label: '۱. سربرگ، رنگ و اعداد کلان' },
                  { id: 'widgets', label: '۲. چیدمان و تغییر باکس‌ها' },
                  { id: 'activities', label: '۳. فعالیت‌های کلیدی (اتصال MSP)' },
                  { id: 'risks', label: '۴. ریسک‌ها و مشکلات روز' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditorTab(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer transition-colors ${
                    editorTab === tab.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بازنشانی به قالب پیش‌فرض PDF
            </button>
          </div>

          {editorTab === 'general' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">عنوان اصلی سربرگ گزارش</label>
                <input
                  type="text"
                  value={config.reportTitle}
                  onChange={(e) => patchConfig({ reportTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">برچسب تاریخ (سمت چپ)</label>
                <input
                  type="text"
                  value={config.dateLabel}
                  onChange={(e) => patchConfig({ dateLabel: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">تاریخ گزارش (در حالت دستی)</label>
                <input
                  type="text"
                  value={config.reportDateText}
                  onChange={(e) => patchConfig({ reportDateText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">رنگ سربرگ و باکس‌های KPI</label>
                <input
                  type="color"
                  value={config.headerBgColor}
                  onChange={(e) => patchConfig({ headerBgColor: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 cursor-pointer"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">رنگ نمودار برنامه و نواحی</label>
                <input
                  type="color"
                  value={config.accentGreenColor}
                  onChange={(e) => patchConfig({ accentGreenColor: e.target.value })}
                  className="h-9 w-full rounded border border-slate-300 cursor-pointer"
                />
              </div>

              {!isLive && (
                <>
                  <div>
                    <label className="block font-semibold mb-1">درصد پیشرفت کل دستی (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={config.manualOverhaulPct}
                      onChange={(e) =>
                        patchConfig({ manualOverhaulPct: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">کار انجام‌شده تجمعی دستی (ساعت)</label>
                    <input
                      type="number"
                      min={0}
                      value={config.manualCumulativeHours}
                      onChange={(e) =>
                        patchConfig({ manualCumulativeHours: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">حداکثر دما دستی (°C)</label>
                    <input
                      type="number"
                      value={config.manualTempMax}
                      onChange={(e) => patchConfig({ manualTempMax: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">حداقل دما دستی (°C)</label>
                    <input
                      type="number"
                      value={config.manualTempMin}
                      onChange={(e) => patchConfig({ manualTempMin: Number(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 tabular-nums"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {editorTab === 'widgets' && (
            <div className="space-y-2 text-xs">
              <p className="text-slate-500 dark:text-slate-400 mb-2">
                می‌توانید هر باکس را فعال/غیرفعال کنید، عنوان آن را ویرایش کنید یا جایگاه باکس‌ها را جابه‌جا نمایید:
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {config.widgetOrder.map((wId, idx) => (
                  <div
                    key={wId}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60"
                  >
                    <input
                      type="checkbox"
                      checked={config.visibleWidgets[wId]}
                      onChange={() => handleToggleWidget(wId)}
                      aria-label={`نمایش ${config.widgetTitles[wId]}`}
                      className="rounded border-slate-300"
                    />
                    <input
                      type="text"
                      value={config.widgetTitles[wId]}
                      onChange={(e) => handleUpdateWidgetTitle(wId, e.target.value)}
                      className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold"
                    />
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveWidget(wId, -1)}
                      aria-label="انتقال به بالا"
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === config.widgetOrder.length - 1}
                      onClick={() => handleMoveWidget(wId, 1)}
                      aria-label="انتقال به پایین"
                      className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {editorTab === 'activities' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  درصد پیشرفت هر فعالیت کلیدی را مستقیم وارد کنید یا با جستجو به یکی از {toPersianDigits(state.tasks.length)} فعالیت MSP متصل نمایید:
                </span>
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={taskSearchQuery}
                      onChange={(e) => setTaskSearchQuery(e.target.value)}
                      placeholder="جستجو در فعالیت‌های MSP..."
                      className="w-48 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pr-8 pl-2.5 py-1.5 text-[11px]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddActivity}
                    className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن فعالیت کلیدی
                  </button>
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {config.keyActivities.map((act, idx) => {
                  const linkedTask = act.linkedTaskId ? taskMap.get(act.linkedTaskId) : undefined;
                  const selectTasks =
                    linkedTask && !filteredMspTasks.some((t) => t.id === linkedTask.id)
                      ? [linkedTask, ...filteredMspTasks]
                      : filteredMspTasks;
                  return (
                    <div
                      key={act.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
                    >
                      <input
                        type="text"
                        value={act.title}
                        onChange={(e) => handleUpdateActivity(act.id, { title: e.target.value })}
                        className="md:col-span-5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-medium"
                      />
                      <div className="md:col-span-2 flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={act.progressPct}
                          onChange={(e) =>
                            handleUpdateActivity(act.id, {
                              progressPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                            })
                          }
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center font-bold tabular-nums"
                        />
                        <span>%</span>
                      </div>
                      <div className="md:col-span-3 flex items-center gap-1">
                        <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          value={act.linkedTaskId ?? ''}
                          onChange={(e) => {
                            const taskId = e.target.value || undefined;
                            const linked = taskId ? taskMap.get(taskId) : undefined;
                            handleUpdateActivity(act.id, {
                              linkedTaskId: taskId,
                              progressPct: linked ? Math.round(linked.percentComplete) : act.progressPct,
                            });
                          }}
                          className="w-full rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-[11px]"
                        >
                          <option value="">— مقدار دستی —</option>
                          {selectTasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              [{t.wbs}] {t.taskName.slice(0, 32)} ({Math.round(t.percentComplete)}%)
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="md:col-span-2 flex items-center justify-end gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveActivity(act.id, -1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === config.keyActivities.length - 1}
                          onClick={() => handleMoveActivity(act.id, 1)}
                          className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteActivity(act.id)}
                          className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {editorTab === 'risks' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 dark:text-slate-400">
                    ویرایش موارد نمودار دایره‌ای «ریسک‌ها و مشکلات روز»:
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold tabular-nums ${
                      riskSumPct === 100
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                        : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                    }`}
                  >
                    جمع کل: {toPersianDigits(riskSumPct)}٪
                  </span>
                  {riskSumPct !== 100 && riskSumPct > 0 && (
                    <button
                      type="button"
                      onClick={handleNormalizeRisks}
                      className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      تراز به ۱۰۰٪
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleAddRisk}
                  className="btn-accent inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  افزودن ریسک
                </button>
              </div>
              <div className="space-y-2">
                {config.dailyRisks.map((rk) => (
                  <div
                    key={rk.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50"
                  >
                    <input
                      type="color"
                      value={rk.color}
                      onChange={(e) => handleUpdateRisk(rk.id, { color: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 cursor-pointer shrink-0"
                    />
                    <input
                      type="text"
                      value={rk.label}
                      onChange={(e) => handleUpdateRisk(rk.id, { label: e.target.value })}
                      className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={rk.sharePct}
                        onChange={(e) =>
                          handleUpdateRisk(rk.id, {
                            sharePct: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-center font-bold tabular-nums"
                      />
                      <span>%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRisk(rk.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* A4 Landscape Executive Daily Report Sheet (Always crisp Light Canvas matching attached PDF) */}
      <article
        ref={sheetRef}
        dir="rtl"
        className="print-sheet bg-[#F1F3F5] text-slate-900 border border-slate-300 rounded-md p-2.5 shadow-sm max-w-[1280px] mx-auto space-y-2.5 overflow-hidden"
      >
        {/* Top Green Executive Banner */}
        <header
          className="text-white px-3 sm:px-4 py-2 rounded-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4"
          style={{ backgroundColor: config.headerBgColor || '#009E49' }}
        >
          {/* Right Brand Logo + NGHSCO */}
          <div className="flex items-center gap-2.5 shrink-0 order-1">
            <BrandLogo imgClassName="h-8 sm:h-10 w-auto object-contain" framed />
            <div className="leading-tight">
              <div className="text-xs sm:text-sm font-extrabold tracking-tight">مجتمع فولاد غدیر نی‌ریز</div>
              <div className="text-[8px] sm:text-[8.5px] font-medium tracking-wider opacity-90" dir="ltr">
                NEYRIZ GHADIR STEEL COMPLEX
              </div>
            </div>
          </div>

          {/* Center Title */}
          <h1 className="text-base sm:text-2xl font-extrabold text-center tracking-tight order-3 sm:order-2 w-full sm:w-auto">
            {config.reportTitle}
          </h1>

          {/* Left Date Block */}
          <div className="text-center shrink-0 leading-snug order-2 sm:order-3">
            <div className="text-[11px] sm:text-sm font-bold">{config.dateLabel}</div>
            <div className="text-xs sm:text-base font-extrabold tabular-nums">
              {toPersianDigits(headerDateText)}
            </div>
          </div>
        </header>

        {isDefaultOrder ? (
          <>
            {/* ROW 1: Right = 3 Green KPIs + 4 Discipline Segmented Rings | Left = S-Curve */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
              <div className="lg:col-span-6 flex flex-col gap-2.5">
                {renderTopKpiStrip()}
                <div className="flex-1">{renderWidgetById('disc_gauges')}</div>
              </div>
              <div className="lg:col-span-6">{renderWidgetById('scurve')}</div>
            </div>

            {/* ROW 2: Right = Executed Volume Bar Chart | Left = Daily Variance Bar Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
              <div className="lg:col-span-6">{renderWidgetById('disc_volume')}</div>
              <div className="lg:col-span-6">{renderWidgetById('daily_variance')}</div>
            </div>

            {/* ROW 3: Right = Key Activities Table | Center = Daily Risks Donut | Left = Area Man-Hours */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
              <div className="lg:col-span-4">{renderWidgetById('key_activities')}</div>
              <div className="lg:col-span-4">{renderWidgetById('risks_donut')}</div>
              <div className="lg:col-span-4">{renderWidgetById('area_bars')}</div>
            </div>
          </>
        ) : (
          /* Dynamic Customizable Grid when user reorders or hides/swaps widgets */
          <div className="space-y-2.5">
            {renderTopKpiStrip()}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-stretch">
              {config.widgetOrder
                .filter((id) => config.visibleWidgets[id])
                .map((id) => {
                  const spanClass =
                    id === 'key_activities' || id === 'risks_donut' || id === 'area_bars'
                      ? 'lg:col-span-4'
                      : 'lg:col-span-6';
                  return (
                    <div key={id} className={spanClass}>
                      {renderWidgetById(id)}
                    </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* Slim Executive Document Attribution & Signature Footer */}
        <footer className="pt-1 border-t border-slate-300/80 flex items-center justify-between gap-2 text-[9px] text-slate-500">
          <span>مجتمع فولاد غدیر نی‌ریز (NGHSCO) · واحد برنامه‌ریزی و کنترل پروژه اورهال PERED</span>
          <span className="inline-flex items-center gap-1.5">
            <span dir="ltr" className="font-semibold text-slate-600">Masoud A.</span>
            <DigitalSignatureMark size={15} variant="light-bg" />
          </span>
        </footer>
      </article>
    </div>
  );
};
