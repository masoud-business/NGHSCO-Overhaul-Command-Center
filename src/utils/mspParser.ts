import * as XLSX from 'xlsx';
import type {
  ColumnMapping,
  Discipline,
  MspCanonicalField,
  MspImportPreview,
  OverhaulTask,
  PlantArea,
  TaskStatus,
} from '../types/overhaul';

export const MSP_EXPORT_MAP_FIELDS: {
  field: MspCanonicalField;
  labelFa: string;
  mspSourceField: string;
  required: boolean;
  example: string;
}[] = [
  { field: 'wbs', labelFa: 'کد ساختار شکست (WBS)', mspSourceField: 'WBS', required: false, example: '1.1.1' },
  { field: 'taskName', labelFa: 'نام فعالیت (Task Name)', mspSourceField: 'Name', required: true, example: 'رسوب‌زدایی کوره احیا' },
  { field: 'discipline', labelFa: 'گرایش تخصصی (Discipline)', mspSourceField: 'Text1 (Discipline)', required: true, example: 'Mechanical' },
  { field: 'area', labelFa: 'ناحیه کارخانه (Area)', mspSourceField: 'Text2 (Area)', required: true, example: 'Core' },
  { field: 'baselineWork', labelFa: 'نفر-ساعت مبنا (Baseline Work)', mspSourceField: 'Baseline Work', required: true, example: '3850 hrs' },
  { field: 'actualWork', labelFa: 'نفر-ساعت واقعی (Actual Work)', mspSourceField: 'Actual Work', required: false, example: '2180 hrs' },
  { field: 'percentComplete', labelFa: 'درصد پیشرفت (% Complete)', mspSourceField: '% Complete', required: true, example: '55%' },
  { field: 'start', labelFa: 'تاریخ شروع (Start)', mspSourceField: 'Start', required: false, example: '1405/10/02' },
  { field: 'finish', labelFa: 'تاریخ پایان (Finish)', mspSourceField: 'Finish', required: false, example: '1405/10/14' },
  { field: 'critical', labelFa: 'مسیر بحرانی (Critical)', mspSourceField: 'Critical', required: false, example: 'Yes / بله' },
  { field: 'resourceNames', labelFa: 'منابع و پیمانکار (Resource Names)', mspSourceField: 'Resource Names', required: false, example: 'پیمانکار فلزکاری' },
];

const HEADER_ALIASES: Record<MspCanonicalField, string[]> = {
  taskName: ['task name', 'name', 'task_name', 'activity', 'نام فعالیت', 'شرح فعالیت', 'عنوان', 'فعالیت'],
  wbs: ['wbs', 'wbs code', 'outline number', 'کد', 'کد wbs', 'ساختار شکست'],
  discipline: ['discipline', 'text1', 'گرایش', 'دیسیپلین', 'تخصص', 'واحد تخصصی'],
  area: ['area', 'plant area', 'text2', 'ناحیه', 'بخش', 'زون', 'محوطه'],
  baselineWork: ['baseline work', 'planned work', 'work', 'man-hours', 'manhours', 'نفر-ساعت برنامه', 'نفرساعت مبنا', 'کار مبنا', 'حجم کار'],
  actualWork: ['actual work', 'actual hours', 'نفر-ساعت واقعی', 'نفرساعت واقعی', 'کار واقعی'],
  percentComplete: ['% complete', 'percent complete', '% work complete', 'progress', 'درصد پیشرفت', 'پیشرفت واقعی', 'پیشرفت'],
  start: ['start', 'start date', 'baseline start', 'شروع', 'تاریخ شروع'],
  finish: ['finish', 'finish date', 'baseline finish', 'پایان', 'تاریخ پایان'],
  critical: ['critical', 'is critical', 'بحرانی', 'مسیر بحرانی'],
  resourceNames: ['resource names', 'resources', 'contractor', 'منابع', 'پیمانکار', 'مسئول'],
};

/**
 * Parse MSP ISO-8601 duration string like "PT120H30M0S" or numeric strings like "1,450 hrs".
 */
export function parseWorkHours(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, Math.round(raw));
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;

  // ISO-8601 duration from MS Project XML (e.g., PT240H30M0S)
  const isoMatch = str.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (isoMatch) {
    const h = parseFloat(isoMatch[1] || '0');
    const m = parseFloat(isoMatch[2] || '0');
    return Math.max(0, Math.round(h + m / 60));
  }

  // Convert Persian/Arabic digits to Latin
  const normalized = toLatinDigits(str).replace(/,/g, '');
  const numMatch = normalized.match(/-?\d+(?:\.\d+)?/);
  if (!numMatch) return 0;
  return Math.max(0, Math.round(parseFloat(numMatch[0])));
}

