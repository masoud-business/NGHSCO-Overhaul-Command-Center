/**
 * Pure zero-dependency Jalali date arithmetic helper shared between
 * browser modules and the Node.js server entrypoint.
 */
export function advanceJalaliDate(startJalali: string, offsetDays: number): string {
  const m = startJalali.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return `روز ${offsetDays + 1}`;
  let year = Number(m[1]);
  let month = Number(m[2]);
  let day = Number(m[3]) + offsetDays;
  const maxDayOfMonth = (mo: number) => (mo <= 6 ? 31 : mo <= 11 ? 30 : 29);
  while (day > maxDayOfMonth(month)) {
    day -= maxDayOfMonth(month);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  while (day < 1) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    day += maxDayOfMonth(month);
  }
  return `${year}/${String(month).padStart(2, '0')}/${String(day).padStart(2, '0')}`;
}
