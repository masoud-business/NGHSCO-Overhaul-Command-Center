import type {
  DataSheetSnapshot,
  DimensionMetric,
  ParetoItem,
  SCurvePoint,
} from './analytics';
import { DISCIPLINE_LABELS, formatShortJalaliTick } from './format';

export interface ExcelDashboardChartImages {
  sCurveBase64: string;
  disciplineDonutsBase64: string;
  areaSharePieBase64: string;
  varianceParetoBase64: string;
}

function createHiDpiCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} | null {
  if (typeof document === 'undefined') return null;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);

  // Clean executive card frame
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);

  return { canvas, ctx };
}

function drawTitleBar(
  ctx: CanvasRenderingContext2D,
  width: number,
  title: string,
  subtitle: string
) {
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, width, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12.5px Tahoma, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, width - 12, 13);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '10px Tahoma, sans-serif';
  ctx.fillText(subtitle, width - 12, 26);
}

/**
 * Chart 1: Executive S-Curve (Baseline, Revised, Actual, Forecast) + Daily Burn Bars
 */
function renderSCurvePng(sCurve: SCurvePoint[]): string {
  const W = 580;
  const H = 265;
  const created = createHiDpiCanvas(W, H);
  if (!created) return '';
  const { canvas, ctx } = created;

  drawTitleBar(
    ctx,
    W,
    'منحنی پیشرفت تجمعی (S-Curve) و نرخ پیشرفت روزانه',
    'Baseline Plan · Actual Progress · Completion Path · Daily Burn'
  );

  const padL = 42;
  const padR = 20;
  const padT = 56;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const count = Math.max(2, sCurve.length);

  const xOf = (idx: number) => padL + (idx / (count - 1)) * plotW;
  const yOf = (pct: number) =>
    padT + plotH - (Math.max(0, Math.min(100, pct)) / 100) * plotH;

  // Legend row
  const legends = [
    { label: 'برنامه مبنا', color: '#475569' },
    { label: 'واقعی', color: '#059669' },
    { label: 'مسیر تکمیل', color: '#DC2626' },
    { label: 'عملکرد روزانه', color: '#93C5FD' },
  ];
  let lx = W - 14;
  ctx.font = '10px Tahoma, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  legends.forEach((lg) => {
    ctx.fillStyle = lg.color;
    ctx.fillRect(lx - 10, 41, 10, 6);
    ctx.fillStyle = '#334155';
    ctx.fillText(lg.label, lx - 14, 44);
    lx -= 92;
  });

  // Grid lines & Y-axis ticks
  [0, 25, 50, 75, 100].forEach((pct) => {
    const y = yOf(pct);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '9.5px Tahoma, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, padL - 6, y);
  });

  // Daily bars
  const barW = Math.max(6, Math.min(14, plotW / count - 4));
  sCurve.forEach((pt, i) => {
    if (pt.dailyActualPct !== null) {
      const scaled = Math.min(100, pt.dailyActualPct * 6);
      const y = yOf(scaled);
      ctx.fillStyle = 'rgba(147, 197, 253, 0.72)';
      ctx.fillRect(xOf(i) - barW / 2, y, barW, yOf(0) - y);
    }
  });

  const drawPolyline = (
    values: Array<number | null>,
    color: string,
    lineWidth: number,
    dash: number[] = []
  ) => {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    values.forEach((v, i) => {
      if (v === null) return;
      const x = xOf(i);
      const y = yOf(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
    ctx.restore();
  };

  drawPolyline(sCurve.map((p) => p.baselinePct), '#475569', 2);
  drawPolyline(sCurve.map((p) => p.revisedPct), '#D97706', 1.6, [4, 3]);
  drawPolyline(sCurve.map((p) => p.actualPct), '#059669', 2.8);
  drawPolyline(sCurve.map((p) => p.forecastPct), '#DC2626', 2.2, [6, 3]);

  // Dots on actual line
  sCurve.forEach((p, i) => {
    if (p.actualPct !== null) {
      ctx.fillStyle = '#059669';
      ctx.beginPath();
      ctx.arc(xOf(i), yOf(p.actualPct), 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // X-axis Jalali date ticks
  ctx.fillStyle = '#475569';
  ctx.font = '9px Tahoma, sans-serif';
  ctx.textAlign = 'center';
  sCurve.forEach((p, i) => {
    if (count <= 12 || i % 2 === 0 || i === count - 1) {
      ctx.fillText(formatShortJalaliTick(p.dateJalali, p.day), xOf(i), H - 14);
    }
  });

  return canvas.toDataURL('image/png');
}

/**
 * Chart 2: 4 Discipline Progress Donuts (Mechanical, Electrical, Instrumentation, Refractory)
 */
function renderDisciplineDonutsPng(
  dsSnap: DataSheetSnapshot,
  discMetrics: DimensionMetric[]
): string {
  const W = 580;
  const H = 265;
  const created = createHiDpiCanvas(W, H);
  if (!created) return '';
  const { canvas, ctx } = created;

  drawTitleBar(
    ctx,
    W,
    'پیشرفت فیزیکی ۴ گرایش تخصصی (نمودار دونات مقایسه‌ای)',
    'Mechanical · Electrical · Instrumentation · Refractory (Actual vs Plan)'
  );

  const items =
    dsSnap.disciplineDonuts.length > 0
      ? dsSnap.disciplineDonuts.map((d) => ({
          label: d.label,
          actualPct: d.actualPct,
          planPct: d.planPct,
          actualHrs: d.actualHrs,
          color: d.color,
        }))
      : discMetrics.map((d) => ({
          label: DISCIPLINE_LABELS[d.key as keyof typeof DISCIPLINE_LABELS] ?? d.key,
          actualPct: d.actualPct,
          planPct: d.plannedPct,
          actualHrs: d.actualHours,
          color: '#2563EB',
        }));

  const cellW = W / Math.max(1, items.length);
  const centerY = 132;
  const radius = 44;

  items.forEach((item, idx) => {
    const cx = cellW * idx + cellW / 2;

    // Background track ring
    ctx.beginPath();
    ctx.arc(cx, centerY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 11;
    ctx.stroke();

    // Actual progress arc
    const startAngle = -Math.PI / 2;
    const endAngle =
      startAngle + (Math.max(0, Math.min(100, item.actualPct)) / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, centerY, radius, startAngle, endAngle);
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Center percentage
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 17px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${Math.round(item.actualPct)}%`, cx, centerY - 4);

    ctx.fillStyle = '#64748B';
    ctx.font = '9.5px Tahoma, sans-serif';
    ctx.fillText(`برنامه ${Math.round(item.planPct)}%`, cx, centerY + 13);

    // Label below
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 11.5px Tahoma, sans-serif';
    ctx.fillText(item.label, cx, centerY + radius + 24);

    ctx.fillStyle = '#475569';
    ctx.font = '10px Tahoma, sans-serif';
    ctx.fillText(`${Math.round(item.actualHrs).toLocaleString('en-US')} hrs`, cx, centerY + radius + 42);
  });

  // Footer note
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(12, H - 28, W - 24, 18);
  ctx.fillStyle = '#475569';
  ctx.font = '9.5px Tahoma, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    `جمع کل نفر-ساعت واقعی ثبت‌شده: ${Math.round(dsSnap.overhaulActualHrs).toLocaleString('en-US')} از ${Math.round(dsSnap.totalBaselinePlanHrs).toLocaleString('en-US')} نفر-ساعت (${dsSnap.overhaulActualPct.toFixed(1)}%)`,
    W / 2,
    H - 19
  );

  return canvas.toDataURL('image/png');
}

/**
 * Chart 3: Dual Pie Charts — Plant Area Share (Core/MHU/Utility) & Discipline Share
 */
function renderAreaSharePiePng(dsSnap: DataSheetSnapshot): string {
  const W = 580;
  const H = 265;
  const created = createHiDpiCanvas(W, H);
  if (!created) return '';
  const { canvas, ctx } = created;

  drawTitleBar(
    ctx,
    W,
    'سهم وزنی نواحی کارخانه و گرایش‌های تخصصی (Pie / Donut)',
    'Plant Areas (Core / MHU / Utility) & Discipline Man-Hours Share'
  );

  const drawPieBlock = (
    slices: Array<{
      label: string;
      sharePct: number;
      baselineSharePct: number;
      actualHrs: number;
      baselineTotalHrs: number;
      color: string;
    }>,
    cx: number,
    cy: number,
    r: number,
    heading: string,
    legendX: number
  ) => {
    const hasActuals = slices.some((s) => s.actualHrs > 0);
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 11px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(hasActuals ? heading : `${heading} (مبنا)`, cx, 52);

    let angle = -Math.PI / 2;
    slices.forEach((s) => {
      const pct = hasActuals ? s.sharePct : s.baselineSharePct;
      const sweep = (Math.max(0, pct) / 100) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, angle, angle + sweep);
      ctx.closePath();
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      angle += sweep;
    });

    // Inner donut cutout
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Legend list
    let ly = 86;
    ctx.textAlign = 'right';
    ctx.font = '10px Tahoma, sans-serif';
    slices.forEach((s) => {
      const pct = hasActuals ? s.sharePct : s.baselineSharePct;
      const hrs = hasActuals ? s.actualHrs : s.baselineTotalHrs;
      ctx.fillStyle = s.color;
      ctx.fillRect(legendX - 10, ly - 5, 9, 9);
      ctx.fillStyle = '#0F172A';
      ctx.fillText(`${s.label}: ${pct.toFixed(0)}%`, legendX - 14, ly);
      ctx.fillStyle = '#64748B';
      ctx.font = '9px Tahoma, sans-serif';
      ctx.fillText(`${Math.round(hrs).toLocaleString('en-US')} h`, legendX - 14, ly + 13);
      ctx.font = '10px Tahoma, sans-serif';
      ly += 36;
    });
  };

  drawPieBlock(dsSnap.areaPie, 108, 152, 62, 'سهم ۳ ناحیه (Core/MHU/Utility)', 276);

  // Subtle vertical divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.moveTo(W / 2, 48);
  ctx.lineTo(W / 2, H - 16);
  ctx.stroke();

  drawPieBlock(dsSnap.disciplinePie, 396, 152, 62, 'سهم ۴ گرایش تخصصی', 566);

  return canvas.toDataURL('image/png');
}

/**
 * Chart 4: Top Pareto Delay Causes & Cumulative 80/20 Line
 */
function renderVarianceParetoPng(pareto: ParetoItem[]): string {
  const W = 580;
  const H = 265;
  const created = createHiDpiCanvas(W, H);
  if (!created) return '';
  const { canvas, ctx } = created;

  drawTitleBar(
    ctx,
    W,
    'نمودار پارتو علل اصلی تاخیر و ساعات توقف (قانون ۸۰/۲۰)',
    'Top Delay Impact Hours & Cumulative Pareto % Curve'
  );

  const top = pareto.slice(0, 6);
  if (top.length === 0) {
    ctx.fillStyle = '#64748B';
    ctx.font = '12px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('هیچ مورد تاخیری ثبت نشده است', W / 2, H / 2);
    return canvas.toDataURL('image/png');
  }

  const padL = 44;
  const padR = 42;
  const padT = 56;
  const padB = 56;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxHrs = Math.max(100, ...top.map((t) => t.impactHours));
  const stepW = plotW / top.length;
  const barW = Math.min(44, stepW * 0.56);

  // Horizontal grid lines
  [0, 0.25, 0.5, 0.75, 1].forEach((ratio) => {
    const y = padT + plotH * (1 - ratio);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();

    ctx.fillStyle = '#64748B';
    ctx.font = '9px Tahoma, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(maxHrs * ratio)}`, padL - 5, y);

    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(ratio * 100)}%`, W - padR + 5, y);
  });

  // Bars
  top.forEach((item, i) => {
    const cx = padL + stepW * i + stepW / 2;
    const h = (item.impactHours / maxHrs) * plotH;
    const y = padT + plotH - h;
    ctx.fillStyle = i < 2 ? '#E11D48' : '#2563EB';
    ctx.fillRect(cx - barW / 2, y, barW, h);

    // Value above bar
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 9.5px Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${item.impactHours}h`, cx, y - 6);

    // Truncated label below
    ctx.fillStyle = '#334155';
    ctx.font = '8.5px Tahoma, sans-serif';
    const shortLbl = item.category.length > 14 ? `${item.category.slice(0, 13)}…` : item.category;
    ctx.fillText(shortLbl, cx, H - 30);
    ctx.fillStyle = '#64748B';
    ctx.fillText(`${item.sharePct.toFixed(0)}%`, cx, H - 16);
  });

  // 80% threshold dashed line
  const y80 = padT + plotH * 0.2;
  ctx.save();
  ctx.strokeStyle = '#F59E0B';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(padL, y80);
  ctx.lineTo(W - padR, y80);
  ctx.stroke();
  ctx.restore();

  // Cumulative line
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  top.forEach((item, i) => {
    const cx = padL + stepW * i + stepW / 2;
    const y = padT + plotH * (1 - Math.min(100, item.cumulativePct) / 100);
    if (i === 0) ctx.moveTo(cx, y);
    else ctx.lineTo(cx, y);
  });
  ctx.stroke();

  top.forEach((item, i) => {
    const cx = padL + stepW * i + stepW / 2;
    const y = padT + plotH * (1 - Math.min(100, item.cumulativePct) / 100);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  return canvas.toDataURL('image/png');
}

export function renderExcelDashboardCharts(
  sCurve: SCurvePoint[],
  dsSnap: DataSheetSnapshot,
  discMetrics: DimensionMetric[],
  pareto: ParetoItem[]
): ExcelDashboardChartImages | null {
  if (typeof document === 'undefined') return null;
  const sCurveBase64 = renderSCurvePng(sCurve);
  const disciplineDonutsBase64 = renderDisciplineDonutsPng(dsSnap, discMetrics);
  const areaSharePieBase64 = renderAreaSharePiePng(dsSnap);
  const varianceParetoBase64 = renderVarianceParetoPng(pareto);
  if (!sCurveBase64) return null;
  return {
    sCurveBase64,
    disciplineDonutsBase64,
    areaSharePieBase64,
    varianceParetoBase64,
  };
}