export function parsePercent(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // SheetJS may store 0.65 for 65% formatted cells
    const val = raw > 0 && raw <= 1 ? raw * 100 : raw;
    return Math.max(0, Math.min(100, Math.round(val * 10) / 10));
  }
  const str = toLatinDigits(String(raw ?? '').trim()).replace(/%|٪/g, '').replace(/,/g, '');
  const val = parseFloat(str);
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100, Math.round(val * 10) / 10));
}

export function parseCriticalFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  const s = String(raw ?? '').trim().toLowerCase();
  return ['yes', 'true', '1', 'y', 'بله', 'بحرانی', 'آری'].includes(s);
}

export function normalizeDiscipline(raw: unknown): Discipline {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('elec') || s.includes('برق')) return 'Electrical';
  if (s.includes('inst') || s.includes('ابزار') || s.includes('دقیق')) return 'Instrumentation';
  if (s.includes('refr') || s.includes('نسوز') || s.includes('عایق')) return 'Refractory';
  return 'Mechanical';
}

export function normalizeArea(raw: unknown): PlantArea {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('mhu') || s.includes('انتقال') || s.includes('نوار') || s.includes('مواد')) return 'MHU';
  if (s.includes('util') || s.includes('wtp') || s.includes('جانبی') || s.includes('تصفیه') || s.includes('یوتیلیتی')) return 'Utility';
  return 'Core';
}

export function toLatinDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

export function suggestColumnMapping(headers: string[]): ColumnMapping {
  const result: ColumnMapping = {
    taskName: '',
    wbs: '',
    discipline: '',
    area: '',
    baselineWork: '',
    actualWork: '',
    percentComplete: '',
    start: '',
    finish: '',
    critical: '',
    resourceNames: '',
  };

  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    clean: h.trim().toLowerCase().replace(/[_-]+/g, ' '),
  }));

  for (const field of Object.keys(HEADER_ALIASES) as MspCanonicalField[]) {
    const aliases = HEADER_ALIASES[field];
    // Exact match first
    const exact = normalizedHeaders.find((h) => aliases.includes(h.clean));
    if (exact) {
      result[field] = exact.raw;
      continue;
    }
    // Partial match second
    const partial = normalizedHeaders.find((h) =>
      aliases.some((alias) => h.clean.includes(alias) || alias.includes(h.clean))
    );
    if (partial) {
      result[field] = partial.raw;
    }
  }

  return result;
}

/**
 * Parse MS Project XML string into raw row records.
 */
export function parseMspXmlText(xmlText: string, fileName: string): MspImportPreview {
  const headers = [
    'WBS',
    'Task Name',
    'Discipline',
    'Area',
    'Baseline Work',
    'Actual Work',
    '% Complete',
    'Start',
    'Finish',
    'Critical',
    'Resource Names',
  ];

  // Lightweight cross-environment XML task extraction (works in browser DOMParser & Node tests)
  const taskBlocks = xmlText.match(/<Task\b[^>]*>[\s\S]*?<\/Task>/gi) ?? [];
  const rawRows: Record<string, unknown>[] = [];

  const getTag = (block: string, tag: string): string => {
    const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
    return match ? match[1].trim() : '';
  };

  for (const block of taskBlocks) {
    const summary = getTag(block, 'Summary');
    const name = getTag(block, 'Name');
    const uid = getTag(block, 'UID');
    if (!name || uid === '0' || summary === '1') continue;

    const wbs = getTag(block, 'WBS') || getTag(block, 'OutlineNumber') || '';
    const work = getTag(block, 'BaselineWork') || getTag(block, 'Work');
    const actualWork = getTag(block, 'ActualWork');
    const pct = getTag(block, 'PercentComplete') || getTag(block, 'PercentWorkComplete') || '0';
    const start = getTag(block, 'Start').slice(0, 10);
    const finish = getTag(block, 'Finish').slice(0, 10);
    const critical = getTag(block, 'Critical') === '1' ? 'Yes' : 'No';
    const notes = getTag(block, 'Notes');

    // Attempt to read Discipline/Area from ExtendedAttribute or infer from Name/Notes
    const extValues = Array.from(block.matchAll(/<Value>([^<]+)<\/Value>/gi)).map((m) => m[1]);
    const discipline =
      extValues.find((v) => /mech|elec|inst|refr|مکانیک|برق|ابزار|نسوز/i.test(v)) ??
      inferDisciplineFromText(`${name} ${notes}`);
    const area =
      extValues.find((v) => /core|mhu|util|کوره|انتقال|جانبی/i.test(v)) ??
      inferAreaFromText(`${name} ${notes}`);

    rawRows.push({
      WBS: wbs,
      'Task Name': name,
      Discipline: discipline,
      Area: area,
      'Baseline Work': parseWorkHours(work),
      'Actual Work': parseWorkHours(actualWork),
      '% Complete': parsePercent(pct),
      Start: start,
      Finish: finish,
      Critical: critical,
      'Resource Names': notes || 'واردشده از MSP XML',
    });
  }

  return {
    fileName,
    fileType: 'xml',
    headers,
    rawRows,
    suggestedMapping: suggestColumnMapping(headers),
  };
}

