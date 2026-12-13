import * as XLSX from 'xlsx';
import type {
  ContractorAttendance,
  DailyManpowerLog,
  Discipline,
} from '../types/overhaul';
import { toLatinDigits } from './mspParser';

function inferDisciplineFromRow(name: string, activity: string): Discipline | 'General' {
  const s = `${name} ${activity}`.toLowerCase();
  if (/برق|سوئیچگیر|ترانس|توزیع برق|elec/i.test(s)) return 'Electrical';
  if (/ابزاردقیق|ابزار دقیق|کالیبر|inst/i.test(s)) return 'Instrumentation';
  if (/نسوز|کلاریفایر|refr/i.test(s)) return 'Refractory';
  if (
    /مکانیک|فلز|پایپینگ|ولو|داربست|اسپلایس|جرثقیل|کمپرسور|برج خنک|فیلتر|لجن|سیالات/i.test(s)
  ) {
    return 'Mechanical';
  }
  return 'General';
}

function inferTypeFromRow(name: string, activity: string): 'contractor' | 'internal' {
  const s = `${name} ${activity}`;
  if (
    /پیمانکار|تامین آتیه|پرهام|کیان ساطع|برساد|آفاق پویش|توربین صنعت|ریشهر|پاسارگاد|زلال آب|رستوران|هدایتیان|جوان|لیانی/i.test(
      s
    )
  ) {
    return 'contractor';
  }
  return 'internal';
}

function normalizeJalaliCell(raw: unknown): string | null {
  const clean = toLatinDigits(String(raw ?? '')).trim();
  const m = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return null;
  return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
}

export interface ParsedManpowerCsvResult {
  contractors: ContractorAttendance[];
  logs: DailyManpowerLog[];
  populatedDates: Array<{ dateJalali: string; totalHeadcount: number }>;
}

/**
 * Parses the NGHSCO daily contractor & unit attendance CSV ("آمار پیمانکاران جهت دریافت میان وعده")
 * into ContractorAttendance[] and DailyManpowerLog[] aligned with project start date.
 */
