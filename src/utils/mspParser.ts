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
import { gregorianIsoToJalali } from './weatherForecast';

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

export function parseWorkHoursExact(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.max(0, raw);
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const isoMatch = str.match(/^PT(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/i);
  if (isoMatch) {
    const h = parseFloat(isoMatch[1] || '0');
    const m = parseFloat(isoMatch[2] || '0');
    const s = parseFloat(isoMatch[3] || '0');
    return Math.max(0, h + m / 60 + s / 3600);
  }
  const normalized = toLatinDigits(str).replace(/,/g, '');
  const numMatch = normalized.match(/-?\d+(?:\.\d+)?/);
  return numMatch ? Math.max(0, parseFloat(numMatch[0])) : 0;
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

function padJalaliDate(raw: string): string {
  const clean = toLatinDigits(raw).trim();
  const m = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return clean;
  return `${m[1]}/${m[2].padStart(2, '0')}/${m[3].padStart(2, '0')}`;
}

function getDirectTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match ? match[1].trim() : '';
}

function parseIsoDayMs(isoStr: string): number | null {
  const datePart = isoStr.trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  const ms = Date.parse(`${datePart}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Parse MS Project XML string (including large 10+ MB MSP 2016/2021 exports)
 * into raw row records plus project-level metadata, resources, and completeness audit.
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

  // 1. Project-level header metadata (before <Tasks>)
  const tasksIdx = xmlText.search(/<Tasks>/i);
  const projectHeader = tasksIdx > 0 ? xmlText.slice(0, tasksIdx) : xmlText.slice(0, 8000);
  const projectTitle =
    getDirectTag(projectHeader, 'Title') && getDirectTag(projectHeader, 'Title') !== 'msproj11'
      ? getDirectTag(projectHeader, 'Title')
      : getDirectTag(projectHeader, 'Name').replace(/\.xml$/i, '') || undefined;

  const projectStartIso = getDirectTag(projectHeader, 'StartDate');
  const projectFinishIso = getDirectTag(projectHeader, 'FinishDate');
  const statusDateIso =
    getDirectTag(projectHeader, 'StatusDate') || getDirectTag(projectHeader, 'CurrentDate');
  const projectStartMs = parseIsoDayMs(projectStartIso);
  const projectFinishMs = parseIsoDayMs(projectFinishIso);
  const statusDateMs = parseIsoDayMs(statusDateIso);
  const minutesPerDayRaw = parseFloat(getDirectTag(projectHeader, 'MinutesPerDay'));
  const minutesPerDay = Number.isFinite(minutesPerDayRaw) && minutesPerDayRaw > 0 ? minutesPerDayRaw : 480;
  const computedDurationDays =
    projectStartMs !== null && projectFinishMs !== null && projectFinishMs >= projectStartMs
      ? Math.max(1, Math.min(60, Math.round((projectFinishMs - projectStartMs) / 86400000) + 1))
      : undefined;

  // 2. Dynamic ExtendedAttribute definitions (FieldID -> FieldName & Alias)
  const extDefSection =
    projectHeader.match(/<ExtendedAttributes>[\s\S]*?<\/ExtendedAttributes>/i)?.[0] ?? '';
  const fieldAliasMap = new Map<string, string>();
  const fieldNameMap = new Map<string, string>();
  for (const def of extDefSection.match(/<ExtendedAttribute>[\s\S]*?<\/ExtendedAttribute>/gi) ?? []) {
    const id = getDirectTag(def, 'FieldID');
    if (!id) continue;
    fieldAliasMap.set(id, getDirectTag(def, 'Alias').toLowerCase());
    fieldNameMap.set(id, getDirectTag(def, 'FieldName').toLowerCase());
  }

  // 3. Parse Resources (UID -> Name, Group, MaxUnits)
  const resMatch = xmlText.match(/<Resources>[\s\S]*?<\/Resources>/i);
  const resourceByUid = new Map<
    string,
    { name: string; group: string; maxUnits: number; totalWorkHours: number }
  >();
  if (resMatch) {
    for (const rBlock of resMatch[0].match(/<Resource\b[^>]*>[\s\S]*?<\/Resource>/gi) ?? []) {
      const uid = getDirectTag(rBlock, 'UID');
      const name = getDirectTag(rBlock, 'Name').replace(/\u202B|\u202C|\u200F/g, '').trim();
      if (!uid || uid === '0' || !name) continue;
      const group = getDirectTag(rBlock, 'Group').trim() || name;
      const maxUnits = parseFloat(getDirectTag(rBlock, 'MaxUnits')) || 1;
      resourceByUid.set(uid, { name, group, maxUnits, totalWorkHours: 0 });
    }
  }

  // 4. Parse Assignments (TaskUID -> Resource names) & Assignment TimephasedData (daily actual/plan)
  const assignMatch = xmlText.match(/<Assignments>[\s\S]*?<\/Assignments>/i);
  const taskResourcesMap = new Map<string, Set<string>>();
  const tpByIsoDate = new Map<string, { planHrs: number; actualHrs: number }>();
  const taskTp4Daily = new Map<string, Map<string, number>>();
  if (assignMatch) {
    for (const aBlock of assignMatch[0].match(/<Assignment\b[^>]*>[\s\S]*?<\/Assignment>/gi) ?? []) {
      const taskUid = getDirectTag(aBlock, 'TaskUID');
      const resUid = getDirectTag(aBlock, 'ResourceUID');
      const tpBlocks = aBlock.match(/<TimephasedData\b[^>]*>[\s\S]*?<\/TimephasedData>/gi) ?? [];
      for (const tp of tpBlocks) {
        const tpType = getDirectTag(tp, 'Type');
        if (tpType !== '2' && tpType !== '4') continue;
        const tpDateIso = getDirectTag(tp, 'Start').slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(tpDateIso)) continue;
        const hrs = parseWorkHoursExact(getDirectTag(tp, 'Value'));
        if (hrs <= 0) continue;
        const bucket = tpByIsoDate.get(tpDateIso) ?? { planHrs: 0, actualHrs: 0 };
        if (tpType === '2') bucket.actualHrs += hrs;
        else {
          bucket.planHrs += hrs;
          if (taskUid) {
            let tMap = taskTp4Daily.get(taskUid);
            if (!tMap) {
              tMap = new Map();
              taskTp4Daily.set(taskUid, tMap);
            }
            tMap.set(tpDateIso, (tMap.get(tpDateIso) ?? 0) + hrs);
          }
        }
        tpByIsoDate.set(tpDateIso, bucket);
      }

      if (!taskUid || !resUid || resUid === '-65535') continue;
      const res = resourceByUid.get(resUid);
      if (!res) continue;
      const withoutTimephased = aBlock.replace(/<TimephasedData>[\s\S]*?<\/TimephasedData>/gi, '');
      const assignHrs = parseWorkHours(getDirectTag(withoutTimephased, 'Work'));
      res.totalWorkHours += assignHrs;
      if (!taskResourcesMap.has(taskUid)) {
        taskResourcesMap.set(taskUid, new Set());
      }
      taskResourcesMap.get(taskUid)!.add(res.name);
    }
  }

  // 5. Parse Tasks section cleanly (avoiding nested <Baseline> collisions)
  const tasksSectionMatch = xmlText.match(/<Tasks>[\s\S]*?<\/Tasks>/i);
  const tasksScope = tasksSectionMatch ? tasksSectionMatch[0] : xmlText;
  const taskBlocks = tasksScope.match(/<Task\b[^>]*>[\s\S]*?<\/Task>/gi) ?? [];

  const rawRows: Record<string, unknown>[] = [];
  let totalBaselineHoursExact = 0;
  let totalActualHoursExact = 0;
  let milestoneCount = 0;
  let criticalCount = 0;
  let deactivatedCount = 0;
  let missingSupervisorsCount = 0;
  let missingHeadcountCount = 0;
  let minJalaliStart = '';
  let maxJalaliFinish = '';
  let earliestStartMs = projectStartMs;
  let latestFinishMs = projectFinishMs;

  const statusIsoDateStr = statusDateIso ? statusDateIso.slice(0, 10) : '';
  const tpPlanByDisc: Record<string, Record<string, number>> = {
    Mechanical: {},
    Electrical: {},
    Instrumentation: {},
    Refractory: {},
  };
  const tpPlanByArea: Record<string, Record<string, number>> = {
    Core: {},
    MHU: {},
    Utility: {},
  };

  const tempTasks: Array<{
    uid: string;
    row: Record<string, unknown>;
    startMs: number | null;
    finishMs: number | null;
    baselineStartMs: number | null;
    baselineFinishMs: number | null;
    isMilestone: boolean;
    baselineExact: number;
    actualExact: number;
    critical: boolean;
    pctNum: number;
    totalSlackHours?: number;
    freeSlackHours?: number;
    predecessorUids: string[];
    tpPlannedPctAtStatus?: number;
  }> = [];

  for (const block of taskBlocks) {
    const uid = getDirectTag(block, 'UID');
    if (uid === '0') continue;

    // Extract nested <Baseline> block first so its <Work>/<Start>/<Finish> don't mask task tags
    const baselineBlock = block.match(/<Baseline\b[^>]*>[\s\S]*?<\/Baseline>/i)?.[0] ?? '';
    const cleanBlock = block
      .replace(/<Baseline\b[^>]*>[\s\S]*?<\/Baseline>/gi, '')
      .replace(/<TimephasedData\b[^>]*>[\s\S]*?<\/TimephasedData>/gi, '');

    const summary = getDirectTag(cleanBlock, 'Summary');
    const rawName = getDirectTag(cleanBlock, 'Name').replace(/\u202B|\u202C|\u200F/g, '').trim();
    if (!rawName || summary === '1') continue;

    // Exclude deactivated MSP tasks (<Active>0</Active>) so Work totals match MS Project summary & column sums
    if (getDirectTag(cleanBlock, 'Active') === '0') {
      deactivatedCount += 1;
      continue;
    }

    const isMilestone = getDirectTag(cleanBlock, 'Milestone') === '1';
    if (isMilestone) milestoneCount += 1;

    const wbs = getDirectTag(cleanBlock, 'WBS') || getDirectTag(cleanBlock, 'OutlineNumber') || '';
    // Prefer live MSP <Work> (includes added tasks and revised scope) before falling back to <Baseline>
    const baselineWorkTag =
      getDirectTag(cleanBlock, 'Work') ||
      getDirectTag(cleanBlock, 'BaselineWork') ||
      getDirectTag(baselineBlock, 'Work');
    const baselineHrsExact = parseWorkHoursExact(baselineWorkTag);
    const baselineHrs = Math.round(baselineHrsExact);
    totalBaselineHoursExact += baselineHrsExact;

    const actualWorkTag = getDirectTag(cleanBlock, 'ActualWork');
    const actualHrsExact = parseWorkHoursExact(actualWorkTag);
    const actualHrs = Math.round(actualHrsExact);

    const startIso = getDirectTag(cleanBlock, 'Start') || getDirectTag(baselineBlock, 'Start');
    const finishIso = getDirectTag(cleanBlock, 'Finish') || getDirectTag(baselineBlock, 'Finish');
    const baselineStartIso = getDirectTag(baselineBlock, 'Start');
    const baselineFinishIso = getDirectTag(baselineBlock, 'Finish');
    const startMs = parseIsoDayMs(startIso);
    const finishMs = parseIsoDayMs(finishIso);
    const baselineStartMs = parseIsoDayMs(baselineStartIso);
    const baselineFinishMs = parseIsoDayMs(baselineFinishIso);
    if (startMs !== null && (earliestStartMs === null || startMs < earliestStartMs)) {
      earliestStartMs = startMs;
    }
    if (finishMs !== null && (latestFinishMs === null || finishMs > latestFinishMs)) {
      latestFinishMs = finishMs;
    }

    const totalSlackRaw = getDirectTag(cleanBlock, 'TotalSlack');
    const freeSlackRaw = getDirectTag(cleanBlock, 'FreeSlack');
    const totalSlackHours =
      totalSlackRaw !== '' && Number.isFinite(parseFloat(totalSlackRaw))
        ? Math.round((parseFloat(totalSlackRaw) / 600) * 10) / 10
        : undefined;
    const freeSlackHours =
      freeSlackRaw !== '' && Number.isFinite(parseFloat(freeSlackRaw))
        ? Math.round((parseFloat(freeSlackRaw) / 600) * 10) / 10
        : undefined;

    const predecessorUids: string[] = [];
    for (const pm of cleanBlock.matchAll(
      /<PredecessorLink\b[^>]*>[\s\S]*?<PredecessorUID>(\d+)<\/PredecessorUID>[\s\S]*?<\/PredecessorLink>/gi
    )) {
      if (pm[1] && pm[1] !== '0') predecessorUids.push(pm[1]);
    }

    const criticalFlag = getDirectTag(cleanBlock, 'Critical') === '1';
    if (criticalFlag) criticalCount += 1;
    const notes = getDirectTag(cleanBlock, 'Notes');

    // Collect ExtendedAttributes by FieldID / Alias / FieldName
    let jalaliStart = '';
    let jalaliFinish = '';
    let extArea = '';
    let extDiscipline = '';
    let extNotes = '';
    let extSupervisor = '';
    let extHeadcount = '';
    let extEquipment = '';
    let extPct = '';

    for (const m of cleanBlock.matchAll(
      /<ExtendedAttribute>[\s\S]*?<FieldID>(\d+)<\/FieldID>[\s\S]*?<Value>([\s\S]*?)<\/Value>[\s\S]*?<\/ExtendedAttribute>/gi
    )) {
      const fid = m[1];
      const val = m[2].trim();
      if (!val) continue;
      const alias = fieldAliasMap.get(fid) ?? '';
      const fname = fieldNameMap.get(fid) ?? '';

      if (fid === '188743731' || alias === 'شروع' || fname === 'text1') jalaliStart = padJalaliDate(val);
      else if (fid === '188743734' || alias === 'پایان' || fname === 'text2')
        jalaliFinish = padJalaliDate(val);
      else if (fid === '188743737' || alias === 'توضیحات' || fname === 'text3') extNotes = val;
      else if (fid === '188743740' || alias === 'area' || fname === 'text4') extArea = val;
      else if (fid === '188743746' || alias === 'category' || fname === 'text6') extDiscipline = val;
      else if (fid === '188743750' || alias === 'درصد پیشرفت' || fname === 'text10') extPct = val;
      else if (fid === '188743997' || alias === 'تعداد نفرات' || fname === 'text11') extHeadcount = val;
      else if (fid === '188744000' || alias === 'ناظر اجرایی' || fname === 'text14') extSupervisor = val;
      else if (fid === '188744001' || alias === 'مشخصات تجهیز' || fname === 'text15') extEquipment = val;
    }

    if (!extSupervisor) missingSupervisorsCount += 1;
    if (!extHeadcount) missingHeadcountCount += 1;

    if (jalaliStart && (!minJalaliStart || jalaliStart < minJalaliStart)) {
      minJalaliStart = jalaliStart;
    }
    if (jalaliFinish && (!maxJalaliFinish || jalaliFinish > maxJalaliFinish)) {
      maxJalaliFinish = jalaliFinish;
    }

    const pctRaw =
      (baselineHrsExact > 0
        ? getDirectTag(cleanBlock, 'PercentWorkComplete') || getDirectTag(cleanBlock, 'PercentComplete')
        : getDirectTag(cleanBlock, 'PercentComplete') || getDirectTag(cleanBlock, 'PercentWorkComplete')) ||
      extPct ||
      '0';
    const pctNum = parsePercent(pctRaw);
    const effectiveActualExact =
      actualHrsExact > 0 ? actualHrsExact : (baselineHrsExact * pctNum) / 100;
    totalActualHoursExact += effectiveActualExact;

    const discipline = extDiscipline
      ? normalizeDiscipline(extDiscipline)
      : inferDisciplineFromText(`${rawName} ${notes}`);
    const area = extArea ? normalizeArea(extArea) : inferAreaFromText(`${rawName} ${notes}`);

    const assignedNames = Array.from(taskResourcesMap.get(uid) ?? []);
    const combinedNotes = [extNotes, notes, extEquipment].filter(Boolean).join(' · ');
    const resourceNames =
      assignedNames.length > 0
        ? assignedNames.join('، ')
        : combinedNotes || 'تخصیص‌یافته در MSP';

    // Accumulate task-level TimephasedData Type=4 (Baseline Work) by discipline & area
    let tpPlannedPctAtStatus: number | undefined;
    const taskTpMap = taskTp4Daily.get(uid);
    if (taskTpMap && taskTpMap.size > 0) {
      let tpTotal = 0;
      let tpUpToStatus = 0;
      for (const [dIso, hrs] of taskTpMap.entries()) {
        tpTotal += hrs;
        if (statusIsoDateStr && dIso <= statusIsoDateStr) {
          tpUpToStatus += hrs;
        }
        const jDate = gregorianIsoToJalali(dIso) ?? dIso;
        tpPlanByDisc[discipline][jDate] = (tpPlanByDisc[discipline][jDate] ?? 0) + hrs;
        tpPlanByArea[area][jDate] = (tpPlanByArea[area][jDate] ?? 0) + hrs;
      }
      if (statusIsoDateStr && tpTotal > 0) {
        tpPlannedPctAtStatus = Math.max(0, Math.min(100, Math.round((tpUpToStatus / tpTotal) * 1000) / 10));
      }
    }

    tempTasks.push({
      uid,
      startMs,
      finishMs,
      baselineStartMs,
      baselineFinishMs,
      isMilestone,
      baselineExact: baselineHrsExact,
      actualExact: effectiveActualExact,
      critical: criticalFlag,
      pctNum,
      totalSlackHours,
      freeSlackHours,
      predecessorUids,
      tpPlannedPctAtStatus,
      row: {
        WBS: wbs,
        'Task Name': rawName,
        Discipline: discipline,
        Area: area,
        'Baseline Work': baselineHrs,
        'Actual Work': actualHrs,
        '% Complete': pctNum,
        Start: jalaliStart || (startIso ? gregorianIsoToJalali(startIso) : null) || startIso.slice(0, 10),
        Finish: jalaliFinish || (finishIso ? gregorianIsoToJalali(finishIso) : null) || finishIso.slice(0, 10),
        Critical: criticalFlag ? 'Yes' : 'No',
        'Resource Names': resourceNames,
        __responsible: extSupervisor || assignedNames[0] || '',
        __notes: combinedNotes,
        __isMilestone: isMilestone,
        __exactActualProvided: true,
      },
    });
  }

  const totalBaselineHours = Math.round(totalBaselineHoursExact);
  const totalActualHours = Math.round(totalActualHoursExact);
  const reconciledBaselines = reconcileIntegerTotals(
    tempTasks.map((t) => t.baselineExact),
    totalBaselineHours
  );
  const reconciledActuals = reconcileIntegerTotals(
    tempTasks.map((t) => t.actualExact),
    totalActualHours
  );

  const originMs = projectStartMs ?? earliestStartMs;
  const maxDuration =
    computedDurationDays ??
    (originMs !== null && latestFinishMs !== null && latestFinishMs >= originMs
      ? Math.max(1, Math.min(60, Math.round((latestFinishMs - originMs) / 86400000) + 1))
      : 20);

  // Build reverse dependency map (PredecessorUID -> direct incomplete successors)
  const taskByUid = new Map(tempTasks.map((t) => [t.uid, t]));
  const successorsByPred = new Map<string, Set<string>>();
  for (const t of tempTasks) {
    if (t.pctNum >= 100) continue;
    for (const predUid of t.predecessorUids) {
      if (!taskByUid.has(predUid)) continue;
      let set = successorsByPred.get(predUid);
      if (!set) {
        set = new Set();
        successorsByPred.set(predUid, set);
      }
      set.add(t.uid);
    }
  }

  tempTasks.forEach((item, idx) => {
    let startDay = 1;
    let finishDay = maxDuration;
    if (originMs !== null && item.startMs !== null) {
      startDay = Math.max(
        1,
        Math.min(maxDuration, Math.floor((item.startMs - originMs) / 86400000) + 1)
      );
    }
    if (originMs !== null && item.finishMs !== null) {
      finishDay = Math.max(
        startDay,
        Math.min(maxDuration, Math.floor((item.finishMs - originMs) / 86400000) + 1)
      );
    } else {
      finishDay = startDay;
    }

    let baselineStartDay: number | undefined;
    let baselineFinishDay: number | undefined;
    if (originMs !== null && item.baselineStartMs !== null) {
      baselineStartDay = Math.max(
        1,
        Math.min(maxDuration, Math.floor((item.baselineStartMs - originMs) / 86400000) + 1)
      );
    }
    if (originMs !== null && item.baselineFinishMs !== null) {
      baselineFinishDay = Math.max(
        baselineStartDay ?? 1,
        Math.min(maxDuration, Math.floor((item.baselineFinishMs - originMs) / 86400000) + 1)
      );
    }

    const directSuccs = successorsByPred.get(item.uid);
    let feedsCriticalCount = 0;
    const downstreamCount = directSuccs ? directSuccs.size : 0;
    if (directSuccs) {
      for (const sUid of directSuccs) {
        const succ = taskByUid.get(sUid);
        if (succ && (succ.critical || (succ.totalSlackHours !== undefined && succ.totalSlackHours <= 0))) {
          feedsCriticalCount += 1;
        }
      }
    }

    rawRows.push({
      ...item.row,
      'Baseline Work': reconciledBaselines[idx] ?? item.row['Baseline Work'],
      'Actual Work': reconciledActuals[idx] ?? item.row['Actual Work'],
      __startDay: startDay,
      __finishDay: finishDay,
      __baselineStartDay: baselineStartDay,
      __baselineFinishDay: baselineFinishDay,
      __totalDurationDays: maxDuration,
      __totalSlackHours: item.totalSlackHours,
      __freeSlackHours: item.freeSlackHours,
      __feedsCriticalCount: feedsCriticalCount,
      __downstreamCount: downstreamCount,
      __tpPlannedPctAtStatus: item.tpPlannedPctAtStatus,
    });
  });

  const resourcesFound = Array.from(resourceByUid.values())
    .filter((r) => r.name.length > 0)
    .sort((a, b) => b.totalWorkHours - a.totalWorkHours);

  const dailyTimephasedBuckets = Array.from(tpByIsoDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateIso, vals]) => ({
      dateIso,
      dateJalali: gregorianIsoToJalali(dateIso) ?? dateIso,
      planHrs: Math.round(vals.planHrs),
      actualHrs: Math.round(vals.actualHrs),
    }));

  const headerStartJalali = projectStartIso ? gregorianIsoToJalali(projectStartIso) : null;
  const headerFinishJalali = projectFinishIso ? gregorianIsoToJalali(projectFinishIso) : null;
  const statusDateJalali = statusDateIso ? gregorianIsoToJalali(statusDateIso) ?? undefined : undefined;

  let detectedReportDay: number | undefined;
  if (originMs !== null && statusDateMs !== null && statusDateMs >= originMs) {
    detectedReportDay = Math.max(
      1,
      Math.min(maxDuration, Math.round((statusDateMs - originMs) / 86400000) + 1)
    );
  } else if (originMs !== null && dailyTimephasedBuckets.length > 0) {
    const actualBuckets = dailyTimephasedBuckets.filter((b) => b.actualHrs > 0);
    const lastAct = actualBuckets[actualBuckets.length - 1];
    const lastMs = lastAct ? parseIsoDayMs(lastAct.dateIso) : null;
    if (lastMs !== null && lastMs >= originMs) {
      detectedReportDay = Math.max(
        1,
        Math.min(maxDuration, Math.round((lastMs - originMs) / 86400000) + 1)
      );
    }
  }

  return {
    fileName,
    fileType: 'xml',
    headers,
    rawRows,
    suggestedMapping: suggestColumnMapping(headers),
    projectMeta: {
      projectName: projectTitle,
      startDateJalali: headerStartJalali || minJalaliStart || undefined,
      finishDateJalali: headerFinishJalali || maxJalaliFinish || undefined,
      statusDateJalali,
      detectedReportDay,
      totalDurationDays: computedDurationDays ?? maxDuration,
      totalBaselineHours,
      totalActualHours,
      milestoneCount,
      criticalCount,
      deactivatedCount,
      missingSupervisorsCount,
      missingHeadcountCount,
      resourcesFound,
      dailyTimephasedBuckets,
      dailyTimephasedByDisc: tpPlanByDisc,
      dailyTimephasedByArea: tpPlanByArea,
      minutesPerDay,
    },
  };
}

function reconcileIntegerTotals(exactValues: number[], targetTotal: number): number[] {
  const floored = exactValues.map((v) => Math.max(0, Math.floor(v + 1e-9)));
  let diff = targetTotal - floored.reduce((s, n) => s + n, 0);
  if (diff === 0 || exactValues.length === 0) return floored;

  const ranked = exactValues
    .map((v, idx) => ({ idx, frac: v - Math.floor(v + 1e-9), val: v }))
    .sort((a, b) => (diff > 0 ? b.frac - a.frac : a.frac - b.frac));

  const out = [...floored];
  for (let i = 0; i < ranked.length && diff !== 0; i += 1) {
    const k = ranked[i].idx;
    if (diff > 0 && ranked[i].val > 0) {
      out[k] += 1;
      diff -= 1;
    } else if (diff < 0 && out[k] > 0) {
      out[k] -= 1;
      diff += 1;
    }
  }
  return out;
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
  const existingByKey = new Map<string, OverhaulTask[]>();
  const existingByWbs = new Map<string, OverhaulTask[]>();
  for (const t of existingTasks) {
    const wbsKey = t.wbs.trim();
    const compositeKey = `${wbsKey}::${t.taskName.trim()}`;
    const compList = existingByKey.get(compositeKey) ?? [];
    compList.push(t);
    existingByKey.set(compositeKey, compList);

    const wbsList = existingByWbs.get(wbsKey) ?? [];
    wbsList.push(t);
    existingByWbs.set(wbsKey, wbsList);
  }

  const claimedExistingIds = new Set<string>();
  const rowMatches: Array<{
    row: Record<string, unknown>;
    index: number;
    taskName: string;
    wbs: string;
    existing?: OverhaulTask;
  }> = [];

  rawRows.forEach((row, index) => {
    const taskName = String(mapping.taskName ? row[mapping.taskName] ?? '' : '').trim();
    if (!taskName) return;
    const wbs = String(mapping.wbs ? row[mapping.wbs] ?? '' : '').trim() || `1.${index + 1}`;
    const compositeKey = `${wbs}::${taskName}`;

    let existing = (existingByKey.get(compositeKey) ?? []).find(
      (candidate) => !claimedExistingIds.has(candidate.id)
    );
    if (!existing) {
      existing = (existingByWbs.get(wbs) ?? []).find(
        (candidate) => !claimedExistingIds.has(candidate.id)
      );
    }
    if (existing) {
      claimedExistingIds.add(existing.id);
    }
    rowMatches.push({ row, index, taskName, wbs, existing });
  });

  // Pre-reserve matched existing IDs so newly generated MSP-xxx IDs never collide with them
  const usedIds = new Set<string>(claimedExistingIds);
  let nextAutoIdx = 101;
  const allocateUniqueId = (preferred?: string): string => {
    if (preferred) {
      return preferred;
    }
    while (usedIds.has(`MSP-${nextAutoIdx}`)) {
      nextAutoIdx += 1;
    }
    const freshId = `MSP-${nextAutoIdx}`;
    usedIds.add(freshId);
    nextAutoIdx += 1;
    return freshId;
  };

  const tasks: OverhaulTask[] = [];

  rowMatches.forEach(({ row, taskName, wbs, existing }) => {
    const rawDisc = mapping.discipline ? row[mapping.discipline] : '';
    const rawArea = mapping.area ? row[mapping.area] : '';
    const discipline = rawDisc ? normalizeDiscipline(rawDisc) : inferDisciplineFromText(taskName);
    const area = rawArea ? normalizeArea(rawArea) : inferAreaFromText(taskName);

    const hasBaselineCol = Boolean(mapping.baselineWork && row[mapping.baselineWork] !== undefined && row[mapping.baselineWork] !== '');
    const parsedBaseline = parseWorkHours(mapping.baselineWork ? row[mapping.baselineWork] : 0);
    const isMilestone = Boolean(row.__isMilestone) || (hasBaselineCol && parsedBaseline === 0);
    const baselineWork = isMilestone
      ? Math.max(0, parsedBaseline)
      : hasBaselineCol
      ? Math.max(0, parsedBaseline)
      : 400;

    const percentComplete = parsePercent(
      mapping.percentComplete ? row[mapping.percentComplete] : 0
    );
    const parsedActualWork = parseWorkHours(mapping.actualWork ? row[mapping.actualWork] : 0);
    const actualWork = row.__exactActualProvided
      ? parsedActualWork
      : parsedActualWork > 0
      ? parsedActualWork
      : Math.round((baselineWork * percentComplete) / 100);

    const startDateStr = String(mapping.start ? row[mapping.start] ?? '' : '').trim() || '1405/10/01';
    const finishDateStr = String(mapping.finish ? row[mapping.finish] ?? '' : '').trim() || '1405/10/15';
    const critical = parseCriticalFlag(mapping.critical ? row[mapping.critical] : false);
    const resourceNames =
      String(mapping.resourceNames ? row[mapping.resourceNames] ?? '' : '').trim() || 'تخصیص‌یافته در MSP';

    const metaStartDay = typeof row.__startDay === 'number' ? row.__startDay : undefined;
    const metaFinishDay = typeof row.__finishDay === 'number' ? row.__finishDay : undefined;
    const startDay = metaStartDay ?? existing?.startDay ?? extractDayFromJalali(startDateStr, 1);
    const finishDay =
      metaFinishDay ??
      existing?.finishDay ??
      Math.max(startDay, extractDayFromJalali(finishDateStr, Math.min(20, startDay + 1)));
    const metaPlannedAtStatus =
      typeof row.__tpPlannedPctAtStatus === 'number' && Number.isFinite(row.__tpPlannedPctAtStatus)
        ? row.__tpPlannedPctAtStatus
        : undefined;
    const plannedPercentAtDay10 =
      metaPlannedAtStatus ??
      existing?.plannedPercentAtDay10 ??
      estimatePlannedPctAtDay10(startDay, finishDay);
    const totalSlackHours =
      typeof row.__totalSlackHours === 'number' && Number.isFinite(row.__totalSlackHours)
        ? row.__totalSlackHours
        : existing?.totalSlackHours;
    const freeSlackHours =
      typeof row.__freeSlackHours === 'number' && Number.isFinite(row.__freeSlackHours)
        ? row.__freeSlackHours
        : existing?.freeSlackHours;
    const feedsCriticalCount =
      typeof row.__feedsCriticalCount === 'number' && Number.isFinite(row.__feedsCriticalCount)
        ? row.__feedsCriticalCount
        : existing?.feedsCriticalCount;
    const downstreamCount =
      typeof row.__downstreamCount === 'number' && Number.isFinite(row.__downstreamCount)
        ? row.__downstreamCount
        : existing?.downstreamCount;
    const baselineStartDay =
      typeof row.__baselineStartDay === 'number' && Number.isFinite(row.__baselineStartDay)
        ? row.__baselineStartDay
        : existing?.baselineStartDay;
    const baselineFinishDay =
      typeof row.__baselineFinishDay === 'number' && Number.isFinite(row.__baselineFinishDay)
        ? row.__baselineFinishDay
        : existing?.baselineFinishDay;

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

    const assignedId = allocateUniqueId(existing?.id);

    // If preserveManualOverrides is enabled and existing row had manual edits, keep overridden values while updating mspOriginal
    if (preserveManualOverrides && existing?.isManualOverride) {
      tasks.push({
        ...existing,
        id: assignedId,
        mspOriginal,
      });
      return;
    }

    const status: TaskStatus = deriveTaskStatus(percentComplete, plannedPercentAtDay10, critical);
    const responsibleFromRow = typeof row.__responsible === 'string' ? row.__responsible.trim() : '';

    tasks.push({
      id: assignedId,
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
      responsible: existing?.responsible ?? (responsibleFromRow || 'سرپرست اجرایی واحد'),
      resourceNames,
      delayReason: existing?.delayReason ?? (status === 'delayed' ? 'نیازمند ثبت دلیل انحراف از سایت' : '—'),
      correctiveAction: existing?.correctiveAction ?? 'پایش روزانه در جلسه هماهنگی اورهال',
      isManualOverride: false,
      overriddenFields: [],
      totalSlackHours,
      freeSlackHours,
      feedsCriticalCount,
      downstreamCount,
      baselineStartDay,
      baselineFinishDay,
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