function inferDisciplineFromText(text: string): Discipline {
  const s = text.toLowerCase();
  if (/برق|الکترو|سوئیچ|ترانس|کابل|elec|motor|mcc|vfd/.test(s)) return 'Electrical';
  if (/ابزار|کالیبر|ترموکوپل|ترانسمیتر|کنترل|ولو|inst|sensor|analyzer/.test(s)) return 'Instrumentation';
  if (/نسوز|آجر|گانینگ|عایق|refr|lining|castable/.test(s)) return 'Refractory';
  return 'Mechanical';
}

function inferAreaFromText(text: string): PlantArea {
  const s = text.toLowerCase();
  if (/نوار|اسپلایس|سرند|استاکر|ریکلایمر|گندله|شوت|mhu|conveyor|screen/.test(s)) return 'MHU';
  if (/تصفیه|کلاریفایر|برج خنک|بویلر|بخار|هوای ابزار|wtp|util|diesel|ups/.test(s)) return 'Utility';
  return 'Core';
}

/**
 * Parse a File uploaded from browser (supports .xlsx, .xls, .csv, .xml).
 */
export async function parseUploadedMspFile(file: File): Promise<MspImportPreview> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'xml') {
    const text = await file.text();
    const preview = parseMspXmlText(text, file.name);
    if (preview.rawRows.length === 0) {
      throw new Error('هیچ فعالیت معتبری در فایل MS Project XML یافت نشد.');
    }
    return preview;
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', codepage: 65001 });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('فایل انتخاب‌شده فاقد شیت معتبر است.');
  }
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('فایل ورودی خالی است و هیچ ردیف داده‌ای ندارد.');
  }
  const headers = Object.keys(rawRows[0]);
  return {
    fileName: file.name,
    fileType: ext === 'csv' ? 'csv' : 'xlsx',
    headers,
    rawRows,
    suggestedMapping: suggestColumnMapping(headers),
  };
}

/**
 * Parse CSV text directly (used both for built-in sample sync test and unit tests).
 */
export function parseCsvText(csvText: string, fileName: string): MspImportPreview {
  const workbook = XLSX.read(csvText, { type: 'string' });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  return {
    fileName,
    fileType: 'csv',
    headers,
    rawRows,
    suggestedMapping: suggestColumnMapping(headers),
  };
}

/**
 * Convert mapped raw rows into validated OverhaulTask[], optionally preserving existing manual overrides by WBS/Task Name.
 */