export function parseContractorAttendanceCsv(
  csvOrBuffer: string | ArrayBuffer,
  projectDates: Array<{ day: number; dateJalali: string }>
): ParsedManpowerCsvResult {
  const wb =
    typeof csvOrBuffer === 'string'
      ? XLSX.read(csvOrBuffer, { type: 'string' })
      : XLSX.read(csvOrBuffer, { type: 'array', codepage: 65001 });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) {
    throw new Error('فایل CSV آمار نیروی انسانی فاقد شیت معتبر است.');
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
  if (rows.length < 3) {
    throw new Error('ساختار فایل CSV آمار پیمانکاران کامل نیست.');
  }

  // Locate header row containing date columns
  let headerRowIdx = rows.findIndex((r) =>
    r.some((cell) => normalizeJalaliCell(cell) !== null)
  );
  if (headerRowIdx < 0) headerRowIdx = 1;
  const headerRow = rows[headerRowIdx] ?? [];

  // Map unique date column indices (skip duplicate date headers like duplicate 1405/10/04)
  const dateCols: Array<{ colIdx: number; dateJalali: string }> = [];
  const seenDates = new Set<string>();
  headerRow.forEach((cell, colIdx) => {
    const jDate = normalizeJalaliCell(cell);
    if (jDate && !seenDates.has(jDate)) {
      seenDates.add(jDate);
      dateCols.push({ colIdx, dateJalali: jDate });
    }
  });

  if (dateCols.length === 0) {
    throw new Error('ستون‌های تاریخ شمسی (مانند 1405/09/18) در فایل CSV یافت نشد.');
  }

  const rawItems: Array<{
    contractorId: string;
    name: string;
    receiverName: string;
    activityDescription: string;
    type: 'contractor' | 'internal';
    discipline: Discipline | 'General';
    countsByDate: Record<string, number>;
  }> = [];

  const nameSeenCount = new Map<string, number>();

  for (let rIdx = headerRowIdx + 1; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx] ?? [];
    const rowIdxCell = toLatinDigits(String(row[0] ?? '')).trim();
    const rawName = String(row[2] ?? '').trim();
    if (!/^\d+$/.test(rowIdxCell) || !rawName) continue;

    const receiverName = String(row[1] ?? '').trim();
    const activityDescription = String(row[3] ?? '').trim();

    const cleanBaseName = rawName.replace(/\s+/g, ' ').trim();
    const prevCount = nameSeenCount.get(cleanBaseName) ?? 0;
    nameSeenCount.set(cleanBaseName, prevCount + 1);

    const countsByDate: Record<string, number> = {};
    for (const dc of dateCols) {
      const valStr = toLatinDigits(String(row[dc.colIdx] ?? '')).replace(/,/g, '').trim();
      if (valStr !== '') {
        const num = Math.max(0, Math.round(Number(valStr) || 0));
        countsByDate[dc.dateJalali] = num;
      }
    }

    rawItems.push({
      contractorId: `MP-${String(rowIdxCell).padStart(2, '0')}`,
      name: cleanBaseName,
      receiverName,
      activityDescription,
      type: inferTypeFromRow(cleanBaseName, activityDescription),
      discipline: inferDisciplineFromRow(cleanBaseName, activityDescription),
      countsByDate,
    });
  }

  // Disambiguate duplicate contractor names (e.g. تامین آتیه تلاشگران غدیر نی ریز)
  const resolvedItems = rawItems.map((item) => {
    const totalWithSameName = nameSeenCount.get(item.name) ?? 1;
    if (totalWithSameName > 1 && item.activityDescription) {
      const shortAct =
        item.activityDescription.length > 26
          ? `${item.activityDescription.slice(0, 24)}…`
          : item.activityDescription;
      return { ...item, name: `${item.name} (${shortAct})` };
    }
    return item;
  });

  if (resolvedItems.length === 0) {
    throw new Error('هیچ ردیف پیمانکار یا واحد سازمانی معتبری در فایل CSV یافت نشد.');
  }

  // Determine which dates have actual numeric values recorded
  const populatedDates = dateCols
    .map((dc) => {
      let hasAnyCell = false;
      let totalHeadcount = 0;
      for (const item of resolvedItems) {
        if (item.countsByDate[dc.dateJalali] !== undefined) {
          hasAnyCell = true;
          totalHeadcount += item.countsByDate[dc.dateJalali];
        }
      }
      return { dateJalali: dc.dateJalali, hasAnyCell, totalHeadcount };
    })
    .filter((d) => d.hasAnyCell && (d.totalHeadcount > 0 || projectDates.some((pd) => pd.dateJalali === d.dateJalali)))
    .map(({ dateJalali, totalHeadcount }) => ({ dateJalali, totalHeadcount }));

  // Build DailyManpowerLog for project timeline dates that match populated CSV dates
  const populatedSet = new Set(populatedDates.map((d) => d.dateJalali));
  const targetDates = projectDates.filter((pd) => populatedSet.has(pd.dateJalali));
  const effectiveDates =
    targetDates.length > 0
      ? targetDates
      : populatedDates.map((d, idx) => ({ day: idx + 1, dateJalali: d.dateJalali }));

  const logs: DailyManpowerLog[] = effectiveDates.map((d) => ({
    day: d.day,
    dateJalali: d.dateJalali,
    entries: resolvedItems.map((item) => {
      const headcount = item.countsByDate[d.dateJalali] ?? 0;
      const maxObserved = Math.max(
        headcount,
        ...Object.values(item.countsByDate).map((v) => v || 0)
      );
      return {
        contractorId: item.contractorId,
        name: item.name,
        type: item.type,
        discipline: item.discipline,
        plannedHeadcount: maxObserved,
        actualHeadcount: headcount,
        loggedManHours: 0,
        receiverName: item.receiverName,
        activityDescription: item.activityDescription,
      };
    }),
  }));

  const contractors: ContractorAttendance[] = resolvedItems.map((item) => {
    const maxObserved = Math.max(0, ...Object.values(item.countsByDate));
    return {
      contractorId: item.contractorId,
      name: item.name,
      type: item.type,
      discipline: item.discipline,
      plannedHeadcount: maxObserved,
      actualHeadcount: 0,
      loggedManHours: 0,
      receiverName: item.receiverName,
      activityDescription: item.activityDescription,
    };
  });

  return { contractors, logs, populatedDates };
}