export function convertMappedRowsToTasks(
  rawRows: Record<string, unknown>[],
  mapping: ColumnMapping,
  existingTasks: OverhaulTask[] = [],
  preserveManualOverrides = true
): OverhaulTask[] {
  const existingByWbs = new Map(existingTasks.map((t) => [t.wbs.trim(), t]));
  const tasks: OverhaulTask[] = [];

  rawRows.forEach((row, index) => {
    const taskName = String(mapping.taskName ? row[mapping.taskName] ?? '' : '').trim();
    if (!taskName) return;

    const wbs = String(mapping.wbs ? row[mapping.wbs] ?? '' : '').trim() || `1.${index + 1}`;
    const rawDisc = mapping.discipline ? row[mapping.discipline] : '';
    const rawArea = mapping.area ? row[mapping.area] : '';
    const discipline = rawDisc ? normalizeDiscipline(rawDisc) : inferDisciplineFromText(taskName);
    const area = rawArea ? normalizeArea(rawArea) : inferAreaFromText(taskName);

    const baselineWork = Math.max(
      10,
      parseWorkHours(mapping.baselineWork ? row[mapping.baselineWork] : 0) || 400
    );
    const percentComplete = parsePercent(
      mapping.percentComplete ? row[mapping.percentComplete] : 0
    );
    const parsedActualWork = parseWorkHours(mapping.actualWork ? row[mapping.actualWork] : 0);
    const actualWork =
      parsedActualWork > 0 ? parsedActualWork : Math.round((baselineWork * percentComplete) / 100);

    const startDateStr = String(mapping.start ? row[mapping.start] ?? '' : '').trim() || '1405/10/01';
    const finishDateStr = String(mapping.finish ? row[mapping.finish] ?? '' : '').trim() || '1405/10/15';
    const critical = parseCriticalFlag(mapping.critical ? row[mapping.critical] : false);
    const resourceNames =
      String(mapping.resourceNames ? row[mapping.resourceNames] ?? '' : '').trim() || 'تخصیص‌یافته در MSP';

    const existing = existingByWbs.get(wbs);
    const startDay = existing?.startDay ?? extractDayFromJalali(startDateStr, 1);
    const finishDay = existing?.finishDay ?? Math.max(startDay + 1, extractDayFromJalali(finishDateStr, 14));
    const plannedPercentAtDay10 =
      existing?.plannedPercentAtDay10 ?? estimatePlannedPctAtDay10(startDay, finishDay);

    const mspOriginal = {
      taskName,
      wbs,
      discipline,
      area,
      baselineWork,
      actualWork,
      percentComplete,
      plannedPercentAtDay10,
      startDay,
      finishDay,
      critical,
      resourceNames,
    };

    // If preserveManualOverrides is enabled and existing row had manual edits, keep overridden values while updating mspOriginal
    if (preserveManualOverrides && existing?.isManualOverride) {
      tasks.push({
        ...existing,
        mspOriginal,
      });
      return;
    }

    const status: TaskStatus = deriveTaskStatus(percentComplete, plannedPercentAtDay10, critical);

    tasks.push({
      id: existing?.id ?? `MSP-${index + 101}`,
      wbs,
      taskName,
      discipline,
      area,
      baselineWork,
      actualWork,
      percentComplete,
      plannedPercentAtDay10,
      startDay,
      finishDay,
      startDateStr,
      finishDateStr,
      critical,
      status,
      responsible: existing?.responsible ?? 'سرپرست اجرایی واحد',
      resourceNames,
      delayReason: existing?.delayReason ?? (status === 'delayed' ? 'نیازمند ثبت دلیل انحراف از سایت' : '—'),
      correctiveAction: existing?.correctiveAction ?? 'پایش روزانه در جلسه هماهنگی اورهال',
      isManualOverride: false,
      overriddenFields: [],
      mspOriginal,
    });
  });

  return tasks;
}

export function deriveTaskStatus(
  actualPct: number,
  plannedPct: number,
  critical: boolean
): TaskStatus {
  if (actualPct >= 100) return 'completed';
  const variance = actualPct - plannedPct;
  if (variance <= -8 || (critical && variance <= -5)) return 'delayed';
  if (variance <= -3) return 'attention';
  return 'on_track';
}

function extractDayFromJalali(dateStr: string, fallback: number): number {
  const norm = toLatinDigits(dateStr);
  const parts = norm.split(/[/-]/);
  const last = parseInt(parts[parts.length - 1] ?? '', 10);
  if (Number.isFinite(last) && last >= 1 && last <= 18) return last;
  return fallback;
}

function estimatePlannedPctAtDay10(startDay: number, finishDay: number): number {
  if (10 < startDay) return 0;
  if (10 >= finishDay) return 100;
  return Math.round(((10 - startDay + 1) / Math.max(1, finishDay - startDay + 1)) * 100);
}

/**
 * Generates a realistic updated MS Project CSV payload (simulating a fresh Day 10 evening MSP export)
 * so users can test the real Column Mapping Wizard immediately without needing an external file.
 */
export function buildSampleMspCsvString(tasks: OverhaulTask[]): string {
  const header = [
    'WBS',
    'Task Name',
    'Discipline',
    'Area',
    'Baseline Work',
    'Actual Work',
    '% Complete',
    'Start',
    'Finish',
    'Critical',
    'Resource Names',
  ];

  const rows = tasks.map((t, i) => {
    // Simulate a slight real-world update (+2% on key core activities)
    const boostedPct = Math.min(100, t.percentComplete + (i % 4 === 0 ? 3 : 0));
    const boostedHours = Math.round((t.baselineWork * boostedPct) / 100);
    return [
      t.wbs,
      `"${t.taskName.replace(/"/g, '""')}"`,
      t.discipline,
      t.area,
      `${t.baselineWork} hrs`,
      `${boostedHours} hrs`,
      `${boostedPct}%`,
      t.startDateStr,
      t.finishDateStr,
      t.critical ? 'Yes' : 'No',
      `"${t.resourceNames.replace(/"/g, '""')}"`,
    ].join(',');
  });

  return '\uFEFF' + [header.join(','), ...rows].join('\n');
}
